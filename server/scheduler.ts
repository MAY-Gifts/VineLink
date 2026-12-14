import { createClient } from '@supabase/supabase-js';
import { ApiEnv } from './apiHandler';
import { getResolvedTermiiEnv } from './apiHandler';
import { isTermiiSuccessPayload, extractTermiiErrorMessage, TermiiChannel } from './termiiCore';
import { isGsm7Message, prepareRecipients } from '../src/utils/sms';

export function validateScheduledTime(scheduledAtIso: string, timezone: string = 'Africa/Lagos'): { valid: boolean; error?: string } {
  const targetDate = new Date(scheduledAtIso);
  if (isNaN(targetDate.getTime())) {
    return { valid: false, error: 'Invalid scheduled date and time format.' };
  }
  const now = new Date();
  if (targetDate.getTime() <= now.getTime()) {
    return { valid: false, error: 'Scheduled time must be in the future. Past dates are not allowed.' };
  }
  return { valid: true };
}

export async function runScheduledMessagesProcessor(env: ApiEnv): Promise<{ processedCount: number; successes: number; failures: number }> {
  const { url, serviceRoleKey, anonKey } = getResolvedSupabaseEnv(env);
  const supabaseKey = serviceRoleKey || anonKey;
  if (!url || !supabaseKey) {
    console.error('ScheduledMessagesProcessor: Supabase URL or key not configured.');
    return { processedCount: 0, successes: 0, failures: 0 };
  }

  const supabase = createClient(url, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const nowIso = new Date().toISOString();

  // 1. Find due scheduled messages
  const { data: dueMessages, error: fetchError } = await supabase
    .from('scheduled_messages')
    .select('*')
    .eq('status', 'scheduled')
    .lte('scheduled_at', nowIso)
    .order('scheduled_at', { ascending: true })
    .limit(20);

  if (fetchError || !dueMessages || dueMessages.length === 0) {
    return { processedCount: 0, successes: 0, failures: 0 };
  }

  const { apiKey, baseUrl } = getResolvedTermiiEnv(env);
  let processedCount = 0;
  let successes = 0;
  let failures = 0;

  for (const msg of dueMessages) {
    processedCount++;

    // 2. Atomically claim message by updating status to 'processing'
    const { data: claimed, error: claimError } = await supabase
      .from('scheduled_messages')
      .update({ status: 'processing', processed_at: nowIso, updated_at: nowIso })
      .eq('id', msg.id)
      .eq('status', 'scheduled')
      .select()
      .single();

    if (claimError || !claimed) {
      // Already claimed by another worker instance
      continue;
    }

    try {
      await supabase.from('audit_logs').insert({
        actor_id: msg.created_by || null,
        actor_name: 'Scheduled Task Worker',
        action: 'message_processing_started',
        entity_type: 'scheduled_message',
        entity_id: msg.id,
        description: `Automated background execution started for scheduled message: ${msg.title}`,
        details: { scheduled_message_id: msg.id, title: msg.title },
      });
    } catch {}

    // 3. Load recipients
    const { data: recipients, error: recError } = await supabase
      .from('scheduled_message_recipients')
      .select('*')
      .eq('scheduled_message_id', msg.id)
      .in('status', ['pending', 'failed']);

    if (recError || !recipients || recipients.length === 0) {
      await supabase
        .from('scheduled_messages')
        .update({ status: 'failed', last_error: 'No valid pending recipients found.', completed_at: new Date().toISOString() })
        .eq('id', msg.id);
      failures++;
      continue;
    }

    // 4. Revalidate contact eligibility against contacts table if contact_id exists
    const validRecipients: Array<{ id: string; contactId?: string; phone: string; recipientName: string }> = [];
    for (const r of recipients) {
      if (r.contact_id) {
        const { data: contact } = await supabase
          .from('contacts')
          .select('is_archived, communication_preference')
          .eq('id', r.contact_id)
          .single();
        if (contact && (contact.is_archived || contact.communication_preference === 'opted_out' || contact.communication_preference === 'unsubscribed')) {
          await supabase
            .from('scheduled_message_recipients')
            .update({ status: 'rejected', error_message: 'Contact opted out or archived.', updated_at: new Date().toISOString() })
            .eq('id', r.id);
          continue;
        }
      }
      validRecipients.push({
        id: r.id,
        contactId: r.contact_id,
        phone: r.phone,
        recipientName: r.recipient_name || '',
      });
    }

    if (validRecipients.length === 0) {
      await supabase
        .from('scheduled_messages')
        .update({ status: 'failed', last_error: 'All recipients are ineligible or opted out.', completed_at: new Date().toISOString() })
        .eq('id', msg.id);
      failures++;
      continue;
    }

    if (!apiKey) {
      const errText = 'SMS gateway API key not configured on server.';
      await supabase
        .from('scheduled_messages')
        .update({ status: 'failed', last_error: errText, completed_at: new Date().toISOString() })
        .eq('id', msg.id);
      for (const vr of validRecipients) {
        await supabase
          .from('scheduled_message_recipients')
          .update({ status: 'failed', error_message: errText, updated_at: new Date().toISOString() })
          .eq('id', vr.id);
      }
      failures++;
      continue;
    }

    const channel: TermiiChannel = msg.channel === 'dnd' ? 'dnd' : 'generic';
    const type = isGsm7Message(msg.message_body) ? 'plain' : 'unicode';
    const phoneNumbers = validRecipients.map(vr => vr.phone);

    let submitSuccess = false;
    let submitErrorMsg = '';
    let primaryMessageId = '';

    try {
      if (phoneNumbers.length === 1) {
        const resp = await fetch(`${baseUrl}/api/sms/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            api_key: apiKey,
            to: phoneNumbers[0],
            from: msg.sender_id,
            sms: msg.message_body,
            type,
            channel,
          }),
        });
        const respData = (await resp.json().catch(() => ({}))) as any;
        if (isTermiiSuccessPayload(resp.ok, respData)) {
          submitSuccess = true;
          primaryMessageId = respData.message_id || respData.message_id_str || '';
        } else {
          submitErrorMsg = extractTermiiErrorMessage(respData, 'Termii rejected single SMS dispatch.');
        }
      } else {
        // Bulk send
        const resp = await fetch(`${baseUrl}/api/sms/send/bulk`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            api_key: apiKey,
            to: phoneNumbers,
            from: msg.sender_id,
            sms: msg.message_body,
            type,
            channel,
          }),
        });
        const respData = (await resp.json().catch(() => ({}))) as any;
        if (isTermiiSuccessPayload(resp.ok, respData)) {
          submitSuccess = true;
          primaryMessageId = respData.message_id || respData.message_id_str || '';
        } else {
          submitErrorMsg = extractTermiiErrorMessage(respData, 'Termii rejected bulk SMS dispatch.');
        }
      }
    } catch (err: any) {
      submitErrorMsg = err?.message || 'Network error connecting to Termii API.';
    }

    const completionTime = new Date().toISOString();

    if (submitSuccess) {
      successes++;
      // Update all valid recipients to 'submitted'
      for (const vr of validRecipients) {
        await supabase
          .from('scheduled_message_recipients')
          .update({
            status: 'submitted',
            provider_message_id: primaryMessageId || null,
            sent_at: completionTime,
            updated_at: completionTime,
          })
          .eq('id', vr.id);
      }

      await supabase
        .from('scheduled_messages')
        .update({
          status: 'sent',
          completed_at: completionTime,
          updated_at: completionTime,
        })
        .eq('id', msg.id);

      // Create equivalent campaign record for historical tracking
      const { data: camp } = await supabase
        .from('campaigns')
        .insert({
          user_id: msg.user_id,
          created_by: msg.created_by,
          name: `[Scheduled] ${msg.title}`,
          sender_id: msg.sender_id,
          channel: msg.channel,
          message: msg.message_body,
          recipient_count: validRecipients.length,
          cost: validRecipients.length * 4,
          status: 'submitted',
          submitted_count: validRecipients.length,
          provider_message_id: primaryMessageId || null,
        })
        .select()
        .single();

      if (camp) {
        for (const vr of validRecipients) {
          await supabase.from('campaign_recipients').insert({
            campaign_id: camp.id,
            user_id: msg.user_id,
            contact_id: vr.contactId || null,
            recipient_name: vr.recipientName,
            phone: vr.phone,
            provider_message_id: primaryMessageId || null,
            delivery_status: 'submitted',
          });
        }
      }

      try {
        await supabase.from('audit_logs').insert({
          actor_id: msg.created_by || null,
          actor_name: 'Scheduled Task Worker',
          action: 'message_sent',
          entity_type: 'scheduled_message',
          entity_id: msg.id,
          description: `Successfully dispatched scheduled message: ${msg.title} to ${validRecipients.length} recipients.`,
          details: { scheduled_message_id: msg.id, recipient_count: validRecipients.length },
        });
      } catch {}

    } else {
      failures++;
      for (const vr of validRecipients) {
        await supabase
          .from('scheduled_message_recipients')
          .update({
            status: 'failed',
            error_message: submitErrorMsg,
            updated_at: completionTime,
          })
          .eq('id', vr.id);
      }

      await supabase
        .from('scheduled_messages')
        .update({
          status: 'failed',
          last_error: submitErrorMsg,
          completed_at: completionTime,
          updated_at: completionTime,
        })
        .eq('id', msg.id);

      try {
        await supabase.from('audit_logs').insert({
          actor_id: msg.created_by || null,
          actor_name: 'Scheduled Task Worker',
          action: 'message_failed',
          entity_type: 'scheduled_message',
          entity_id: msg.id,
          description: `Failed to dispatch scheduled message: ${msg.title}. Error: ${submitErrorMsg}`,
          details: { scheduled_message_id: msg.id, error: submitErrorMsg },
        });
      } catch {}
    }
  }

  return { processedCount, successes, failures };
}

function getResolvedSupabaseEnv(env: ApiEnv) {
  const proc = typeof process !== 'undefined' ? process.env : undefined;
  const url = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || proc?.SUPABASE_URL || proc?.VITE_SUPABASE_URL || '').trim();
  const anonKey = String(env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || proc?.SUPABASE_ANON_KEY || proc?.VITE_SUPABASE_ANON_KEY || '').trim();
  const serviceRoleKey = String(env.SUPABASE_SERVICE_ROLE_KEY || env.VITE_SUPABASE_SERVICE_ROLE_KEY || proc?.SUPABASE_SERVICE_ROLE_KEY || proc?.VITE_SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return { url, anonKey, serviceRoleKey };
}
