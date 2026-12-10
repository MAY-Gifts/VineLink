import React, { createContext, useContext, useEffect, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { UserProfile } from '../types';
import { verifyClientAdminProfile } from '../utils/auth';
import { getAuthRedirectUrl } from '../utils/url';

interface AuthContextType {
  user: UserProfile | null;
  session: Session | null;
  loading: boolean;
  isSuperAdmin: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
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
  const [loading, setLoading] = useState<boolean>(true);
  const signingInRef = React.useRef<boolean>(false);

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

    const handleSession = async (candidateSession: Session | null) => {
      if (!isMounted) return;
      if (!candidateSession) {
        setSession(null);
        setUser(null);
        setLoading(false);
        return;
      }

      const loaded = await loadProfileFromSession(candidateSession);
      if (!isMounted) return;
      if (!loaded.profile) {
        await supabase.auth.signOut();
        if (!isMounted) return;
        setSession(null);
        setUser(null);
      } else {
        setSession(candidateSession);
      }
      setLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      void handleSession(currentSession);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (signingInRef.current) return;
      setTimeout(() => {
        void handleSession(nextSession);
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
      const redirectTo = getAuthRedirectUrl('/login');
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo,
      });
      if (error) return { error: error.message };
      return { error: null };
    } catch (err: any) {
      return { error: err.message || 'Failed to send reset instructions' };
    }
  };

  const isSuperAdmin = user?.role === 'super_admin';

  return (
    <AuthContext.Provider value={{ user, session, loading, isSuperAdmin, signIn, signOut, resetPassword, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AppProvider');
  return context;
};
