import { handleApiRequest, ApiEnv } from './server/apiHandler';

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
      // If the static asset was not found and this is a GET request, serve index.html
      // so client-side React Router handles URLs like /login, /app/dashboard, /app/sms/compose
      if (request.method.toUpperCase() === 'GET' || request.method.toUpperCase() === 'HEAD') {
        const indexRequest = new Request(new URL('/index.html', request.url), request);
        return env.ASSETS.fetch(indexRequest);
      }

      return response;
    }

    return new Response('Not Found', { status: 404 });
  },
};
