import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const DEFAULT_CONFIG_ERROR =
  'VineLink cannot connect to Supabase. Please configure valid VITE_SUPABASE_URL (HTTP/HTTPS) and VITE_SUPABASE_ANON_KEY environment variables.';

const rawSupabaseUrl =
  typeof import.meta.env?.VITE_SUPABASE_URL === 'string'
    ? import.meta.env.VITE_SUPABASE_URL.trim()
    : '';

const rawSupabaseAnonKey =
  typeof import.meta.env?.VITE_SUPABASE_ANON_KEY === 'string'
    ? import.meta.env.VITE_SUPABASE_ANON_KEY.trim()
    : '';

function isPlaceholderValue(value: string): boolean {
  const normalized = value.toLowerCase();
  if (!normalized) return true;

  return (
    normalized.includes('placeholder') ||
    normalized.includes('your_supabase_') ||
    normalized.includes('your-supabase-') ||
    normalized.includes('example.supabase.co') ||
    normalized.includes('your-project') ||
    normalized === 'changeme' ||
    normalized === 'undefined' ||
    normalized === 'null'
  );
}

function isValidHttpOrHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return Boolean(parsed.hostname) && !isPlaceholderValue(parsed.hostname);
  } catch {
    return false;
  }
}

function validateSupabaseEnv(
  url: string,
  anonKey: string
): { isValid: boolean; errorMessage: string } {
  if (!url || !anonKey) {
    return {
      isValid: false,
      errorMessage:
        'Supabase configuration is missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.',
    };
  }

  if (isPlaceholderValue(url) || isPlaceholderValue(anonKey)) {
    return {
      isValid: false,
      errorMessage:
        'Supabase configuration contains placeholder values. Replace VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY with your live project credentials.',
    };
  }

  if (!isValidHttpOrHttpsUrl(url)) {
    return {
      isValid: false,
      errorMessage:
        'VITE_SUPABASE_URL must be a valid http:// or https:// URL.',
    };
  }

  return {
    isValid: true,
    errorMessage: DEFAULT_CONFIG_ERROR,
  };
}

const validation = validateSupabaseEnv(rawSupabaseUrl, rawSupabaseAnonKey);

export const isSupabaseConfigured: boolean = validation.isValid;

export const supabaseConfigurationError: string = validation.errorMessage;

function createUnavailableSupabaseClient(errorMessage: string): SupabaseClient {
  const unavailableError = new Error(errorMessage);

  return new Proxy({} as SupabaseClient, {
    get(_target, prop) {
      if (prop === 'then') {
        return undefined;
      }
      throw new Error(
        `Supabase is not configured. ${errorMessage} (Attempted to access property '${String(
          prop
        )}' on unconfigured Supabase client).`
      );
    },
  });
}

export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(rawSupabaseUrl, rawSupabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : createUnavailableSupabaseClient(supabaseConfigurationError);
