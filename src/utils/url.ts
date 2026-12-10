/**
 * Resolves environment-aware application base URLs for Supabase Auth redirects
 * (password resets, email confirmation, and administrator invitations) without
 * hardcoding localhost in production deployments.
 */

export function sanitizeBaseUrl(rawUrl: string | undefined | null): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function getAppBaseUrl(options?: {
  configuredUrl?: string;
  browserOrigin?: string;
}): string {
  const configured = sanitizeBaseUrl(options?.configuredUrl);
  if (configured) return configured;

  const browser = sanitizeBaseUrl(options?.browserOrigin);
  if (browser) return browser;

  if (typeof window !== 'undefined' && window.location?.origin) {
    return sanitizeBaseUrl(window.location.origin) || '';
  }

  return '';
}

export function getAuthRedirectUrl(
  path = '/login',
  options?: { configuredUrl?: string; browserOrigin?: string }
): string | undefined {
  const envConfigured =
    options?.configuredUrl !== undefined
      ? options.configuredUrl
      : ((typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_APP_URL) || '');

  const base = getAppBaseUrl({
    configuredUrl: envConfigured,
    browserOrigin: options?.browserOrigin,
  });
  if (!base) return undefined;

  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${cleanPath}`;
}
