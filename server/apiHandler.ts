import { createClient } from '@supabase/supabase-js';
import {
  prepareRecipients,
  isValidSenderId,
  chunkArray,
  normalizePhoneNumber,
  isGsm7Message,
} from '../src/utils/sms';
import { sanitizeBaseUrl } from '../src/utils/url';
import { verifyAdminProfileRow } from './auth';
import {
  getTermiiBaseUrl,
  isTermiiSuccessPayload,
  extractTermiiErrorMessage,
  normalizeSenderIdList,
  classifyTermiiDlrStatus,
  extractDlrFailureReason,
  recomputeCampaignRollup,
  normalizeTermiiHistoryList,
  summarizeTermiiHistory,
  TermiiChannel,
} from './termiiCore';
import { validateScheduledTime, runScheduledMessagesProcessor } from './scheduler';


export interface ApiEnv {
  APP_URL?: string;
  VITE_APP_URL?: string;
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  VITE_SUPABASE_SERVICE_ROLE_KEY?: string;
  TERMII_API_KEY?: string;
  VITE_TERMII_API_KEY?: string;
  TERMII_BASE_URL?: string;
  VITE_TERMII_BASE_URL?: string;
  TERMII_SECRET_KEY?: string;
  VITE_TERMII_SECRET_KEY?: string;
  [key: string]: unknown;
}

export interface VerifiedAdminContext {
  userId: string;
  email: string;
  fullName: string;
  role: 'super_admin' | 'communications_admin';
  token: string;
}

const SENSITIVE_AUDIT_KEYS = /password|secret|token|api_?key|authorization|signature/i;

export function jsonResponse(body: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Termii-Signature',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      ...extraHeaders,
    },
  });
}

function sanitizeAuditDetails(details: unknown): Record<string, unknown> {
  if (!details || typeof details !== 'object' || Array.isArray(details)) return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(details as Record<string, unknown>)) {
    if (SENSITIVE_AUDIT_KEYS.test(k)) continue;
    clean[k] = v;
  }
  return clean;
}

/**
 * Safe runtime configuration diagnostics. This reports only whether a setting
 * is present and where it was resolved from; it never returns credential values.
 */
function inspectEnvSetting(
  env: ApiEnv,
  primaryName: string,
  viteName?: string
): { configured: boolean; source: 'runtime' | 'process' | 'missing' } {
  const proc = typeof process !== 'undefined' ? process.env : undefined;
  const runtimePrimary = env[primaryName];
  if (typeof runtimePrimary === 'string' && runtimePrimary.trim()) {
    return { configured: true, source: 'runtime' };
  }
  if (viteName) {
    const runtimeVite = env[viteName];
    if (typeof runtimeVite === 'string' && runtimeVite.trim()) {
      return { configured: true, source: 'runtime' };
    }
  }
  const processPrimary = proc?.[primaryName];
  if (typeof processPrimary === 'string' && processPrimary.trim()) {
    return { configured: true, source: 'process' };
  }
  if (viteName) {
    const processVite = proc?.[viteName];
    if (typeof processVite === 'string' && processVite.trim()) {
      return { configured: true, source: 'process' };
    }
  }
  return { configured: false, source: 'missing' };
}

export function getResolvedSupabaseEnv(env: ApiEnv) {
  const proc = typeof process !== 'undefined' ? process.env : undefined;
  const url = String(
    env.SUPABASE_URL ||
    env.VITE_SUPABASE_URL ||
    proc?.SUPABASE_URL ||
    proc?.VITE_SUPABASE_URL ||
    ''
  ).trim();

  const anonKey = String(
    env.SUPABASE_ANON_KEY ||
    env.VITE_SUPABASE_ANON_KEY ||
    proc?.SUPABASE_ANON_KEY ||
    proc?.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  const serviceRoleKey = String(
    env.SUPABASE_SERVICE_ROLE_KEY ||
    env.VITE_SUPABASE_SERVICE_ROLE_KEY ||
    proc?.SUPABASE_SERVICE_ROLE_KEY ||
    proc?.VITE_SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();

  return { url, anonKey, serviceRoleKey };
}

export function getResolvedTermiiEnv(env: ApiEnv) {
  const proc = typeof process !== 'undefined' ? process.env : undefined;
  const apiKey = String(
    env.TERMII_API_KEY ||
    env.VITE_TERMII_API_KEY ||
    proc?.TERMII_API_KEY ||
    proc?.VITE_TERMII_API_KEY ||
    ''
  ).trim();

  const rawBaseUrl = String(
    env.TERMII_BASE_URL ||
    env.VITE_TERMII_BASE_URL ||
    proc?.TERMII_BASE_URL ||
    proc?.VITE_TERMII_BASE_URL ||
    ''
  ).trim();

  const baseUrl = getTermiiBaseUrl(rawBaseUrl || undefined);

  const secretKey = String(
    env.TERMII_SECRET_KEY ||
    env.VITE_TERMII_SECRET_KEY ||
    proc?.TERMII_SECRET_KEY ||
    proc?.VITE_TERMII_SECRET_KEY ||
    ''
  ).trim();

  return { apiKey, baseUrl, secretKey };
}

function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp && cfIp.trim()) return cfIp.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded && forwarded.trim()) return forwarded.split(',')[0].trim();
  return '';
}

