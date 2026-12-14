import { handleApiRequest, ApiEnv } from './server/apiHandler';
import { runScheduledMessagesProcessor } from './server/scheduler';

export interface WorkerEnv extends ApiEnv {
  ASSETS?: {
    fetch: (request: Request) => Promise<Response>;
  };
  [key: string]: unknown;
}

export default {
  async fetch(request: Request, env: WorkerEnv, _ctx?: unknown): Promise<Response> {
    const url = new URL(request.url);

    // 1. Route all /api/* endpoints to the VineLink API handler
    if (url.pathname.startsWith('/api/') || url.pathname === '/api') {
      return handleApiRequest(request, env);
    }

    // 2. Serve static assets via Cloudflare Workers Static Assets binding (ASSETS)
    if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
      const response = await env.ASSETS.fetch(request);
      if (response.status !== 404) {
        return response;
      }

      // Single-Page Application (SPA) routing fallback:
      if (request.method.toUpperCase() === 'GET' || request.method.toUpperCase() === 'HEAD') {
        const indexRequest = new Request(new URL('/index.html', request.url), request);
        return env.ASSETS.fetch(indexRequest);
      }

      return response;
    }

    return new Response('Not Found', { status: 404 });
  },

  async scheduled(_controller: unknown, env: WorkerEnv, _ctx: unknown): Promise<void> {
    try {
      await runScheduledMessagesProcessor(env);
    } catch (err) {
      console.error('Scheduled cron execution error:', err);
    }
  },
};
