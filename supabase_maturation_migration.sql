-- ============================================================================
-- VineLink — RCCG True Vine Assembly
-- Incremental Maturation Migration (Safe to run on existing Supabase databases)
-- ============================================================================

-- 1. Contacts & Groups accountability + explicit church_unit column
ALTER TABLE public.contact_groups ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.contact_groups ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.contact_groups ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE;
ALTER TABLE public.contact_groups ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL;

ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS church_unit TEXT DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS departments TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS member_category TEXT DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS communication_preference TEXT DEFAULT 'sms_allowed';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL;

UPDATE public.contacts
SET church_unit = COALESCE(NULLIF(group_name, ''), departments[1], '')
WHERE (church_unit IS NULL OR BTRIM(church_unit) = '')
  AND (group_name IS NOT NULL OR cardinality(departments) > 0);

-- 2. Programmes ownership tracking
ALTER TABLE public.programmes ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.programmes ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- 3. Campaigns & Campaign Recipients delivery accountability
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS queued_count INTEGER DEFAULT 0;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS rejected_count INTEGER DEFAULT 0;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS failure_reason TEXT DEFAULT '';
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS status_updated_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS failed_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE public.campaigns DROP CONSTRAINT IF EXISTS campaigns_status_check;
ALTER TABLE public.campaigns
  ADD CONSTRAINT campaigns_status_check
  CHECK (status IN ('draft', 'queued', 'processing', 'sending', 'submitted', 'accepted', 'partially_delivered', 'completed', 'delivered', 'failed', 'rejected', 'unknown'));

ALTER TABLE public.campaign_recipients ADD COLUMN IF NOT EXISTS failure_reason TEXT DEFAULT '';
ALTER TABLE public.campaign_recipients ADD COLUMN IF NOT EXISTS dlr_received_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.campaign_recipients ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.campaign_recipients ADD COLUMN IF NOT EXISTS failed_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.campaign_recipients ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE public.campaign_recipients DROP CONSTRAINT IF EXISTS campaign_recipients_delivery_status_check;
ALTER TABLE public.campaign_recipients
  ADD CONSTRAINT campaign_recipients_delivery_status_check
  CHECK (delivery_status IN ('created', 'queued', 'submitted', 'accepted', 'pending', 'delivered', 'failed', 'rejected', 'unknown'));

-- 4. Deduplicated Webhook Delivery Reports Log
CREATE TABLE IF NOT EXISTS public.delivery_reports (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    campaign_id UUID REFERENCES public.campaigns(id) ON DELETE SET NULL,
    recipient_id UUID REFERENCES public.campaign_recipients(id) ON DELETE SET NULL,
    provider_message_id TEXT NOT NULL,
    receiver TEXT DEFAULT '',
    raw_status TEXT NOT NULL,
    normalized_status TEXT NOT NULL CHECK (normalized_status IN ('delivered', 'failed', 'rejected', 'pending', 'unknown')),
    failure_reason TEXT DEFAULT '',
    payload_hash TEXT NOT NULL,
    raw_payload JSONB DEFAULT '{}'::jsonb,
    received_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    UNIQUE (provider_message_id, receiver, raw_status, payload_hash)
);

-- 5. Church Settings & Default Sender ID ('rccgtva')
ALTER TABLE public.church_settings ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.church_settings ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL;
ALTER TABLE public.church_settings ALTER COLUMN default_sender_id SET DEFAULT 'rccgtva';

INSERT INTO public.church_settings (id, church_name, organisation_details, default_sender_id)
VALUES ('default', 'RCCG True Vine Assembly', 'Redeemed Christian Church of God — True Vine Assembly', 'rccgtva')
ON CONFLICT (id) DO NOTHING;

UPDATE public.church_settings
SET default_sender_id = 'rccgtva'
WHERE id = 'default' AND (default_sender_id IS NULL OR BTRIM(default_sender_id) = '');

