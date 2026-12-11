import test from 'node:test';
import assert from 'node:assert/strict';
import {
  verifyClientAdminProfile,
  parseRecoveryUrlParams,
  validatePasswordCredentials,
} from './auth';

test('verifyClientAdminProfile rejects lookup errors fail-closed', () => {
  const res = verifyClientAdminProfile(
    'user-1',
    'admin@truevineassembly.org',
    { role: 'super_admin', is_active: true },
    'permission denied'
  );
  assert.equal(res.authorized, false);
  assert.equal(res.profile, null);
});

test('verifyClientAdminProfile rejects unprovisioned users with no profile row', () => {
  const res = verifyClientAdminProfile('user-1', 'admin@truevineassembly.org', null, null);
  assert.equal(res.authorized, false);
  assert.equal(res.profile, null);
});

test('verifyClientAdminProfile rejects inactive or non-boolean is_active profiles', () => {
  const resFalse = verifyClientAdminProfile('user-1', 'admin@truevineassembly.org', {
    role: 'communications_admin',
    is_active: false,
  });
  assert.equal(resFalse.authorized, false);
  assert.equal(resFalse.profile, null);

  const resNull = verifyClientAdminProfile('user-1', 'admin@truevineassembly.org', {
    role: 'super_admin',
    is_active: null,
  });
  assert.equal(resNull.authorized, false);
  assert.equal(resNull.profile, null);
});

test('verifyClientAdminProfile rejects invalid roles', () => {
  const res = verifyClientAdminProfile('user-1', 'admin@truevineassembly.org', {
    role: 'member',
    is_active: true,
  });
  assert.equal(res.authorized, false);
  assert.equal(res.profile, null);
});

test('verifyClientAdminProfile authorizes active super_admin and communications_admin', () => {
  const res = verifyClientAdminProfile('user-1', 'admin@truevineassembly.org', {
    full_name: 'Pastor John',
    email: 'admin@truevineassembly.org',
    company_name: 'RCCG True Vine Assembly',
    church_unit: 'Media & Communications',
    role: 'super_admin',
    is_active: true,
    default_sender_id: 'TrueVine',
    default_country_code: '+234',
    created_at: '2026-01-10T09:00:00Z',
  });
  assert.equal(res.authorized, true);
  if (res.authorized) {
    assert.equal(res.profile.role, 'super_admin');
    assert.equal(res.profile.isActive, true);
    assert.equal(res.profile.fullName, 'Pastor John');
    assert.equal(res.profile.createdAt, '2026-01-10');
  }
});

test('parseRecoveryUrlParams detects recovery hash, token_hash OTP, and expired link errors', () => {
  const hashRecovery = parseRecoveryUrlParams('', '#access_token=abc&refresh_token=def&type=recovery');
  assert.equal(hashRecovery.isRecoveryOrInvite, true);
  assert.equal(hashRecovery.flowType, 'recovery');
  assert.equal(hashRecovery.urlError, null);

  const otpRecovery = parseRecoveryUrlParams('?token_hash=th_123&type=invite', '');
  assert.equal(otpRecovery.isRecoveryOrInvite, true);
  assert.equal(otpRecovery.flowType, 'invite');
  assert.equal(otpRecovery.tokenHash, 'th_123');
  assert.equal(otpRecovery.otpType, 'invite');

  const expiredLink = parseRecoveryUrlParams('', '#error=access_denied&error_description=Email+link+is+invalid+or+has+expired');
  assert.equal(expiredLink.urlError, 'Email link is invalid or has expired');
});

test('validatePasswordCredentials enforces length, complexity, and matching confirmation', () => {
  assert.equal(validatePasswordCredentials('short1', 'short1').valid, false);
  assert.equal(validatePasswordCredentials('onlyletters', 'onlyletters').valid, false);
  assert.equal(validatePasswordCredentials('12345678', '12345678').valid, false);
  assert.equal(validatePasswordCredentials('VineLink2026', 'Mismatch2026').valid, false);
  assert.equal(validatePasswordCredentials('VineLink2026', 'VineLink2026').valid, true);
});
