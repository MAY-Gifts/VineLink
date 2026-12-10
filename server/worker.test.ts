import test from 'node:test';
import assert from 'node:assert/strict';
import { handleApiRequest } from './apiHandler';
import worker from '../worker';

test('handleApiRequest handles GET /api/health and returns JSON status ok', async () => {
  const req = new Request('https://vinelink.oghenetegaumunadi.workers.dev/api/health', {
    method: 'GET',
  });
  const res = await handleApiRequest(req, {
    TERMII_API_KEY: 'test_termii_key',
    SUPABASE_URL: 'https://xyz.supabase.co',
    SUPABASE_ANON_KEY: 'test_anon_key',
  });

  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
  const data = await res.json();
  assert.equal(data.status, 'ok');
  assert.equal(data.service, 'VineLink — RCCG True Vine Assembly');
  assert.equal(data.supabaseConfigured, true);
  assert.equal(data.termiiConfigured, true);
});

test('handleApiRequest handles OPTIONS preflight requests', async () => {
  const req = new Request('https://vinelink.oghenetegaumunadi.workers.dev/api/termii/balance', {
    method: 'OPTIONS',
  });
  const res = await handleApiRequest(req, {});
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-methods'), 'GET, POST, PUT, DELETE, OPTIONS');
});

test('handleApiRequest returns 404 for unknown endpoints', async () => {
  const req = new Request('https://vinelink.oghenetegaumunadi.workers.dev/api/unknown-route', {
    method: 'GET',
  });
  const res = await handleApiRequest(req, {});
  assert.equal(res.status, 404);
  const data = await res.json();
  assert.equal(data.success, false);
});

test('worker.fetch routes /api/health to handleApiRequest', async () => {
  const req = new Request('https://vinelink.oghenetegaumunadi.workers.dev/api/health');
  const res = await worker.fetch(req, {
    TERMII_API_KEY: 'abc',
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.status, 'ok');
  assert.equal(data.termiiConfigured, true);
});

test('worker.fetch serves static assets from env.ASSETS', async () => {
  let assetFetched = false;
  const mockAssets = {
    fetch: async (request: Request) => {
      assetFetched = true;
      if (new URL(request.url).pathname === '/assets/index.js') {
        return new Response('console.log("ok");', { status: 200 });
      }
      return new Response('Not Found', { status: 404 });
    },
  };

  const req = new Request('https://vinelink.oghenetegaumunadi.workers.dev/assets/index.js');
  const res = await worker.fetch(req, { ASSETS: mockAssets });
  assert.equal(assetFetched, true);
  assert.equal(res.status, 200);
});

test('worker.fetch falls back to index.html for client-side routes (SPA)', async () => {
  const requestedPaths: string[] = [];
  const mockAssets = {
    fetch: async (request: Request) => {
      const pathname = new URL(request.url).pathname;
      requestedPaths.push(pathname);
      if (pathname === '/index.html') {
        return new Response('<!doctype html><html><body>VineLink</body></html>', { status: 200 });
      }
      return new Response('Not Found', { status: 404 });
    },
  };

  const req = new Request('https://vinelink.oghenetegaumunadi.workers.dev/app/sms/compose');
  const res = await worker.fetch(req, { ASSETS: mockAssets });
  assert.equal(res.status, 200);
  assert.deepEqual(requestedPaths, ['/app/sms/compose', '/index.html']);
  const html = await res.text();
  assert.match(html, /VineLink/);
});