function resolveAppOrigin(request: Request, env: ApiEnv): string | undefined {
  const proc = typeof process !== 'undefined' ? process.env : undefined;
  const configured =
    sanitizeBaseUrl(String(env.APP_URL || env.VITE_APP_URL || proc?.APP_URL || proc?.VITE_APP_URL || ''));
  if (configured) return configured;
  try {
    const u = new URL(request.url);
    if (!/localhost|127\.0\.0\.1/i.test(u.hostname)) {
      return sanitizeBaseUrl(u.origin) || undefined;
    }
  } catch {
    // ignore
  }
  return undefined;
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeStringEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyWebCryptoTermiiSignature(
  rawBody: string,
  signatureHeader: string | null,
  secretKey: string | undefined
): Promise<boolean> {
  const secret = (secretKey || '').trim();
  const signature = (signatureHeader || '').trim().toLowerCase();
  if (!secret || !signature) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody));
  const expected = toHex(sigBuf).toLowerCase();
  return timingSafeStringEqual(expected, signature);
}

async function computeSha256Hex(rawBody: string): Promise<string> {
  const encoder = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(rawBody || ''));
  return toHex(digest);
}

async function safeParseJsonResponse(response: globalThis.Response): Promise<any> {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

async function parseJsonRequestBody(request: Request): Promise<{ ok: true; data: any; rawBody: string } | { ok: false }> {
  const rawBody = await request.text();
  if (!rawBody) return { ok: true, data: {}, rawBody: '' };
  try {
    return { ok: true, data: JSON.parse(rawBody), rawBody };
  } catch {
    return { ok: false };
  }
}

async function authenticateAdmin(
  request: Request,
  env: ApiEnv
): Promise<{ ok: true; admin: VerifiedAdminContext } | { ok: false; response: Response }> {
  const { url, anonKey } = getResolvedSupabaseEnv(env);
  if (!url || !anonKey) {
    return {
      ok: false,
      response: jsonResponse(
        { success: false, error: 'Supabase authentication is not configured on the server.' },
        503
      ),
    };
  }

  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return {
      ok: false,
      response: jsonResponse({ success: false, error: 'Authentication required. Please sign in.' }, 401),
    };
  }

  try {
    const supabaseClient = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabaseClient.auth.getUser(token);
    if (error || !data?.user) {
      return {
        ok: false,
        response: jsonResponse(
          { success: false, error: 'Invalid or expired session. Please sign in again.' },
          401
        ),
      };
    }

    const { data: profile, error: profileError } = await supabaseClient
      .from('profiles')
      .select('role, is_active, full_name')
      .eq('id', data.user.id)
      .maybeSingle();

    const verification = verifyAdminProfileRow(profile, profileError?.message);
    if (!verification.authorized) {
      return {
        ok: false,
        response: jsonResponse({ success: false, error: verification.error }, verification.status),
      };
    }

    return {
      ok: true,
      admin: {
        userId: data.user.id,
        email: data.user.email || '',
        fullName: (profile?.full_name as string | undefined) || data.user.email || 'Administrator',
        role: verification.role,
        token,
      },
    };
  } catch (err: any) {
    return {
      ok: false,
      response: jsonResponse(
        { success: false, error: err?.message || 'Unable to verify administrator session.' },
        500
      ),
    };
  }
}

/**
 * Main API request dispatcher for VineLink.
 * Handles all /api/* requests across Cloudflare Workers, Cloudflare Pages, and serverless environments.
 */
