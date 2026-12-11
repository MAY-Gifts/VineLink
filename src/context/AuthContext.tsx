import React, { createContext, useContext, useEffect, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { UserProfile } from '../types';
import { parseRecoveryUrlParams, verifyClientAdminProfile } from '../utils/auth';
import { getAuthRedirectUrl } from '../utils/url';

const RECOVERY_FLOW_STORAGE_KEY = 'vinelink_recovery_flow';

interface CompleteCredentialSetupResult {
  error: string | null;
  canAccessDashboard: boolean;
  notice?: string;
}

interface AuthContextType {
  user: UserProfile | null;
  session: Session | null;
  recoverySession: Session | null;
  isPasswordRecovery: boolean;
  authUrlError: string | null;
  clearAuthUrlError: () => void;
  loading: boolean;
  isSuperAdmin: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
  completeCredentialSetup: (input: {
    password: string;
    fullName?: string;
  }) => Promise<CompleteCredentialSetupResult>;
  cancelPasswordRecovery: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const clearLegacyStorage = () => {
  localStorage.removeItem('koasta_demo_user');
  localStorage.removeItem('koasta_contacts');
  localStorage.removeItem('koasta_groups');
  localStorage.removeItem('koasta_campaigns');
  localStorage.removeItem('koasta_transactions');
  localStorage.removeItem('koasta_sms_balance');
  if (!isSupabaseConfigured) {
    localStorage.removeItem('koasta_user_profile');
  }
};

async function reportFailedSignIn(email: string, reason: string) {
  try {
    await fetch('/api/auth/login-failure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, reason }),
    });
  } catch {
    // Non-fatal
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [recoverySession, setRecoverySession] = useState<Session | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const urlInfo = parseRecoveryUrlParams(window.location.search, window.location.hash);
    if (urlInfo.isRecoveryOrInvite) {
      sessionStorage.setItem(RECOVERY_FLOW_STORAGE_KEY, '1');
      return true;
    }
    return sessionStorage.getItem(RECOVERY_FLOW_STORAGE_KEY) === '1';
  });
  const [authUrlError, setAuthUrlError] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return parseRecoveryUrlParams(window.location.search, window.location.hash).urlError;
  });
  const [loading, setLoading] = useState<boolean>(true);
  const signingInRef = React.useRef<boolean>(false);

  const clearAuthUrlError = () => setAuthUrlError(null);

  const loadProfileFromSession = async (
    activeSession: Session | null
  ): Promise<{ profile: UserProfile | null; rejectionReason: string | null }> => {
    if (!activeSession?.user) {
      setUser(null);
      return { profile: null, rejectionReason: null };
    }

    const authUser = activeSession.user;

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle();

      const verification = verifyClientAdminProfile(authUser.id, authUser.email, data, error?.message);
      if (!verification.authorized) {
        setUser(null);
        return { profile: null, rejectionReason: verification.rejectionReason };
      }

      setUser(verification.profile);
      return { profile: verification.profile, rejectionReason: null };
    } catch {
      setUser(null);
      return {
        profile: null,
        rejectionReason: 'Unable to verify your administrator profile. Contact a Super Administrator.',
      };
    }
  };

  const refreshProfile = async () => {
    if (!isSupabaseConfigured || !session) return;
    const loaded = await loadProfileFromSession(session);
    if (!loaded.profile) {
      await supabase.auth.signOut();
      setSession(null);
      setUser(null);
    }
  };

  useEffect(() => {
    clearLegacyStorage();

    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let isMounted = true;
    const urlInfo =
      typeof window !== 'undefined'
        ? parseRecoveryUrlParams(window.location.search, window.location.hash)
        : null;

    if (urlInfo?.urlError) {
      setAuthUrlError(urlInfo.urlError);
      sessionStorage.removeItem(RECOVERY_FLOW_STORAGE_KEY);
      setIsPasswordRecovery(false);
    }

    const handleSession = async (
      candidateSession: Session | null,
      eventName?: string
    ) => {
      if (!isMounted) return;

      const recoveryActive =
        eventName === 'PASSWORD_RECOVERY' ||
        Boolean(urlInfo?.isRecoveryOrInvite) ||
        sessionStorage.getItem(RECOVERY_FLOW_STORAGE_KEY) === '1';

      if (eventName === 'PASSWORD_RECOVERY' || urlInfo?.isRecoveryOrInvite) {
        sessionStorage.setItem(RECOVERY_FLOW_STORAGE_KEY, '1');
        setIsPasswordRecovery(true);
      }

      if (!candidateSession) {
        setSession(null);
        setRecoverySession(null);
        setUser(null);
        setLoading(false);
        return;
      }

      if (recoveryActive) {
        setRecoverySession(candidateSession);
      }

      const loaded = await loadProfileFromSession(candidateSession);
      if (!isMounted) return;
      if (!loaded.profile) {
        if (recoveryActive) {
          // Allow user to finish setting credentials even if profile activation is pending
          setSession(candidateSession);
          setUser(null);
        } else {
          await supabase.auth.signOut();
          if (!isMounted) return;
          setSession(null);
          setUser(null);
        }
      } else {
        setSession(candidateSession);
      }
      setLoading(false);
    };

    const initAuth = async () => {
      if (urlInfo?.tokenHash && urlInfo?.otpType) {
        try {
          const { data, error } = await supabase.auth.verifyOtp({
            token_hash: urlInfo.tokenHash,
            type: urlInfo.otpType,
          });
          if (error && isMounted) {
            setAuthUrlError(error.message);
            sessionStorage.removeItem(RECOVERY_FLOW_STORAGE_KEY);
            setIsPasswordRecovery(false);
            setLoading(false);
            return;
          }
          if (data?.session) {
            await handleSession(data.session, 'PASSWORD_RECOVERY');
            return;
          }
        } catch (err: any) {
          if (isMounted) {
            setAuthUrlError(err?.message || 'Unable to verify recovery link.');
            setLoading(false);
            return;
          }
        }
      }

      const {
        data: { session: currentSession },
      } = await supabase.auth.getSession();
      await handleSession(currentSession);
    };

    void initAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (signingInRef.current) return;
      setTimeout(() => {
        void handleSession(nextSession, event);
      }, 0);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string): Promise<{ error: string | null }> => {
    if (!isSupabaseConfigured) {
      return { error: 'Authentication service is not configured. Contact your system administrator.' };
    }

    sessionStorage.removeItem(RECOVERY_FLOW_STORAGE_KEY);
    setIsPasswordRecovery(false);
    setRecoverySession(null);

    signingInRef.current = true;
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        void reportFailedSignIn(email, error.message);
        return { error: error.message };
      }

      const loaded = await loadProfileFromSession(data.session);
      if (!loaded.profile) {
        void reportFailedSignIn(email, loaded.rejectionReason || 'Inactive or unauthorized profile');
        await supabase.auth.signOut();
        setSession(null);
        setUser(null);
        return {
          error: loaded.rejectionReason || 'Access denied. Contact a Super Administrator.',
        };
      }

      setSession(data.session);

      if (data.session?.access_token) {
        try {
          await fetch('/api/audit/log', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${data.session.access_token}`,
            },
            body: JSON.stringify({
              action: 'administrator_login',
              entityType: 'auth',
              entityId: data.session.user.id,
              description: `${loaded.profile.fullName} signed in as ${loaded.profile.role}`,
              details: { role: loaded.profile.role },
            }),
          });
        } catch {
          // Non-fatal
        }
      }

      return { error: null };
    } catch (err: any) {
      return { error: err.message || 'Failed to sign in' };
    } finally {
      signingInRef.current = false;
      setLoading(false);
    }
  };

  const signOut = async () => {
    sessionStorage.removeItem(RECOVERY_FLOW_STORAGE_KEY);
    setIsPasswordRecovery(false);
    setRecoverySession(null);
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setUser(null);
    clearLegacyStorage();
  };

  const resetPassword = async (email: string): Promise<{ error: string | null }> => {
    if (!isSupabaseConfigured) {
      return { error: 'Authentication service is not configured.' };
    }

    try {
      const redirectTo = getAuthRedirectUrl('/reset-password');
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo,
      });
      if (error) return { error: error.message };
      return { error: null };
    } catch (err: any) {
      return { error: err.message || 'Failed to send reset instructions' };
    }
  };

  const completeCredentialSetup = async (input: {
    password: string;
    fullName?: string;
  }): Promise<CompleteCredentialSetupResult> => {
    if (!isSupabaseConfigured) {
      return {
        error: 'Authentication service is not configured.',
        canAccessDashboard: false,
      };
    }

    try {
      const {
        data: { session: activeSession },
      } = await supabase.auth.getSession();

      if (!activeSession) {
        return {
          error: 'Your recovery session has expired or is invalid. Please request a new reset link.',
          canAccessDashboard: false,
        };
      }

      const trimmedName = input.fullName?.trim();
      const { data: updatedUserData, error: updateErr } = await supabase.auth.updateUser({
        password: input.password,
        ...(trimmedName ? { data: { full_name: trimmedName } } : {}),
      });

      if (updateErr) {
        return { error: updateErr.message, canAccessDashboard: false };
      }

      if (trimmedName && updatedUserData?.user?.id) {
        try {
          await supabase
            .from('profiles')
            .update({ full_name: trimmedName, updated_at: new Date().toISOString() })
            .eq('id', updatedUserData.user.id);
        } catch {
          // Non-fatal if profile update is restricted before activation
        }
      }

      const {
        data: { session: refreshedSession },
      } = await supabase.auth.getSession();

      const targetSession = refreshedSession || activeSession;
      const loaded = await loadProfileFromSession(targetSession);

      sessionStorage.removeItem(RECOVERY_FLOW_STORAGE_KEY);
      setIsPasswordRecovery(false);
      setRecoverySession(null);

      if (!loaded.profile) {
        await supabase.auth.signOut();
        setSession(null);
        setUser(null);
        return {
          error: null,
          canAccessDashboard: false,
          notice:
            loaded.rejectionReason ||
            'Your password has been updated, but your administrator profile requires activation by a Super Administrator.',
        };
      }

      setSession(targetSession);

      if (targetSession.access_token) {
        try {
          await fetch('/api/audit/log', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${targetSession.access_token}`,
            },
            body: JSON.stringify({
              action: 'administrator_credentials_updated',
              entityType: 'auth',
              entityId: targetSession.user.id,
              description: `${loaded.profile.fullName} updated dashboard credentials via recovery link`,
              details: { role: loaded.profile.role },
            }),
          });
        } catch {
          // Non-fatal
        }
      }

      return { error: null, canAccessDashboard: true };
    } catch (err: any) {
      return {
        error: err?.message || 'Unable to update your credentials.',
        canAccessDashboard: false,
      };
    }
  };

  const cancelPasswordRecovery = async () => {
    sessionStorage.removeItem(RECOVERY_FLOW_STORAGE_KEY);
    setIsPasswordRecovery(false);
    setRecoverySession(null);
    setAuthUrlError(null);
    if (!user && isSupabaseConfigured) {
      await supabase.auth.signOut();
      setSession(null);
    }
  };

  const isSuperAdmin = user?.role === 'super_admin';

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        recoverySession,
        isPasswordRecovery,
        authUrlError,
        clearAuthUrlError,
        loading,
        isSuperAdmin,
        signIn,
        signOut,
        resetPassword,
        completeCredentialSetup,
        cancelPasswordRecovery,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AppProvider');
  return context;
};
