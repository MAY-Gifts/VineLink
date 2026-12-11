import express, { Request, Response, NextFunction } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { createClient } from '@supabase/supabase-js';
import {
  prepareRecipients,
  isValidSenderId,
  chunkArray,
  normalizePhoneNumber,
  isGsm7Message,
} from './src/utils/sms';
import {
  getTermiiBaseUrl,
  isTermiiSuccessPayload,
  extractTermiiErrorMessage,
  normalizeSenderIdList,
  verifyTermiiWebhookSignature,
  classifyTermiiDlrStatus,
  extractDlrFailureReason,
  computeWebhookPayloadHash,
  recomputeCampaignRollup,
  normalizeTermiiHistoryList,
  summarizeTermiiHistory,
  TermiiChannel,
} from './server/termii';
import { verifyAdminProfileRow } from './server/auth';
import { sanitizeBaseUrl } from './src/utils/url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface AuthenticatedRequest extends Request {
  authUserId?: string;
  authUserEmail?: string;
  authUserName?: string;
  authUserRole?: 'super_admin' | 'communications_admin';
  rawBody?: string;
}

const loginFailureRateMap = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(ip: string, maxRequests = 20, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = loginFailureRateMap.get(ip);
  if (!entry || entry.resetAt <= now) {
    loginFailureRateMap.set(ip, { count: 1, resetAt: now + windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > maxRequests;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return cfIp.trim();
  }
  return req.ip || req.socket?.remoteAddress || '';
}

function resolveServerAppOrigin(req: Request): string | undefined {
  const configured =
    sanitizeBaseUrl(process.env.APP_URL) || sanitizeBaseUrl(process.env.VITE_APP_URL);
  if (configured) return configured;

  const protoHeader = (req.headers['x-forwarded-proto'] as string | undefined) || req.protocol || 'https';
  const proto = protoHeader.split(',')[0].trim();
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.get('host');
  if (host && !/localhost|127\.0\.0\.1/i.test(host)) {
    return sanitizeBaseUrl(`${proto}://${host}`) || undefined;
  }
  return undefined;
}

const SENSITIVE_AUDIT_KEYS = /password|secret|token|api_?key|authorization|signature/i;

function sanitizeAuditDetails(details: unknown): Record<string, unknown> {
  if (!details || typeof details !== 'object' || Array.isArray(details)) return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(details as Record<string, unknown>)) {
    if (SENSITIVE_AUDIT_KEYS.test(k)) continue;
    clean[k] = v;
  }
  return clean;
}

function getSupabaseServerConfig() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return { url, anonKey, serviceRoleKey };
}

async function requireAuthenticatedUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const { url, anonKey } = getSupabaseServerConfig();
  if (!url || !anonKey) {
    return res.status(503).json({
      success: false,
      error: 'Supabase authentication is not configured on the server.',
    });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required. Please sign in.',
    });
  }

  try {
    const supabaseClient = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabaseClient.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired session. Please sign in again.',
      });
    }

    // Fail-closed check against persisted profiles table
    const { data: profile, error: profileError } = await supabaseClient
      .from('profiles')
      .select('role, is_active, full_name')
      .eq('id', data.user.id)
      .maybeSingle();

    const verification = verifyAdminProfileRow(profile, profileError?.message);
    if (!verification.authorized) {
      return res.status(verification.status).json({
        success: false,
        error: verification.error,
      });
    }

    req.authUserId = data.user.id;
    req.authUserEmail = data.user.email || '';
    req.authUserName = (profile?.full_name as string | undefined) || data.user.email || 'Administrator';
    req.authUserRole = verification.role;
    next();
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Unable to verify administrator session.',
    });
  }
}

function requireSuperAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (req.authUserRole !== 'super_admin') {
    return res.status(403).json({
      success: false,
      error: 'Super Administrator privileges are required for this action.',
    });
  }
  next();
}

