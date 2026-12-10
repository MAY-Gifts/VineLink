import { handleApiRequest, ApiEnv } from '../../server/apiHandler';

interface PagesContext {
  request: Request;
  env: ApiEnv;
  params: { route?: string | string[] };
}

/**
 * Cloudflare Pages Functions entry point.
 * Delegates to the unified VineLink handleApiRequest handler.
 */
export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env, params } = context;
  const routeParts = Array.isArray(params?.route)
    ? params.route
    : typeof params?.route === 'string' && params.route
      ? params.route.split('/')
      : undefined;

  return handleApiRequest(request, env, routeParts);
}
