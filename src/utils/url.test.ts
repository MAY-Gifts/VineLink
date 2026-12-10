import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeBaseUrl, getAppBaseUrl, getAuthRedirectUrl } from './url';

test('sanitizeBaseUrl normalizes trailing slashes and blocks invalid protocols', () => {
  assert.equal(sanitizeBaseUrl('https://vinelink.pages.dev/'), 'https://vinelink.pages.dev');
  assert.equal(sanitizeBaseUrl('http://localhost:3000/'), 'http://localhost:3000');
  assert.equal(sanitizeBaseUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeBaseUrl(''), null);
});

test('getAuthRedirectUrl prefers configuredUrl and falls back cleanly to browserOrigin', () => {
  assert.equal(
    getAuthRedirectUrl('/login', {
      configuredUrl: 'https://vinelink.truevineassembly.org/',
      browserOrigin: 'http://localhost:3000',
    }),
    'https://vinelink.truevineassembly.org/login'
  );
  assert.equal(
    getAuthRedirectUrl('login', {
      configuredUrl: '',
      browserOrigin: 'https://vinelink.pages.dev/',
    }),
    'https://vinelink.pages.dev/login'
  );
  assert.equal(getAppBaseUrl({ configuredUrl: '', browserOrigin: '' }), '');
});
