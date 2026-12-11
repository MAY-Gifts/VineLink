import { AdminRole, UserProfile } from '../types';

export interface ProfileRowLike {
  id?: unknown;
  full_name?: unknown;
  email?: unknown;
  company_name?: unknown;
  church_unit?: unknown;
  role?: unknown;
  is_active?: unknown;
  default_sender_id?: unknown;
  default_country_code?: unknown;
  created_at?: unknown;
}

export type ClientProfileVerificationResult =
  | { authorized: true; profile: UserProfile }
  | { authorized: false; profile: null; rejectionReason: string };

/**
 * Fail-closed client session hydration check.
 * Rejects unprovisioned users, inactive accounts, unknown roles, and profile lookup errors.
 */
export function verifyClientAdminProfile(
  authUserId: string,
  authUserEmail: string | undefined,
  row: ProfileRowLike | null | undefined,
  lookupErrorMessage?: string | null
): ClientProfileVerificationResult {
  if (lookupErrorMessage) {
    return {
      authorized: false,
      profile: null,
      rejectionReason: 'Unable to verify your administrator profile. Please try again or contact a Super Administrator.',
    };
  }

  if (!row) {
    return {
      authorized: false,
      profile: null,
      rejectionReason: 'This account is not provisioned as an authorised VineLink administrator. Contact a Super Administrator.',
    };
  }

  if (row.is_active !== true) {
    return {
      authorized: false,
      profile: null,
      rejectionReason: 'This administrator account is inactive or deactivated. Contact a Super Administrator.',
    };
  }

  if (row.role !== 'super_admin' && row.role !== 'communications_admin') {
    return {
      authorized: false,
      profile: null,
      rejectionReason: 'Your administrator role is not recognised. Contact a Super Administrator.',
    };
  }

  const role: AdminRole = row.role;
  const fallbackName = authUserEmail?.split('@')[0] || 'Administrator';

  return {
    authorized: true,
    profile: {
      id: authUserId,
      fullName: typeof row.full_name === 'string' && row.full_name.trim() ? row.full_name : fallbackName,
      email: typeof row.email === 'string' && row.email.trim() ? row.email : (authUserEmail || ''),
      companyName:
        typeof row.company_name === 'string' && row.company_name.trim()
          ? row.company_name
          : 'RCCG True Vine Assembly',
      churchUnit: typeof row.church_unit === 'string' ? row.church_unit : '',
      role,
      isActive: true,
      defaultSenderId: typeof row.default_sender_id === 'string' ? row.default_sender_id : '',
      defaultCountryCode:
        typeof row.default_country_code === 'string' && row.default_country_code.trim()
          ? row.default_country_code
          : '+234',
      createdAt: row.created_at ? String(row.created_at).split('T')[0] : undefined,
    },
  };
}

export interface RecoveryUrlInfo {
  isRecoveryOrInvite: boolean;
  flowType: 'recovery' | 'invite' | null;
  tokenHash: string | null;
  otpType: 'recovery' | 'invite' | 'signup' | 'email' | null;
  code: string | null;
  urlError: string | null;
}

/**
 * Inspects URL query parameters and hash fragments to detect Supabase
 * password recovery / invitation callbacks and surface expired link errors.
 */
export function parseRecoveryUrlParams(search: string, hash: string): RecoveryUrlInfo {
  const cleanSearch = search.startsWith('?') ? search.slice(1) : search;
  const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;

  const searchParams = new URLSearchParams(cleanSearch);
  const hashParams = new URLSearchParams(cleanHash);

  const rawErrorDesc =
    hashParams.get('error_description') ||
    searchParams.get('error_description') ||
    hashParams.get('error') ||
    searchParams.get('error');

  const typeParam = (hashParams.get('type') || searchParams.get('type') || '').toLowerCase();
  const tokenHash = searchParams.get('token_hash') || hashParams.get('token_hash');
  const code = searchParams.get('code');
  const hasAccessToken = Boolean(hashParams.get('access_token'));

  const flowType: 'recovery' | 'invite' | null =
    typeParam === 'recovery' ? 'recovery' : typeParam === 'invite' ? 'invite' : null;

  const otpType: RecoveryUrlInfo['otpType'] =
    typeParam === 'recovery' || typeParam === 'invite' || typeParam === 'signup' || typeParam === 'email'
      ? typeParam
      : null;

  const isRecoveryOrInvite = Boolean(flowType) || (Boolean(tokenHash) && Boolean(otpType)) || (hasAccessToken && flowType !== null);

  return {
    isRecoveryOrInvite,
    flowType,
    tokenHash: tokenHash || null,
    otpType,
    code: code || null,
    urlError: rawErrorDesc ? rawErrorDesc.replace(/\+/g, ' ').trim() : null,
  };
}

export function validatePasswordCredentials(
  password: string,
  confirmPassword: string
): { valid: boolean; error: string | null; checks: { minLength: boolean; hasLetter: boolean; hasNumber: boolean; matches: boolean } } {
  const minLength = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const matches = password.length > 0 && password === confirmPassword;

  if (!minLength) {
    return {
      valid: false,
      error: 'Password must be at least 8 characters long.',
      checks: { minLength, hasLetter, hasNumber, matches },
    };
  }
  if (!hasLetter || !hasNumber) {
    return {
      valid: false,
      error: 'Password must include both letters and numbers for administrator security.',
      checks: { minLength, hasLetter, hasNumber, matches },
    };
  }
  if (!matches) {
    return {
      valid: false,
      error: 'Password and confirmation password do not match.',
      checks: { minLength, hasLetter, hasNumber, matches },
    };
  }

  return {
    valid: true,
    error: null,
    checks: { minLength, hasLetter, hasNumber, matches },
  };
}

