export type VerifiedAdminRole = 'super_admin' | 'communications_admin';

export interface ProfileVerificationInput {
  role?: unknown;
  is_active?: unknown;
}

export type ProfileVerificationResult =
  | { authorized: true; role: VerifiedAdminRole }
  | { authorized: false; status: 403 | 500; error: string };

/**
 * Fail-closed verification for authenticated server requests.
 * Requires a persisted, active administrator profile with a valid role.
 */
export function verifyAdminProfileRow(
  profile: ProfileVerificationInput | null | undefined,
  profileErrorMessage?: string | null
): ProfileVerificationResult {
  if (profileErrorMessage) {
    return {
      authorized: false,
      status: 500,
      error: 'Unable to verify administrator profile.',
    };
  }

  if (!profile) {
    return {
      authorized: false,
      status: 403,
      error: 'Your account is not provisioned as an authorised VineLink administrator. Contact a Super Administrator.',
    };
  }

  if (profile.is_active !== true) {
    return {
      authorized: false,
      status: 403,
      error: 'Your administrator account is inactive or pending activation. Contact a Super Administrator.',
    };
  }

  if (profile.role !== 'super_admin' && profile.role !== 'communications_admin') {
    return {
      authorized: false,
      status: 403,
      error: 'Your administrator role is not recognised. Contact a Super Administrator.',
    };
  }

  return {
    authorized: true,
    role: profile.role,
  };
}