-- 6. Super Admin SMS Provider Config & Reporting Preferences
CREATE TABLE IF NOT EXISTS public.sms_provider_config (
    id TEXT PRIMARY KEY DEFAULT 'default',
    provider_name TEXT NOT NULL DEFAULT 'Termii',
    default_sender_id TEXT NOT NULL DEFAULT 'rccgtva',
    default_channel TEXT NOT NULL DEFAULT 'generic' CHECK (default_channel IN ('generic', 'dnd')),
    dlr_webhook_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

INSERT INTO public.sms_provider_config (id, provider_name, default_sender_id, default_channel, dlr_webhook_enabled)
VALUES ('default', 'Termii', 'rccgtva', 'generic', TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.reporting_preferences (
    id TEXT PRIMARY KEY DEFAULT 'default',
    default_period_days INTEGER NOT NULL DEFAULT 30 CHECK (default_period_days BETWEEN 1 AND 3650),
    include_church_header BOOLEAN NOT NULL DEFAULT TRUE,
    default_export_format TEXT NOT NULL DEFAULT 'pdf' CHECK (default_export_format IN ('pdf', 'csv')),
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

INSERT INTO public.reporting_preferences (id, default_period_days, include_church_header, default_export_format)
VALUES ('default', 30, TRUE, 'pdf')
ON CONFLICT (id) DO NOTHING;

-- 7. Audit Logs Enriched Columns & Indexes
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS ip_address TEXT DEFAULT '';
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS user_agent TEXT DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_contacts_church_unit ON public.contacts(church_unit);
CREATE INDEX IF NOT EXISTS idx_delivery_reports_campaign_id ON public.delivery_reports(campaign_id);
CREATE INDEX IF NOT EXISTS idx_delivery_reports_provider_msg_id ON public.delivery_reports(provider_message_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_action ON public.audit_logs(actor_id, action, entity_type);

-- 8. RLS on New Tables
ALTER TABLE public.delivery_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sms_provider_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reporting_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active admins can view delivery reports" ON public.delivery_reports;
CREATE POLICY "Active admins can view delivery reports" ON public.delivery_reports
    FOR SELECT USING (public.is_active_admin());
REVOKE INSERT, UPDATE, DELETE ON public.delivery_reports FROM anon, authenticated;

DROP POLICY IF EXISTS "Super admins can manage sms provider config" ON public.sms_provider_config;
CREATE POLICY "Super admins can manage sms provider config" ON public.sms_provider_config
    FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Active admins can read reporting preferences" ON public.reporting_preferences;
CREATE POLICY "Active admins can read reporting preferences" ON public.reporting_preferences
    FOR SELECT USING (public.is_active_admin());

DROP POLICY IF EXISTS "Super admins can manage reporting preferences" ON public.reporting_preferences;
CREATE POLICY "Super admins can manage reporting preferences" ON public.reporting_preferences
    FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- 9. Scheduled Messages & Recipients
CREATE TABLE IF NOT EXISTS public.scheduled_messages (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    message_body TEXT NOT NULL,
    sender_id TEXT NOT NULL DEFAULT 'rccgtva',
    channel TEXT DEFAULT 'generic' CHECK (channel IN ('generic', 'dnd')),
    scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
    timezone TEXT DEFAULT 'Africa/Lagos',
    status TEXT DEFAULT 'scheduled' CHECK (status IN ('draft', 'scheduled', 'processing', 'sent', 'partially_sent', 'failed', 'cancelled')),
    recipient_count INTEGER NOT NULL DEFAULT 0,
    processed_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    last_error TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.scheduled_message_recipients (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    scheduled_message_id UUID REFERENCES public.scheduled_messages(id) ON DELETE CASCADE NOT NULL,
    contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
    recipient_name TEXT DEFAULT '',
    phone TEXT NOT NULL,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'submitted', 'delivered', 'failed', 'rejected', 'unknown')),
    provider_message_id TEXT,
    error_message TEXT DEFAULT '',
    sent_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scheduled_messages_scheduled_at ON public.scheduled_messages(scheduled_at, status);
CREATE INDEX IF NOT EXISTS idx_scheduled_messages_user_id ON public.scheduled_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_message_recipients_msg_id ON public.scheduled_message_recipients(scheduled_message_id);

ALTER TABLE public.scheduled_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduled_message_recipients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active admins can manage scheduled messages" ON public.scheduled_messages;
CREATE POLICY "Active admins can manage scheduled messages" ON public.scheduled_messages
    FOR ALL USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Active admins can manage scheduled message recipients" ON public.scheduled_message_recipients;
CREATE POLICY "Active admins can manage scheduled message recipients" ON public.scheduled_message_recipients
    FOR ALL USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());