async function safeParseJson(response: globalThis.Response): Promise<any> {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const PORT = Number(process.env.PORT) || 3000;

  app.use(
    express.json({
      limit: '2mb',
      verify: (req: AuthenticatedRequest, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    })
  );

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({
        success: false,
        error: 'Malformed JSON request body.',
      });
    }
    return next(err);
  });

  // Public health check (exposes no secrets or member data)
  app.get('/api/health', (_req, res) => {
    const { url, anonKey, serviceRoleKey } = getSupabaseServerConfig();
    res.json({
      status: 'ok',
      service: 'VineLink — RCCG True Vine Assembly',
      supabaseConfigured: Boolean(url && anonKey),
      termiiConfigured: Boolean((process.env.TERMII_API_KEY || '').trim()),
      adminProvisioningEnabled: Boolean(url && serviceRoleKey),
      webhookDbUpdatesEnabled: Boolean(url && serviceRoleKey && (process.env.TERMII_SECRET_KEY || '').trim()),
      timestamp: new Date().toISOString(),
    });
  });

  // Rate-limited safe audit logging for failed sign-in attempts (never persists credentials)
  app.post('/api/auth/login-failure', async (req, res) => {
    const ipAddress = getClientIp(req);
    if (isRateLimited(ipAddress)) {
      return res.status(429).json({ logged: false, error: 'Too many requests.' });
    }

    const { url, serviceRoleKey } = getSupabaseServerConfig();
    if (!url || !serviceRoleKey) {
      return res.status(202).json({ logged: false });
    }

    const attemptedEmail = String(req.body?.email || '').trim().toLowerCase().slice(0, 180);
    const reason = String(req.body?.reason || 'Authentication failed').trim().slice(0, 240);
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);

    try {
      const supabaseAdmin = createClient(url, serviceRoleKey, {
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
      return res.status(200).json({ logged: true });
    } catch {
      return res.status(202).json({ logged: false });
    }
  });

  // Server-enriched immutable audit log endpoint for authenticated admins (records verified IP/UA)
  app.post('/api/audit/log', requireAuthenticatedUser, async (req: AuthenticatedRequest, res) => {
    const { url, anonKey, serviceRoleKey } = getSupabaseServerConfig();
    if (!url || !anonKey) {
      return res.status(503).json({ success: false, error: 'Supabase unavailable.' });
    }

    const action = String(req.body?.action || '').trim().slice(0, 80);
    const entityType = String(req.body?.entityType || '').trim().slice(0, 80);
    const entityId = String(req.body?.entityId || '').trim().slice(0, 120);
    const description = String(req.body?.description || '').trim().slice(0, 400);
    const details = sanitizeAuditDetails(req.body?.details);
    const ipAddress = getClientIp(req);
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);

    if (!action || !entityType) {
      return res.status(400).json({ success: false, error: 'Action and resource type are required.' });
    }

    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const client = serviceRoleKey
        ? createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
        : createClient(url, anonKey, {
            global: { headers: { Authorization: `Bearer ${token}` } },
            auth: { persistSession: false, autoRefreshToken: false },
          });

      const entry = {
        actor_id: req.authUserId,
        actor_email: req.authUserEmail || '',
        actor_name: req.authUserName || 'Administrator',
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
        // Fallback if enriched columns aren't migrated yet
        await client.from('audit_logs').insert({
          actor_id: req.authUserId,
          actor_email: req.authUserEmail || '',
          actor_name: req.authUserName || 'Administrator',
          action,
          entity_type: entityType,
          entity_id: entityId,
          details,
        });
      }

      return res.status(201).json({ success: true });
    } catch {
      return res.status(200).json({ success: false });
    }
  });

  // Super Admin: Provision / Invite a new Church Administrator via Supabase Admin API
  app.post('/api/admin/invite', requireAuthenticatedUser, requireSuperAdmin, async (req: AuthenticatedRequest, res) => {
    const { url, serviceRoleKey } = getSupabaseServerConfig();
    if (!url || !serviceRoleKey) {
      return res.status(501).json({
        success: false,
        error: 'Server-side administrator invitation requires SUPABASE_SERVICE_ROLE_KEY in environment secrets. You can still create users directly in your Supabase Dashboard → Authentication → Users.',
      });
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const fullName = String(req.body?.fullName || '').trim();
    const role = req.body?.role === 'super_admin' ? 'super_admin' : 'communications_admin';
    const churchUnit = String(req.body?.churchUnit || '').trim();

    if (!email || !fullName) {
      return res.status(400).json({
        success: false,
        error: 'Full name and email address are required.',
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        error: 'Please provide a valid email address.',
      });
    }

    try {
      const supabaseAdmin = createClient(url, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const appOrigin = resolveServerAppOrigin(req);
      const redirectTo = appOrigin ? `${appOrigin}/reset-password` : undefined;
      const { data, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
        data: {
          full_name: fullName,
          company_name: 'RCCG True Vine Assembly',
          church_unit: churchUnit,
        },
        redirectTo,
      });

      if (error) {
        return res.status(400).json({ success: false, error: error.message });
      }

      if (!data?.user?.id) {
        return res.status(500).json({
          success: false,
          error: 'Invitation user record was not created.',
        });
      }

      const { error: upsertError } = await supabaseAdmin
        .from('profiles')
        .upsert({
          id: data.user.id,
          full_name: fullName,
          email,
          company_name: 'RCCG True Vine Assembly',
          church_unit: churchUnit,
          role,
          is_active: true,
        });

      if (upsertError) {
        return res.status(500).json({
          success: false,
          error: `User invited, but failed to provision administrator profile: ${upsertError.message}`,
        });
      }

      await supabaseAdmin.from('audit_logs').insert({
        actor_id: req.authUserId,
        actor_email: req.authUserEmail || '',
        actor_name: req.authUserName || 'Super Administrator',
        action: 'administrator_invited',
        entity_type: 'profile',
        entity_id: data.user.id,
        description: `Invited ${fullName} (${email}) as ${role}`,
        ip_address: getClientIp(req),
        user_agent: String(req.headers['user-agent'] || '').slice(0, 300),
        details: { invited_email: email, role, church_unit: churchUnit },
      });

      return res.json({
        success: true,
        message: `Invitation sent to ${email}.`,
        userId: data.user.id,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Failed to invite administrator.',
      });
    }
  });

  // Authorized Administrators: Check Termii balance & provider configuration status securely server-side
  app.get('/api/termii/balance', requireAuthenticatedUser, async (req: AuthenticatedRequest, res) => {
    if (req.authUserRole !== 'super_admin' && req.authUserRole !== 'communications_admin') {
      return res.status(403).json({
        success: false,
        error: 'Administrator privileges are required to view SMS balance.',
      });
    }
    const apiKey = (process.env.TERMII_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(200).json({
        configured: false,
        balance: null,
        error: 'Termii API key not configured in environment variables.',
      });
    }

    const baseUrl = getTermiiBaseUrl(process.env.TERMII_BASE_URL);

    try {
      const response = await fetch(
        `${baseUrl}/api/get-balance?api_key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(15000) }
      );
      const data = await safeParseJson(response);

      if (response.ok && data.balance !== undefined && data.balance !== null) {
        return res.json({
          configured: true,
          balance: Number(data.balance),
          currency: data.currency || 'NGN',
        });
      }

      return res.status(response.ok ? 400 : response.status).json({
        configured: true,
        balance: null,
        error: extractTermiiErrorMessage(data, 'Unable to retrieve balance from Termii.'),
      });
    } catch (error: any) {
      const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
      return res.status(isTimeout ? 504 : 500).json({
        configured: true,
        balance: null,
        error: isTimeout
          ? 'Termii balance request timed out.'
          : error?.message || 'Failed to connect to Termii API.',
      });
    }
  });

  // Authorized Administrators: Fetch Termii SMS/Wallet History from /api/sms/inbox
  app.get('/api/termii/history', requireAuthenticatedUser, async (req: AuthenticatedRequest, res) => {
    if (req.authUserRole !== 'super_admin' && req.authUserRole !== 'communications_admin') {
      return res.status(403).json({
        success: false,
        error: 'Administrator privileges are required to view Termii transaction history.',
      });
    }

    const apiKey = (process.env.TERMII_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(200).json({
        configured: false,
        transactions: [],
        summary: { totalTransactions: 0, totalSpent: 0, deliveredCount: 0, pendingCount: 0, failedCount: 0 },
        error: 'Termii API key not configured in environment variables.',
      });
    }

    const baseUrl = getTermiiBaseUrl(process.env.TERMII_BASE_URL);
    const messageId = typeof req.query?.message_id === 'string' ? req.query.message_id.trim() : '';
    const historyUrl = messageId
      ? `${baseUrl}/api/sms/inbox?api_key=${encodeURIComponent(apiKey)}&message_id=${encodeURIComponent(messageId)}`
      : `${baseUrl}/api/sms/inbox?api_key=${encodeURIComponent(apiKey)}`;

    try {
      const response = await fetch(historyUrl, { signal: AbortSignal.timeout(15000) });
      const data = await safeParseJson(response);

      if (!response.ok) {
        return res.status(response.status).json({
          configured: true,
          transactions: [],
          summary: { totalTransactions: 0, totalSpent: 0, deliveredCount: 0, pendingCount: 0, failedCount: 0 },
          error: extractTermiiErrorMessage(data, 'Unable to retrieve transaction history from Termii.'),
        });
      }

      const transactions = normalizeTermiiHistoryList(data);
      const summary = summarizeTermiiHistory(transactions);
      return res.json({
        configured: true,
        transactions,
        summary,
      });
    } catch (error: any) {
      const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
      return res.status(isTimeout ? 504 : 500).json({
        configured: true,
        transactions: [],
        summary: { totalTransactions: 0, totalSpent: 0, deliveredCount: 0, pendingCount: 0, failedCount: 0 },
        error: isTimeout
          ? 'Termii transaction history request timed out.'
          : error?.message || 'Failed to retrieve transaction history from Termii.',
      });
    }
  });

  // Fetch registered/approved Termii Sender IDs (sanitized: senderId & status only for non-super-admins)
  app.get('/api/termii/sender-ids', requireAuthenticatedUser, async (req: AuthenticatedRequest, res) => {
    const apiKey = (process.env.TERMII_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(200).json({
        configured: false,
        senderIds: [],
        error: 'Termii Sender ID validation is unavailable until the gateway key is configured.',
      });
    }

    const baseUrl = getTermiiBaseUrl(process.env.TERMII_BASE_URL);

    try {
      const response = await fetch(
        `${baseUrl}/api/sender-id?api_key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(15000) }
      );
      const data = await safeParseJson(response);

      if (!response.ok) {
        return res.status(response.status).json({
          configured: true,
          senderIds: [],
          error: extractTermiiErrorMessage(data, 'Unable to retrieve Sender IDs from Termii.'),
        });
      }

      const normalized = normalizeSenderIdList(data).map(item =>
        req.authUserRole === 'super_admin'
          ? item
          : { senderId: item.senderId, status: item.status }
      );

      return res.json({
        configured: true,
        senderIds: normalized,
      });
    } catch (error: any) {
      const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
      return res.status(isTimeout ? 504 : 500).json({
        configured: true,
        senderIds: [],
        error: isTimeout
          ? 'Termii Sender ID request timed out.'
          : error?.message || 'Failed to retrieve Sender IDs.',
      });
    }
  });

  // Request a new Termii Sender ID (Super Admin only)
  app.post('/api/termii/sender-ids/request', requireAuthenticatedUser, requireSuperAdmin, async (req: AuthenticatedRequest, res) => {
    const apiKey = (process.env.TERMII_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(400).json({
        success: false,
        error: 'Termii API key is not configured on the server.',
      });
    }

    const senderId = String(req.body?.senderId || '').trim();
    const usecase = String(req.body?.usecase || '').trim();
    const company = String(req.body?.company || 'RCCG True Vine Assembly').trim();

    if (!isValidSenderId(senderId)) {
      return res.status(400).json({
        success: false,
        error: 'Sender ID must be 3-11 alphanumeric characters.',
      });
    }
    if (!usecase || !company) {
      return res.status(400).json({
        success: false,
        error: 'Organisation name and sample message/use case are required by Termii.',
      });
    }

    const baseUrl = getTermiiBaseUrl(process.env.TERMII_BASE_URL);

    try {
      const response = await fetch(`${baseUrl}/api/sender-id/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: apiKey,
          sender_id: senderId,
          usecase,
          company,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await safeParseJson(response);

      if (!response.ok || data?.code === 'error' || data?.status === 'error') {
        return res.status(response.ok ? 400 : response.status).json({
          success: false,
          error: extractTermiiErrorMessage(data, 'Termii rejected the Sender ID request.'),
        });
      }

      return res.json({
        success: true,
        message: data?.message || 'Sender ID request submitted to Termii for review.',
      });
    } catch (error: any) {
      return res.status(500).json({
        success: false,
        error: error?.message || 'Failed to submit Sender ID request.',
      });
    }
  });

  // Production single & bulk SMS dispatch via Termii API
  app.post('/api/termii/send', requireAuthenticatedUser, async (req, res) => {
    const apiKey = (process.env.TERMII_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(400).json({
        success: false,
        error: 'SMS gateway is not configured on the server. Contact your Super Administrator.',
      });
    }

    const rawTo = req.body?.to;
    const sms = typeof req.body?.sms === 'string' ? req.body.sms : '';
    const senderId = String(req.body?.from || '').trim();
    const channel: TermiiChannel = req.body?.channel === 'dnd' ? 'dnd' : 'generic';
    const type = req.body?.type === 'unicode' || !isGsm7Message(sms) ? 'unicode' : 'plain';
    const defaultCountryCode = String(req.body?.defaultCountryCode || '+234').trim();

    if (!sms.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Message body is required.',
      });
    }

    if (!isValidSenderId(senderId)) {
      return res.status(400).json({
        success: false,
        error: 'Sender ID must be 3-11 alphanumeric characters approved in Termii.',
      });
    }

    const rawList = Array.isArray(rawTo)
      ? rawTo.map(v => String(v))
      : typeof rawTo === 'string'
        ? rawTo.split(/[\n,;]+/)
        : [];

    const prepared = prepareRecipients(rawList, defaultCountryCode);
    if (prepared.valid.length === 0) {
      return res.status(400).json({
        success: false,
        error:
          prepared.invalid.length > 0
            ? `No valid recipient phone numbers found. Invalid entries: ${prepared.invalid.slice(0, 5).join(', ')}`
            : 'At least one valid recipient phone number is required.',
        invalidNumbers: prepared.invalid,
      });
    }

    const baseUrl = getTermiiBaseUrl(process.env.TERMII_BASE_URL);

    try {
      // Single recipient -> /api/sms/send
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
          signal: AbortSignal.timeout(20000),
        });
        const data = await safeParseJson(response);

        if (!isTermiiSuccessPayload(response.ok, data)) {
          const errMsg = extractTermiiErrorMessage(data, 'Termii rejected the SMS request.');
          const rejected = /reject|sender|invalid/i.test(errMsg);
          return res.status(response.ok ? 400 : response.status).json({
            success: false,
            rejected,
            error: errMsg,
            invalidNumbers: prepared.invalid,
            duplicatesRemoved: prepared.duplicatesRemoved,
          });
        }

        const messageId = data.message_id || data.message_id_str || undefined;
        return res.json({
          success: true,
          submittedCount: 1,
          validRecipients: prepared.valid,
          invalidNumbers: prepared.invalid,
          duplicatesRemoved: prepared.duplicatesRemoved,
          channel,
          senderId,
          messageId,
          messageIds: messageId ? [String(messageId)] : [],
          response: { code: data.code || 'ok', message_id: messageId, message: data.message || 'Submitted' },
        });
      }

      // Multiple recipients -> /api/sms/send/bulk in controlled batches of 100
      const batches = chunkArray(prepared.valid, 100);
      const messageIds: string[] = [];
      const batchResults: Array<{
        batchIndex: number;
        count: number;
        recipients: string[];
        messageId?: string;
        status: 'sent' | 'failed';
        error?: string;
      }> = [];
      let submittedCount = 0;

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
          signal: AbortSignal.timeout(25000),
        });
        const data = await safeParseJson(response);

        if (!isTermiiSuccessPayload(response.ok, data)) {
          const errMsg = extractTermiiErrorMessage(data, 'Bulk batch rejected by Termii.');
          const rejected = /reject|sender|invalid/i.test(errMsg);
          batchResults.push({
            batchIndex: i + 1,
            count: batch.length,
            recipients: batch,
            status: 'failed',
            error: errMsg,
          });

          if (submittedCount === 0) {
            return res.status(response.ok ? 400 : response.status).json({
              success: false,
              rejected,
              error: errMsg,
              batchResults,
              invalidNumbers: prepared.invalid,
              duplicatesRemoved: prepared.duplicatesRemoved,
            });
          }

          return res.status(207).json({
            success: false,
            partialSuccess: true,
            submittedCount,
            failedCount: prepared.valid.length - submittedCount,
            validRecipients: prepared.valid,
            messageId: messageIds[0],
            messageIds,
            batchResults,
            invalidNumbers: prepared.invalid,
            duplicatesRemoved: prepared.duplicatesRemoved,
            error: `Dispatched ${submittedCount} of ${prepared.valid.length} recipients. Batch ${i + 1} failed: ${errMsg}`,
          });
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

      return res.json({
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
    } catch (error: any) {
      const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
      return res.status(isTimeout ? 504 : 500).json({
        success: false,
        error: isTimeout
          ? 'Termii gateway timed out before confirming dispatch. Check your Termii logs before retrying to avoid duplicate SMS.'
          : error?.message || 'Failed to dispatch SMS via Termii gateway.',
      });
    }
  });

  // Idempotent Termii Delivery Report (DLR) Webhook endpoint with deduplication & timestamps
  app.post('/api/webhooks/termii', async (req: AuthenticatedRequest, res) => {
    const secretKey = (process.env.TERMII_SECRET_KEY || '').trim();
    if (!secretKey) {
      return res.status(503).json({
        received: false,
        error: 'Webhook verification secret (TERMII_SECRET_KEY) is not configured.',
      });
    }

    const signature = req.headers['x-termii-signature'] as string | undefined;
    if (!verifyTermiiWebhookSignature(req.rawBody || '', signature, secretKey)) {
      return res.status(401).json({ received: false, error: 'Invalid webhook signature.' });
    }

    const messageId = typeof req.body?.message_id === 'string' ? req.body.message_id.trim() : '';
    const receiverRaw = typeof req.body?.receiver === 'string' ? req.body.receiver.trim() : '';
    const normalizedReceiver = receiverRaw ? normalizePhoneNumber(receiverRaw) || receiverRaw : '';
    const statusText = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
    const outcome = classifyTermiiDlrStatus(statusText);
    const failureReason = extractDlrFailureReason(req.body, outcome);
    const payloadHash = computeWebhookPayloadHash(req.rawBody || JSON.stringify(req.body || {}));
    const nowIso = new Date().toISOString();

    const { url, serviceRoleKey } = getSupabaseServerConfig();
    if (url && serviceRoleKey && messageId) {
      try {
        const supabaseAdmin = createClient(url, serviceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });

        let targetCampaignId: string | null = null;
        let targetRecipientId: string | null = null;

        if (normalizedReceiver) {
          const { data: recipientRow } = await supabaseAdmin
            .from('campaign_recipients')
            .select('id, campaign_id, delivery_status')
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

        // Deduplicate incoming DLR webhook event using delivery_reports unique constraint
        const { error: dlrInsertErr } = await supabaseAdmin
          .from('delivery_reports')
          .insert({
            campaign_id: targetCampaignId,
            recipient_id: targetRecipientId,
            provider_message_id: messageId,
            receiver: normalizedReceiver,
            raw_status: statusText || 'UNKNOWN',
            normalized_status: outcome,
            failure_reason: failureReason,
            payload_hash: payloadHash,
            raw_payload: req.body || {},
            received_at: nowIso,
          });

        if (dlrInsertErr && dlrInsertErr.code === '23505') {
          return res.status(200).json({
            received: true,
            deduplicated: true,
            messageId,
            outcome,
          });
        }

        if (targetRecipientId && (outcome === 'delivered' || outcome === 'failed' || outcome === 'rejected' || outcome === 'unknown')) {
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
            if (rollup.status === 'failed' || rollup.status === 'rejected') campaignUpdate.failed_at = nowIso;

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

    return res.status(200).json({ received: true, messageId: messageId || null, outcome });
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({
      success: false,
      error: 'API endpoint not found.',
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VineLink — RCCG True Vine Assembly server running at http://localhost:${PORT}`);
  });
}

startServer();
