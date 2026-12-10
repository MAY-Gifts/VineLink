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
