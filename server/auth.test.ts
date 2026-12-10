import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyAdminProfileRow } from './auth';

test('verifyAdminProfileRow rejects profile lookup errors fail-closed', () => {
  const result = verifyAdminProfileRow({ role: 'super_admin', is_active: true }, 'column does not exist');
  assert.equal(result.authorized, false);
  if (!result.authorized) {
    assert.equal(result.status, 500);
  }
});

test('verifyAdminProfileRow rejects unprovisioned/null profiles', () => {
  const result = verifyAdminProfileRow(null, null);
  assert.equal(result.authorized, false);
  if (!result.authorized) {
    assert.equal(result.status, 403);
  }
});

test('verifyAdminProfileRow rejects inactive or null-active profiles', () => {
  const inactive = verifyAdminProfileRow({ role: 'super_admin', is_active: false });
  assert.equal(inactive.authorized, false);
  if (!inactive.authorized) assert.equal(inactive.status, 403);

  const missingFlag = verifyAdminProfileRow({ role: 'communications_admin', is_active: null });
  assert.equal(missingFlag.authorized, false);
  if (!missingFlag.authorized) assert.equal(missingFlag.status, 403);
});

test('verifyAdminProfileRow rejects unknown or unrecognised roles', () => {
  const badRole = verifyAdminProfileRow({ role: 'guest', is_active: true });
  assert.equal(badRole.authorized, false);
  if (!badRole.authorized) assert.equal(badRole.status, 403);

  const emptyRole = verifyAdminProfileRow({ role: '', is_active: true });
  assert.equal(emptyRole.authorized, false);
});

test('verifyAdminProfileRow authorizes active super_admin and communications_admin only', () => {
  const superAdmin = verifyAdminProfileRow({ role: 'super_admin', is_active: true });
  assert.deepEqual(superAdmin, { authorized: true, role: 'super_admin' });

  const commsAdmin = verifyAdminProfileRow({ role: 'communications_admin', is_active: true });
  assert.deepEqual(commsAdmin, { authorized: true, role: 'communications_admin' });
});