export async function handleApiRequest(
  request: Request,
  env: ApiEnv = {},
  routeParts?: string[]
): Promise<Response> {
  const method = request.method.toUpperCase();

  // Support OPTIONS preflight requests
  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Termii-Signature',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Max-Age': '86400',
      },
    });
  }

  const url = new URL(request.url);
  const effectiveRouteParts =
    routeParts && routeParts.length > 0
      ? routeParts
      : url.pathname.replace(/^\/?api\/?/, '').split('/').filter(Boolean);
  const routePath = `/${effectiveRouteParts.join('/')}`;

  // Diagnostic endpoint: presence/source only; never exposes credential values.
  // Remove this endpoint after the Cloudflare runtime configuration issue is resolved.
  if (method === 'GET' && routePath === '/health/config') {
    const settings = {
      SUPABASE_URL: inspectEnvSetting(env, 'SUPABASE_URL', 'VITE_SUPABASE_URL'),
      SUPABASE_ANON_KEY: inspectEnvSetting(env, 'SUPABASE_ANON_KEY', 'VITE_SUPABASE_ANON_KEY'),
      SUPABASE_SERVICE_ROLE_KEY: inspectEnvSetting(env, 'SUPABASE_SERVICE_ROLE_KEY', 'VITE_SUPABASE_SERVICE_ROLE_KEY'),
      TERMII_API_KEY: inspectEnvSetting(env, 'TERMII_API_KEY', 'VITE_TERMII_API_KEY'),
      TERMII_BASE_URL: inspectEnvSetting(env, 'TERMII_BASE_URL', 'VITE_TERMII_BASE_URL'),
      APP_URL: inspectEnvSetting(env, 'APP_URL', 'VITE_APP_URL'),
      TERMII_SECRET_KEY: inspectEnvSetting(env, 'TERMII_SECRET_KEY', 'VITE_TERMII_SECRET_KEY'),
    };
    return jsonResponse({
      diagnostic: true,
      runtime: 'cloudflare-worker',
      envObjectReceived: Boolean(env && typeof env === 'object'),
      settings,
      note: 'Only presence and source are reported. No credential values are returned.',
    });
  }

  // 1. GET /api/health
  if (method === 'GET' && routePath === '/health') {
    const { url: supaUrl, anonKey, serviceRoleKey } = getResolvedSupabaseEnv(env);
    const { apiKey, secretKey } = getResolvedTermiiEnv(env);

    return jsonResponse({
      status: 'ok',
      runtime: 'cloudflare-worker',
      service: 'VineLink — RCCG True Vine Assembly',
      supabaseConfigured: Boolean(supaUrl && anonKey),
      termiiConfigured: Boolean(apiKey),
      adminProvisioningEnabled: Boolean(supaUrl && serviceRoleKey),
      webhookDbUpdatesEnabled: Boolean(supaUrl && serviceRoleKey && secretKey),
      timestamp: new Date().toISOString(),
    });
  }

  // 2. POST /api/auth/login-failure
  if (method === 'POST' && routePath === '/auth/login-failure') {
    const parsed = await parseJsonRequestBody(request);
    if (!parsed.ok) return jsonResponse({ logged: false, error: 'Malformed JSON request body.' }, 400);

    const { url: supaUrl, serviceRoleKey } = getResolvedSupabaseEnv(env);
    if (!supaUrl || !serviceRoleKey) {
      return jsonResponse({ logged: false }, 202);
    }

    const ipAddress = getClientIp(request);
    const attemptedEmail = String(parsed.data?.email || '').trim().toLowerCase().slice(0, 180);
    const reason = String(parsed.data?.reason || 'Authentication failed').trim().slice(0, 240);
    const userAgent = String(request.headers.get('user-agent') || '').slice(0, 300);

    try {
      const supabaseAdmin = createClient(supaUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await supabaseAdmin.from('audit_logs').insert({
        actor_id: null,
        actor_email: attemptedEmail,
        actor_name: 'Sign-In Attempt',
        action: 'administrator_login_failed',
        entity_type: 'auth',
        entity_id: attemptedEmail,
        description: `Failed login attempt for ${attemptedEmail || 'unknown email'}: ${reason}`,
        ip_address: ipAddress,
        user_agent: userAgent,
        details: { attempted_email: attemptedEmail, reason },
      });
      return jsonResponse({ logged: true }, 200);
    } catch {
      return jsonResponse({ logged: false }, 202);
    }
  }

  // 3. POST /api/webhooks/termii
  if (method === 'POST' && routePath === '/webhooks/termii') {
    const parsed = await parseJsonRequestBody(request);
    if (!parsed.ok) return jsonResponse({ received: false, error: 'Malformed JSON request body.' }, 400);

    const { secretKey } = getResolvedTermiiEnv(env);
    if (!secretKey) {
      return jsonResponse(
        { received: false, error: 'Webhook verification secret (TERMII_SECRET_KEY) is not configured.' },
        503
      );
    }

    const signature = request.headers.get('x-termii-signature');
    const sigValid = await verifyWebCryptoTermiiSignature(parsed.rawBody, signature, secretKey);
    if (!sigValid) {
      return jsonResponse({ received: false, error: 'Invalid webhook signature.' }, 401);
    }

    const body = parsed.data || {};
    const messageId = typeof body?.message_id === 'string' ? body.message_id.trim() : '';
    const receiverRaw = typeof body?.receiver === 'string' ? body.receiver.trim() : '';
    const normalizedReceiver = receiverRaw ? normalizePhoneNumber(receiverRaw) || receiverRaw : '';
    const statusText = typeof body?.status === 'string' ? body.status.trim() : '';
    const outcome = classifyTermiiDlrStatus(statusText);
    const failureReason = extractDlrFailureReason(body, outcome);
    const payloadHash = await computeSha256Hex(parsed.rawBody || JSON.stringify(body));
    const nowIso = new Date().toISOString();

    const { url: supaUrl, serviceRoleKey } = getResolvedSupabaseEnv(env);
    if (supaUrl && serviceRoleKey && messageId) {
      try {
        const supabaseAdmin = createClient(supaUrl, serviceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });

        let targetCampaignId: string | null = null;
        let targetRecipientId: string | null = null;

        if (normalizedReceiver) {
          const { data: recipientRow } = await supabaseAdmin
            .from('campaign_recipients')
            .select('id, campaign_id')
            .eq('provider_message_id', messageId)
            .eq('phone', normalizedReceiver)
            .maybeSingle();

          if (recipientRow) {
            targetRecipientId = recipientRow.id;
            targetCampaignId = recipientRow.campaign_id;
          }
        }

        if (!targetCampaignId) {
          const { data: camp } = await supabaseAdmin
            .from('campaigns')
            .select('id')
            .eq('provider_message_id', messageId)
            .maybeSingle();
          targetCampaignId = camp?.id || null;
        }

        const { error: dlrInsertErr } = await supabaseAdmin.from('delivery_reports').insert({
          campaign_id: targetCampaignId,
          recipient_id: targetRecipientId,
          provider_message_id: messageId,
          receiver: normalizedReceiver,
          raw_status: statusText || 'UNKNOWN',
          normalized_status: outcome,
          failure_reason: failureReason,
          payload_hash: payloadHash,
          raw_payload: body,
          received_at: nowIso,
        });

        if (dlrInsertErr && (dlrInsertErr as any).code === '23505') {
          return jsonResponse({ received: true, deduplicated: true, messageId, outcome }, 200);
        }

        if (
          targetRecipientId &&
          (outcome === 'delivered' || outcome === 'failed' || outcome === 'rejected' || outcome === 'unknown')
        ) {
          const recipientUpdate: Record<string, unknown> = {
            delivery_status: outcome,
            status_detail: statusText || outcome,
            failure_reason: failureReason,
            dlr_received_at: nowIso,
            updated_at: nowIso,
          };
          if (outcome === 'delivered') recipientUpdate.delivered_at = nowIso;
          if (outcome === 'failed') recipientUpdate.failed_at = nowIso;
          if (outcome === 'rejected') recipientUpdate.rejected_at = nowIso;

          await supabaseAdmin
            .from('campaign_recipients')
            .update(recipientUpdate)
            .eq('id', targetRecipientId);
        }

        if (targetCampaignId && (outcome === 'delivered' || outcome === 'failed' || outcome === 'rejected')) {
          const { data: recipients } = await supabaseAdmin
            .from('campaign_recipients')
            .select('delivery_status')
            .eq('campaign_id', targetCampaignId);

          const { data: campInfo } = await supabaseAdmin
            .from('campaigns')
            .select('recipient_count, delivered_count, failed_count, rejected_count, status')
            .eq('id', targetCampaignId)
            .single();

          if (campInfo) {
            const rollup = recomputeCampaignRollup({
              recipientCount: Number(campInfo.recipient_count || 0),
              recipients: recipients || [],
              fallbackOutcome: outcome,
              currentDelivered: Number(campInfo.delivered_count || 0),
              currentFailed: Number(campInfo.failed_count || 0),
              currentRejected: Number(campInfo.rejected_count || 0),
            });

            const campaignUpdate: Record<string, unknown> = {
              delivered_count: rollup.delivered,
              failed_count: rollup.failed,
              rejected_count: rollup.rejected,
              unknown_count: rollup.unknown,
              delivery_rate: rollup.deliveryRate,
              status: rollup.status,
              status_updated_at: nowIso,
            };
            if (failureReason) campaignUpdate.failure_reason = failureReason;
            if (rollup.status === 'delivered') campaignUpdate.delivered_at = nowIso;
            if (rollup.status === 'failed' || rollup.status === 'rejected') {
              campaignUpdate.failed_at = nowIso;
            }

            await supabaseAdmin
              .from('campaigns')
              .update(campaignUpdate)
              .eq('id', targetCampaignId);

            if (campInfo.status !== rollup.status) {
              await supabaseAdmin.from('audit_logs').insert({
                actor_id: null,
                actor_email: 'termii-dlr-webhook@vinelink.system',
                actor_name: 'Termii Delivery Report',
                action: 'campaign_delivery_status_updated',
                entity_type: 'campaign',
                entity_id: targetCampaignId,
                description: `Campaign status updated from ${campInfo.status} to ${rollup.status}`,
                details: {
                  previous_status: campInfo.status,
                  new_status: rollup.status,
                  delivered: rollup.delivered,
                  failed: rollup.failed,
                  rejected: rollup.rejected,
                },
              });
            }
          }
        }
      } catch (err) {
        console.error('Failed to process Termii webhook update:', err);
      }
    }

    return jsonResponse({ received: true, messageId: messageId || null, outcome }, 200);
  }

  // 10. POST /api/scheduled/run (automated background processor runner)
  if (method === 'POST' && routePath === '/scheduled/run') {
    const result = await runScheduledMessagesProcessor(env);
    return jsonResponse({ success: true, ...result }, 200);
  }

  const KNOWN_PROTECTED_ROUTES = [
    'POST /audit/log',
    'POST /admin/invite',
    'GET /termii/balance',
    'GET /termii/history',
    'GET /termii/sender-ids',
    'POST /termii/sender-ids/request',
    'POST /termii/send',
    'GET /scheduled-messages',
    'POST /scheduled-messages',
  ];

  const isScheduledMessageDynamic =
    effectiveRouteParts[0] === 'scheduled-messages' && effectiveRouteParts.length >= 2;

  const routeSignature = `${method} ${routePath}`;
  if (!KNOWN_PROTECTED_ROUTES.includes(routeSignature) && !isScheduledMessageDynamic) {
    return jsonResponse({ success: false, error: 'API endpoint not found.' }, 404);
  }

  // All remaining routes require verified active administrator authentication
  const authResult = await authenticateAdmin(request, env);
  if (!authResult.ok) return authResult.response;
  const admin = authResult.admin;

  const { url: supaUrl, anonKey, serviceRoleKey } = getResolvedSupabaseEnv(env);
  const supabaseClient = serviceRoleKey
    ? createClient(supaUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : createClient(supaUrl, anonKey, {
        global: { headers: { Authorization: `Bearer ${admin.token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });

  // Scheduled Messages CRUD & Actions
  if (effectiveRouteParts[0] === 'scheduled-messages') {
    const msgId = effectiveRouteParts[1];
    const action = effectiveRouteParts[2];

    if (!msgId && method === 'GET') {
      const { data, error } = await supabaseClient
        .from('scheduled_messages')
        .select('*, scheduled_message_recipients(*)')
        .order('scheduled_at', { ascending: false });

      if (error) return jsonResponse({ success: false, error: error.message }, 500);
      return jsonResponse({ success: true, messages: data || [] }, 200);
    }

    if (!msgId && method === 'POST') {
      const parsed = await parseJsonRequestBody(request);
      if (!parsed.ok) return jsonResponse({ success: false, error: 'Malformed JSON request body.' }, 400);

      const body = parsed.data || {};
      const title = String(body.title || 'Scheduled Announcement').trim();
      const messageBody = String(body.messageBody || '').trim();
      const senderId = String(body.senderId || 'rccgtva').trim();
      const channel: TermiiChannel = body.channel === 'dnd' ? 'dnd' : 'generic';
      const scheduledAt = String(body.scheduledAt || '');
      const timezone = String(body.timezone || 'Africa/Lagos');
      const rawRecipients = Array.isArray(body.recipients) ? body.recipients : [];

      if (!messageBody) return jsonResponse({ success: false, error: 'Message body is required.' }, 400);
      const timeCheck = validateScheduledTime(scheduledAt, timezone);
      if (!timeCheck.valid) return jsonResponse({ success: false, error: timeCheck.error }, 400);

      if (rawRecipients.length === 0) {
        return jsonResponse({ success: false, error: 'At least one recipient is required.' }, 400);
      }

      const { data: newMsg, error: msgErr } = await supabaseClient
        .from('scheduled_messages')
        .insert({
          user_id: admin.userId,
          created_by: admin.userId,
          title,
          message_body: messageBody,
          sender_id: senderId,
          channel,
          scheduled_at: scheduledAt,
          timezone,
          status: 'scheduled',
          recipient_count: rawRecipients.length,
        })
        .select()
        .single();

      if (msgErr || !newMsg) {
        return jsonResponse({ success: false, error: msgErr?.message || 'Failed to create scheduled message.' }, 500);
      }

      const recipientRows = rawRecipients.map((r: any) => ({
        scheduled_message_id: newMsg.id,
        contact_id: r.contactId || null,
        recipient_name: r.recipientName || '',
        phone: r.phone,
        status: 'pending',
      }));

      await supabaseClient.from('scheduled_message_recipients').insert(recipientRows);

      try {
        await supabaseClient.from('audit_logs').insert({
          actor_id: admin.userId,
          actor_email: admin.email,
          actor_name: admin.fullName,
          action: 'message_scheduled',
          entity_type: 'scheduled_message',
          entity_id: newMsg.id,
          description: `Scheduled SMS message "${title}" for ${scheduledAt} (${timezone}) to ${rawRecipients.length} recipients.`,
          details: { title, scheduled_at: scheduledAt, recipient_count: rawRecipients.length },
        });
      } catch {}

      return jsonResponse({ success: true, message: newMsg }, 201);
    }

    if (msgId && action === 'cancel' && method === 'POST') {
      const { data: existing } = await supabaseClient
        .from('scheduled_messages')
        .select('*')
        .eq('id', msgId)
        .single();

      if (!existing) return jsonResponse({ success: false, error: 'Scheduled message not found.' }, 404);
      if (['processing', 'sent', 'completed'].includes(existing.status)) {
        return jsonResponse({ success: false, error: 'Cannot cancel a message that is already processing or sent.' }, 400);
      }

      const { data: updated, error: upErr } = await supabaseClient
        .from('scheduled_messages')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', msgId)
        .select()
        .single();

      if (upErr) return jsonResponse({ success: false, error: upErr.message }, 500);

      try {
        await supabaseClient.from('audit_logs').insert({
          actor_id: admin.userId,
          actor_email: admin.email,
          actor_name: admin.fullName,
          action: 'message_cancelled',
          entity_type: 'scheduled_message',
          entity_id: msgId,
          description: `Cancelled scheduled message: ${existing.title}`,
        });
      } catch {}

      return jsonResponse({ success: true, message: updated }, 200);
    }

    if (msgId && action === 'retry' && method === 'POST') {
      const { data: existing } = await supabaseClient
        .from('scheduled_messages')
        .select('*')
        .eq('id', msgId)
        .single();

      if (!existing) return jsonResponse({ success: false, error: 'Scheduled message not found.' }, 404);

      const { data: updated, error: upErr } = await supabaseClient
        .from('scheduled_messages')
        .update({ status: 'scheduled', last_error: null, updated_at: new Date().toISOString() })
        .eq('id', msgId)
        .select()
        .single();

      if (upErr) return jsonResponse({ success: false, error: upErr.message }, 500);

      try {
        await supabaseClient.from('audit_logs').insert({
          actor_id: admin.userId,
          actor_email: admin.email,
          actor_name: admin.fullName,
          action: 'message_rescheduled',
          entity_type: 'scheduled_message',
          entity_id: msgId,
          description: `Reset failed scheduled message for retry: ${existing.title}`,
        });
      } catch {}

      return jsonResponse({ success: true, message: updated }, 200);
    }
  }


  // 4. POST /api/audit/log
  if (method === 'POST' && routePath === '/audit/log') {
    const parsed = await parseJsonRequestBody(request);
    if (!parsed.ok) return jsonResponse({ success: false, error: 'Malformed JSON request body.' }, 400);

    const { url: supaUrl, anonKey, serviceRoleKey } = getResolvedSupabaseEnv(env);
    if (!supaUrl || !anonKey) {
      return jsonResponse({ success: false, error: 'Supabase unavailable.' }, 503);
    }

    const action = String(parsed.data?.action || '').trim().slice(0, 80);
    const entityType = String(parsed.data?.entityType || '').trim().slice(0, 80);
    const entityId = String(parsed.data?.entityId || '').trim().slice(0, 120);
    const description = String(parsed.data?.description || '').trim().slice(0, 400);
    const details = sanitizeAuditDetails(parsed.data?.details);
    const ipAddress = getClientIp(request);
    const userAgent = String(request.headers.get('user-agent') || '').slice(0, 300);

    if (!action || !entityType) {
      return jsonResponse({ success: false, error: 'Action and resource type are required.' }, 400);
    }

    try {
      const client = serviceRoleKey
        ? createClient(supaUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
        : createClient(supaUrl, anonKey, {
            global: { headers: { Authorization: `Bearer ${admin.token}` } },
            auth: { persistSession: false, autoRefreshToken: false },
          });

      const entry = {
        actor_id: admin.userId,
        actor_email: admin.email,
        actor_name: admin.fullName,
        action,
        entity_type: entityType,
        entity_id: entityId,
        description,
        ip_address: ipAddress,
        user_agent: userAgent,
        details,
      };

      const { error } = await client.from('audit_logs').insert(entry);
      if (error) {
        await client.from('audit_logs').insert({
          actor_id: admin.userId,
          actor_email: admin.email,
          actor_name: admin.fullName,
          action,
          entity_type: entityType,
          entity_id: entityId,
          details,
        });
      }
      return jsonResponse({ success: true }, 201);
    } catch {
      return jsonResponse({ success: false }, 200);
    }
  }

  // 5. POST /api/admin/invite (Super Admin ONLY)
  if (method === 'POST' && routePath === '/admin/invite') {
    if (admin.role !== 'super_admin') {
      return jsonResponse(
        { success: false, error: 'Super Administrator privileges are required for this action.' },
        403
      );
    }
    const parsed = await parseJsonRequestBody(request);
    if (!parsed.ok) return jsonResponse({ success: false, error: 'Malformed JSON request body.' }, 400);

    const { url: supaUrl, serviceRoleKey } = getResolvedSupabaseEnv(env);
    if (!supaUrl || !serviceRoleKey) {
      return jsonResponse(
        {
          success: false,
          error: 'Server-side administrator invitation requires SUPABASE_SERVICE_ROLE_KEY in environment secrets.',
        },
        501
      );
    }

    const email = String(parsed.data?.email || '').trim().toLowerCase();
    const fullName = String(parsed.data?.fullName || '').trim();
    const role = parsed.data?.role === 'super_admin' ? 'super_admin' : 'communications_admin';
    const churchUnit = String(parsed.data?.churchUnit || '').trim();

    if (!email || !fullName) {
      return jsonResponse({ success: false, error: 'Full name and email address are required.' }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ success: false, error: 'Please provide a valid email address.' }, 400);
    }

    try {
      const supabaseAdmin = createClient(supaUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const appOrigin = resolveAppOrigin(request, env);
      const redirectTo = appOrigin ? `${appOrigin}/reset-password` : undefined;

      const { data, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
        data: {
          full_name: fullName,
          company_name: 'RCCG True Vine Assembly',
          church_unit: churchUnit,
        },
        redirectTo,
      });

      if (error) return jsonResponse({ success: false, error: error.message }, 400);
      if (!data?.user?.id) {
        return jsonResponse({ success: false, error: 'Invitation user record was not created.' }, 500);
      }

      const { error: upsertError } = await supabaseAdmin.from('profiles').upsert({
        id: data.user.id,
        full_name: fullName,
        email,
        company_name: 'RCCG True Vine Assembly',
        church_unit: churchUnit,
        role,
        is_active: true,
      });

      if (upsertError) {
        return jsonResponse(
          {
            success: false,
            error: `User invited, but failed to provision administrator profile: ${upsertError.message}`,
          },
          500
        );
      }

      await supabaseAdmin.from('audit_logs').insert({
        actor_id: admin.userId,
        actor_email: admin.email,
        actor_name: admin.fullName,
        action: 'administrator_invited',
        entity_type: 'profile',
        entity_id: data.user.id,
        description: `Invited ${fullName} (${email}) as ${role}`,
        ip_address: getClientIp(request),
        user_agent: String(request.headers.get('user-agent') || '').slice(0, 300),
        details: { invited_email: email, role, church_unit: churchUnit },
      });

      return jsonResponse({
        success: true,
        message: `Invitation sent to ${email}.`,
        userId: data.user.id,
      });
    } catch (err: any) {
      return jsonResponse({ success: false, error: err?.message || 'Failed to invite administrator.' }, 500);
    }
  }

  // 6. GET /api/termii/balance (Authorized Admins: Super Admin & Communications Admin)
  if (method === 'GET' && routePath === '/termii/balance') {
    if (admin.role !== 'super_admin' && admin.role !== 'communications_admin') {
      return jsonResponse(
        { success: false, error: 'Administrator privileges are required to view SMS balance.' },
        403
      );
    }

    const { apiKey, baseUrl } = getResolvedTermiiEnv(env);
    if (!apiKey) {
      return jsonResponse({
        configured: false,
        balance: null,
        error: 'Termii API key not configured in environment variables.',
      });
    }

    try {
      const response = await fetch(`${baseUrl}/api/get-balance?api_key=${encodeURIComponent(apiKey)}`);
      const data = await safeParseJsonResponse(response);
      if (response.ok && data.balance !== undefined && data.balance !== null) {
        return jsonResponse({
          configured: true,
          balance: Number(data.balance),
          currency: data.currency || 'NGN',
        });
      }
      return jsonResponse(
        {
          configured: true,
          balance: null,
          error: extractTermiiErrorMessage(data, 'Unable to retrieve balance from Termii.'),
        },
        response.ok ? 400 : response.status
      );
    } catch (err: any) {
      return jsonResponse(
        { configured: true, balance: null, error: err?.message || 'Failed to connect to Termii API.' },
        500
      );
    }
  }

  // 6b. GET /api/termii/history (Authorized Admins: Super Admin & Communications Admin)
  if (method === 'GET' && routePath === '/termii/history') {
    if (admin.role !== 'super_admin' && admin.role !== 'communications_admin') {
      return jsonResponse(
        { success: false, error: 'Administrator privileges are required to view Termii transaction history.' },
        403
      );
    }

    const { apiKey, baseUrl } = getResolvedTermiiEnv(env);
    if (!apiKey) {
      return jsonResponse({
        configured: false,
        transactions: [],
        summary: { totalTransactions: 0, totalSpent: 0, deliveredCount: 0, pendingCount: 0, failedCount: 0 },
        error: 'Termii API key not configured in environment variables.',
      });
    }

    const messageId = (url.searchParams.get('message_id') || '').trim();
    const historyUrl = messageId
      ? `${baseUrl}/api/sms/inbox?api_key=${encodeURIComponent(apiKey)}&message_id=${encodeURIComponent(messageId)}`
      : `${baseUrl}/api/sms/inbox?api_key=${encodeURIComponent(apiKey)}`;

    try {
      const response = await fetch(historyUrl);
      const data = await safeParseJsonResponse(response);

      if (!response.ok) {
        return jsonResponse(
          {
            configured: true,
            transactions: [],
            summary: { totalTransactions: 0, totalSpent: 0, deliveredCount: 0, pendingCount: 0, failedCount: 0 },
            error: extractTermiiErrorMessage(data, 'Unable to retrieve transaction history from Termii.'),
          },
          response.status
        );
      }

      const transactions = normalizeTermiiHistoryList(data);
      const summary = summarizeTermiiHistory(transactions);
      return jsonResponse({
        configured: true,
        transactions,
        summary,
      });
    } catch (err: any) {
      return jsonResponse(
        {
          configured: true,
          transactions: [],
          summary: { totalTransactions: 0, totalSpent: 0, deliveredCount: 0, pendingCount: 0, failedCount: 0 },
          error: err?.message || 'Failed to retrieve transaction history from Termii.',
        },
        500
      );
    }
  }

  // 7. GET /api/termii/sender-ids
  if (method === 'GET' && routePath === '/termii/sender-ids') {
    const { apiKey, baseUrl } = getResolvedTermiiEnv(env);
    if (!apiKey) {
      return jsonResponse({
        configured: false,
        senderIds: [],
        error: 'Termii Sender ID validation is unavailable until the gateway key is configured.',
      });
    }

    try {
      const response = await fetch(`${baseUrl}/api/sender-id?api_key=${encodeURIComponent(apiKey)}`);
      const data = await safeParseJsonResponse(response);
      if (!response.ok) {
        return jsonResponse(
          {
            configured: true,
            senderIds: [],
            error: extractTermiiErrorMessage(data, 'Unable to retrieve Sender IDs from Termii.'),
          },
          response.status
        );
      }

      const normalized = normalizeSenderIdList(data).map(item =>
        admin.role === 'super_admin'
          ? item
          : { senderId: item.senderId, status: item.status }
      );
      return jsonResponse({ configured: true, senderIds: normalized });
    } catch (err: any) {
      return jsonResponse(
        { configured: true, senderIds: [], error: err?.message || 'Failed to retrieve Sender IDs.' },
        500
      );
    }
  }

  // 8. POST /api/termii/sender-ids/request (Super Admin ONLY)
  if (method === 'POST' && routePath === '/termii/sender-ids/request') {
    if (admin.role !== 'super_admin') {
      return jsonResponse(
        { success: false, error: 'Super Administrator privileges are required for this action.' },
        403
      );
    }
    const parsed = await parseJsonRequestBody(request);
    if (!parsed.ok) return jsonResponse({ success: false, error: 'Malformed JSON request body.' }, 400);

    const { apiKey, baseUrl } = getResolvedTermiiEnv(env);
    if (!apiKey) {
      return jsonResponse({ success: false, error: 'Termii API key is not configured on the server.' }, 400);
    }

    const senderId = String(parsed.data?.senderId || '').trim();
    const usecase = String(parsed.data?.usecase || '').trim();
    const company = String(parsed.data?.company || 'RCCG True Vine Assembly').trim();

    if (!isValidSenderId(senderId)) {
      return jsonResponse({ success: false, error: 'Sender ID must be 3-11 alphanumeric characters.' }, 400);
    }
    if (!usecase || !company) {
      return jsonResponse(
        { success: false, error: 'Organisation name and sample message/use case are required by Termii.' },
        400
      );
    }

    try {
      const response = await fetch(`${baseUrl}/api/sender-id/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: apiKey, sender_id: senderId, usecase, company }),
      });
      const data = await safeParseJsonResponse(response);
      if (!response.ok || data?.code === 'error' || data?.status === 'error') {
        return jsonResponse(
          {
            success: false,
            error: extractTermiiErrorMessage(data, 'Termii rejected the Sender ID request.'),
          },
          response.ok ? 400 : response.status
        );
      }
      return jsonResponse({
        success: true,
        message: data?.message || 'Sender ID request submitted to Termii for review.',
      });
    } catch (err: any) {
      return jsonResponse({ success: false, error: err?.message || 'Failed to submit Sender ID request.' }, 500);
    }
  }

  // 9. POST /api/termii/send
  if (method === 'POST' && routePath === '/termii/send') {
    const parsed = await parseJsonRequestBody(request);
    if (!parsed.ok) return jsonResponse({ success: false, error: 'Malformed JSON request body.' }, 400);

    const { apiKey, baseUrl } = getResolvedTermiiEnv(env);
    if (!apiKey) {
      return jsonResponse(
        { success: false, error: 'SMS gateway is not configured on the server. Contact your Super Administrator.' },
        400
      );
    }

    const body = parsed.data || {};
    const rawTo = body?.to;
    const sms = typeof body?.sms === 'string' ? body.sms : '';
    const senderId = String(body?.from || '').trim();
    const channel: TermiiChannel = body?.channel === 'dnd' ? 'dnd' : 'generic';
    const type = body?.type === 'unicode' || !isGsm7Message(sms) ? 'unicode' : 'plain';
    const defaultCountryCode = String(body?.defaultCountryCode || '+234').trim();

    if (!sms.trim()) return jsonResponse({ success: false, error: 'Message body is required.' }, 400);
    if (!isValidSenderId(senderId)) {
      return jsonResponse(
        { success: false, error: 'Sender ID must be 3-11 alphanumeric characters approved in Termii.' },
        400
      );
    }

    const rawList = Array.isArray(rawTo)
      ? rawTo.map(v => String(v))
      : typeof rawTo === 'string'
        ? rawTo.split(/[\n,;]+/)
        : [];
    const prepared = prepareRecipients(rawList, defaultCountryCode);
    if (prepared.valid.length === 0) {
      return jsonResponse(
        {
          success: false,
          error:
            prepared.invalid.length > 0
              ? `No valid recipient phone numbers found. Invalid entries: ${prepared.invalid.slice(0, 5).join(', ')}`
              : 'At least one valid recipient phone number is required.',
          invalidNumbers: prepared.invalid,
        },
        400
      );
    }

    try {
      if (prepared.valid.length === 1) {
        const response = await fetch(`${baseUrl}/api/sms/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            api_key: apiKey,
            to: prepared.valid[0],
            from: senderId,
            sms,
            type,
            channel,
          }),
        });
        const data = await safeParseJsonResponse(response);
        if (!isTermiiSuccessPayload(response.ok, data)) {
          const errMsg = extractTermiiErrorMessage(data, 'Termii rejected the SMS request.');
          return jsonResponse(
            {
              success: false,
              rejected: /reject|sender|invalid/i.test(errMsg),
              error: errMsg,
              invalidNumbers: prepared.invalid,
              duplicatesRemoved: prepared.duplicatesRemoved,
            },
            response.ok ? 400 : response.status
          );
        }

        const msgId = data.message_id || data.message_id_str;
        return jsonResponse({
          success: true,
          submittedCount: 1,
          validRecipients: prepared.valid,
          invalidNumbers: prepared.invalid,
          duplicatesRemoved: prepared.duplicatesRemoved,
          channel,
          senderId,
          messageId: msgId ? String(msgId) : undefined,
          response: {
            code: 'ok',
            message_id: msgId,
            message: data.message || 'Successfully dispatched SMS.',
          },
        });
      }

      // Batch dispatch for multiple recipients (max 100 per Termii batch request)
      const batches = chunkArray(prepared.valid, 100);
      let submittedCount = 0;
      const messageIds: string[] = [];
      const batchResults: any[] = [];

      for (let i = 0; i < batches.length; i++) {
        const batch = batches[i];
        const response = await fetch(`${baseUrl}/api/sms/send/bulk`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            api_key: apiKey,
            to: batch,
            from: senderId,
            sms,
            type,
            channel,
          }),
        });

        const data = await safeParseJsonResponse(response);
        if (!isTermiiSuccessPayload(response.ok, data)) {
          const errMsg = extractTermiiErrorMessage(data, `Termii rejected batch ${i + 1}`);
          if (i === 0) {
            return jsonResponse(
              {
                success: false,
                rejected: /reject|sender|invalid/i.test(errMsg),
                error: errMsg,
                invalidNumbers: prepared.invalid,
                duplicatesRemoved: prepared.duplicatesRemoved,
              },
              response.ok ? 400 : response.status
            );
          }
          return jsonResponse(
            {
              success: submittedCount > 0,
              submittedCount,
              validRecipients: prepared.valid,
              invalidNumbers: prepared.invalid,
              duplicatesRemoved: prepared.duplicatesRemoved,
              error: `Dispatched ${submittedCount} of ${prepared.valid.length} recipients. Batch ${i + 1} failed: ${errMsg}`,
            },
            207
          );
        }

        const msgId = data.message_id || data.message_id_str;
        if (msgId) messageIds.push(String(msgId));
        submittedCount += batch.length;
        batchResults.push({
          batchIndex: i + 1,
          count: batch.length,
          recipients: batch,
          messageId: msgId ? String(msgId) : undefined,
          status: 'sent',
        });
      }

      return jsonResponse({
        success: true,
        submittedCount,
        validRecipients: prepared.valid,
        invalidNumbers: prepared.invalid,
        duplicatesRemoved: prepared.duplicatesRemoved,
        channel,
        senderId,
        messageId: messageIds[0],
        messageIds,
        batchResults,
        response: {
          code: 'ok',
          message_id: messageIds[0],
          message: `Accepted ${submittedCount} message(s) across ${batches.length} batch(es).`,
        },
      });
    } catch (err: any) {
      return jsonResponse(
        { success: false, error: err?.message || 'Failed to dispatch SMS via Termii gateway.' },
        500
      );
    }
  }

  return jsonResponse({ success: false, error: 'API endpoint not found.' }, 404);
}
