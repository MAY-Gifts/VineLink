-- ============================================================================
-- VineLink — RCCG True Vine Assembly
-- Supabase PostgreSQL Production Schema & Safe Incremental Migration
-- Safe to run on existing databases: preserves all existing tables and records.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Profiles Table (Linked to Supabase Auth users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    company_name TEXT DEFAULT 'RCCG True Vine Assembly',
    church_unit TEXT DEFAULT '',
    role TEXT DEFAULT 'communications_admin' CHECK (role IN ('super_admin', 'communications_admin')),
    is_active BOOLEAN DEFAULT FALSE,
    default_sender_id TEXT DEFAULT '',
    default_country_code TEXT DEFAULT '+234',
    sms_balance INTEGER DEFAULT 0,
    termii_connected BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS company_name TEXT DEFAULT 'RCCG True Vine Assembly';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS church_unit TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS default_sender_id TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS default_country_code TEXT DEFAULT '+234';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS sms_balance INTEGER DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS termii_connected BOOLEAN DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'communications_admin';

-- Preserve pre-existing profiles as active when upgrading an older database lacking is_active,
-- while guaranteeing all future rows default to FALSE until approved.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'is_active'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN is_active BOOLEAN DEFAULT TRUE;
  END IF;
END $$;
ALTER TABLE public.profiles ALTER COLUMN is_active SET DEFAULT FALSE;

UPDATE public.profiles
SET role = 'communications_admin'
WHERE role IS NULL OR role NOT IN ('super_admin', 'communications_admin');

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_role_check') THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_role_check CHECK (role IN ('super_admin', 'communications_admin'));
  END IF;
END $$;

-- 2. Contact Groups / Departments / Church Units Table
CREATE TABLE IF NOT EXISTS public.contact_groups (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    description TEXT,
    is_archived BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

ALTER TABLE public.contact_groups ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE;
ALTER TABLE public.contact_groups ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL;
ALTER TABLE public.contact_groups ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.contact_groups ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- 3. Contacts Table (Central Church Directory)
CREATE TABLE IF NOT EXISTS public.contacts (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    church_unit TEXT DEFAULT '',
    group_name TEXT,
    departments TEXT[] DEFAULT ARRAY[]::TEXT[],
    member_category TEXT DEFAULT '',
    communication_preference TEXT DEFAULT 'sms_allowed',
    notes TEXT DEFAULT '',
    is_archived BOOLEAN DEFAULT FALSE,
    status TEXT DEFAULT 'valid' CHECK (status IN ('valid', 'invalid', 'unsubscribed')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS church_unit TEXT DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS group_name TEXT;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS departments TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS member_category TEXT DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS communication_preference TEXT DEFAULT 'sms_allowed';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL;

UPDATE public.contacts
SET departments = ARRAY[group_name]
WHERE group_name IS NOT NULL
  AND group_name <> ''
  AND (departments IS NULL OR cardinality(departments) = 0);

UPDATE public.contacts
SET church_unit = COALESCE(NULLIF(group_name, ''), departments[1], '')
WHERE (church_unit IS NULL OR BTRIM(church_unit) = '')
  AND (group_name IS NOT NULL OR cardinality(departments) > 0);

-- 4. Programmes & Events Table
CREATE TABLE IF NOT EXISTS public.programmes (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Sunday Service',
    event_date DATE NOT NULL,
    start_time TEXT DEFAULT '',
    end_time TEXT DEFAULT '',
    venue TEXT DEFAULT '',
    organising_department TEXT DEFAULT '',
    status TEXT DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled', 'archived')),
    created_by_name TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

ALTER TABLE public.programmes ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.programmes ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- 5. Campaigns Table (Supports accurate queue/submission/DLR/rejection accountability)
CREATE TABLE IF NOT EXISTS public.campaigns (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    programme_id UUID REFERENCES public.programmes(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    channel TEXT DEFAULT 'generic' CHECK (channel IN ('generic', 'dnd')),
    message TEXT NOT NULL,
    recipient_count INTEGER NOT NULL DEFAULT 0,
    cost INTEGER NOT NULL DEFAULT 0,
    status TEXT DEFAULT 'queued',
    queued_count INTEGER DEFAULT 0,
    submitted_count INTEGER DEFAULT 0,
    delivered_count INTEGER DEFAULT 0,
    failed_count INTEGER DEFAULT 0,
    rejected_count INTEGER DEFAULT 0,
    unknown_count INTEGER DEFAULT 0,
    delivery_rate NUMERIC(5,2) DEFAULT NULL,
    failure_reason TEXT DEFAULT '',
    provider_message_id TEXT,
    provider_response JSONB,
    created_by_name TEXT DEFAULT '',
    status_updated_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE,
    failed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS programme_id UUID REFERENCES public.programmes(id) ON DELETE SET NULL;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS channel TEXT DEFAULT 'generic';
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS queued_count INTEGER DEFAULT 0;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS submitted_count INTEGER DEFAULT 0;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS delivered_count INTEGER DEFAULT 0;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS failed_count INTEGER DEFAULT 0;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS rejected_count INTEGER DEFAULT 0;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS unknown_count INTEGER DEFAULT 0;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS delivery_rate NUMERIC(5,2);
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS failure_reason TEXT DEFAULT '';
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS provider_message_id TEXT;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS provider_response JSONB;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS created_by_name TEXT DEFAULT '';
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS status_updated_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS failed_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.campaigns ALTER COLUMN delivery_rate DROP DEFAULT;

ALTER TABLE public.campaigns DROP CONSTRAINT IF EXISTS campaigns_status_check;
ALTER TABLE public.campaigns
  ADD CONSTRAINT campaigns_status_check
  CHECK (status IN ('draft', 'queued', 'processing', 'sending', 'submitted', 'accepted', 'partially_delivered', 'completed', 'delivered', 'failed', 'rejected', 'unknown'));

-- 6. Campaign Recipients Table (Per-recipient tracking & DLR accountability)
CREATE TABLE IF NOT EXISTS public.campaign_recipients (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    campaign_id UUID REFERENCES public.campaigns(id) ON DELETE CASCADE NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
    recipient_name TEXT DEFAULT '',
    phone TEXT NOT NULL,
    provider_message_id TEXT,
    delivery_status TEXT DEFAULT 'queued',
    status_detail TEXT DEFAULT '',
    failure_reason TEXT DEFAULT '',
    dlr_received_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE,
    failed_at TIMESTAMP WITH TIME ZONE,
    rejected_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

ALTER TABLE public.campaign_recipients ADD COLUMN IF NOT EXISTS failure_reason TEXT DEFAULT '';
ALTER TABLE public.campaign_recipients ADD COLUMN IF NOT EXISTS dlr_received_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.campaign_recipients ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.campaign_recipients ADD COLUMN IF NOT EXISTS failed_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.campaign_recipients ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE public.campaign_recipients DROP CONSTRAINT IF EXISTS campaign_recipients_delivery_status_check;
ALTER TABLE public.campaign_recipients
  ADD CONSTRAINT campaign_recipients_delivery_status_check
  CHECK (delivery_status IN ('created', 'queued', 'submitted', 'accepted', 'pending', 'delivered', 'failed', 'rejected', 'unknown'));

-- 7. Delivery Reports / Deduplicated Webhook Events Table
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

-- 8. Transactions Table (Legacy compatibility; read-only for Super Admins)
CREATE TABLE IF NOT EXISTS public.transactions (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    description TEXT NOT NULL,
    campaign_ref TEXT,
    amount INTEGER NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('credit', 'debit')),
    status TEXT DEFAULT 'success' CHECK (status IN ('success', 'pending', 'failed')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 9. Church Settings Table (Default Sender ID seeded to 'rccgtva')
CREATE TABLE IF NOT EXISTS public.church_settings (
    id TEXT PRIMARY KEY DEFAULT 'default',
    church_name TEXT NOT NULL DEFAULT 'RCCG True Vine Assembly',
    organisation_details TEXT DEFAULT 'Redeemed Christian Church of God — True Vine Assembly',
    contact_email TEXT DEFAULT '',
    contact_phone TEXT DEFAULT '',
    address TEXT DEFAULT '',
    default_sender_id TEXT DEFAULT 'rccgtva',
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

ALTER TABLE public.church_settings ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.church_settings ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL;
ALTER TABLE public.church_settings ALTER COLUMN default_sender_id SET DEFAULT 'rccgtva';

INSERT INTO public.church_settings (id, church_name, organisation_details, default_sender_id)
VALUES ('default', 'RCCG True Vine Assembly', 'Redeemed Christian Church of God — True Vine Assembly', 'rccgtva')
ON CONFLICT (id) DO NOTHING;

UPDATE public.church_settings
SET default_sender_id = 'rccgtva'
WHERE id = 'default' AND (default_sender_id IS NULL OR BTRIM(default_sender_id) = '');

-- 10. SMS Provider Configuration Table (Super Admin restricted; no secret API keys stored in DB)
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

-- 11. Reporting Preferences Table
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

-- 12. Audit Logs Table (Append-only, immutable governance record)
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    actor_email TEXT DEFAULT '',
    actor_name TEXT DEFAULT '',
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT DEFAULT '',
    description TEXT DEFAULT '',
    ip_address TEXT DEFAULT '',
    user_agent TEXT DEFAULT '',
    details JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS ip_address TEXT DEFAULT '';
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS user_agent TEXT DEFAULT '';

-- Indexes
CREATE INDEX IF NOT EXISTS idx_contacts_user_id ON public.contacts(user_id);
CREATE INDEX IF NOT EXISTS idx_contacts_phone ON public.contacts(phone);
CREATE INDEX IF NOT EXISTS idx_contacts_church_unit ON public.contacts(church_unit);
CREATE INDEX IF NOT EXISTS idx_programmes_event_date ON public.programmes(event_date);
CREATE INDEX IF NOT EXISTS idx_campaigns_user_id ON public.campaigns(user_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_provider_message_id ON public.campaigns(provider_message_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_programme_id ON public.campaigns(programme_id);
CREATE INDEX IF NOT EXISTS idx_campaign_recipients_campaign_id ON public.campaign_recipients(campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_recipients_provider_msg_id ON public.campaign_recipients(provider_message_id);
CREATE INDEX IF NOT EXISTS idx_delivery_reports_campaign_id ON public.delivery_reports(campaign_id);
CREATE INDEX IF NOT EXISTS idx_delivery_reports_provider_msg_id ON public.delivery_reports(provider_message_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_action ON public.audit_logs(actor_id, action, entity_type);

-- ============================================================================
-- Security Helper Functions & Privilege Escalation Protection
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND is_active = TRUE
      AND role IN ('super_admin', 'communications_admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_active = TRUE AND role = 'super_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.guard_profile_privilege_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active) THEN
    IF auth.uid() IS NOT NULL THEN
      IF NOT public.is_super_admin() THEN
        RAISE EXCEPTION 'Only an active Super Administrator may change administrator roles or activation status.';
      END IF;
      IF auth.uid() = OLD.id THEN
        RAISE EXCEPTION 'Administrators cannot modify their own role or activation status.';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_privilege_fields ON public.profiles;
CREATE TRIGGER trg_guard_profile_privilege_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privilege_fields();

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are immutable and cannot be modified or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_audit_log_mutation ON public.audit_logs;
CREATE TRIGGER trg_prevent_audit_log_mutation
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- ============================================================================
-- Row Level Security (RLS) Policies
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.programmes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.church_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sms_provider_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reporting_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles Policies
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Active admins can view profiles" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view profiles" ON public.profiles;
CREATE POLICY "Admins can view profiles" ON public.profiles
    FOR SELECT USING (auth.uid() = id OR public.is_super_admin());

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Super admins can insert profiles" ON public.profiles;
CREATE POLICY "Super admins can insert profiles" ON public.profiles
    FOR INSERT WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can update profiles" ON public.profiles;
CREATE POLICY "Admins can update profiles" ON public.profiles
    FOR UPDATE USING (public.is_active_admin() AND (auth.uid() = id OR public.is_super_admin()))
    WITH CHECK (public.is_active_admin() AND (auth.uid() = id OR public.is_super_admin()));

-- Shared Central Church Data Policies
DROP POLICY IF EXISTS "Users can CRUD own contact groups" ON public.contact_groups;
DROP POLICY IF EXISTS "Active admins can manage departments" ON public.contact_groups;
CREATE POLICY "Active admins can manage departments" ON public.contact_groups
    FOR ALL USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Users can CRUD own contacts" ON public.contacts;
DROP POLICY IF EXISTS "Active admins can manage church directory" ON public.contacts;
CREATE POLICY "Active admins can manage church directory" ON public.contacts
    FOR ALL USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Active admins can manage programmes" ON public.programmes;
CREATE POLICY "Active admins can manage programmes" ON public.programmes
    FOR ALL USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Users can CRUD own campaigns" ON public.campaigns;
DROP POLICY IF EXISTS "Active admins can manage campaigns" ON public.campaigns;
CREATE POLICY "Active admins can manage campaigns" ON public.campaigns
    FOR ALL USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Active admins can manage campaign recipients" ON public.campaign_recipients;
CREATE POLICY "Active admins can manage campaign recipients" ON public.campaign_recipients
    FOR ALL USING (public.is_active_admin()) WITH CHECK (public.is_active_admin());

-- Delivery Reports (Server-side inserts only; active admins can read)
DROP POLICY IF EXISTS "Active admins can view delivery reports" ON public.delivery_reports;
CREATE POLICY "Active admins can view delivery reports" ON public.delivery_reports
    FOR SELECT USING (public.is_active_admin());
REVOKE INSERT, UPDATE, DELETE ON public.delivery_reports FROM anon, authenticated;

-- Transactions (Legacy read-only for Super Admins)
DROP POLICY IF EXISTS "Users can view own transactions" ON public.transactions;
DROP POLICY IF EXISTS "Super admins can view legacy transactions" ON public.transactions;
CREATE POLICY "Super admins can view legacy transactions" ON public.transactions
    FOR SELECT USING (public.is_super_admin());

-- Church Settings Policies
DROP POLICY IF EXISTS "Active admins can read church settings" ON public.church_settings;
CREATE POLICY "Active admins can read church settings" ON public.church_settings
    FOR SELECT USING (public.is_active_admin());

DROP POLICY IF EXISTS "Super admins can update church settings" ON public.church_settings;
CREATE POLICY "Super admins can update church settings" ON public.church_settings
    FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- SMS Provider Configuration (Strictly Super Admin only)
DROP POLICY IF EXISTS "Super admins can manage sms provider config" ON public.sms_provider_config;
CREATE POLICY "Super admins can manage sms provider config" ON public.sms_provider_config
    FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- Reporting Preferences Policies
DROP POLICY IF EXISTS "Active admins can read reporting preferences" ON public.reporting_preferences;
CREATE POLICY "Active admins can read reporting preferences" ON public.reporting_preferences
    FOR SELECT USING (public.is_active_admin());

DROP POLICY IF EXISTS "Super admins can manage reporting preferences" ON public.reporting_preferences;
CREATE POLICY "Super admins can manage reporting preferences" ON public.reporting_preferences
    FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- Audit Logs Policies (Append-only for active admins; read-only for Super Admins)
DROP POLICY IF EXISTS "Active admins can insert audit logs" ON public.audit_logs;
CREATE POLICY "Active admins can insert audit logs" ON public.audit_logs
    FOR INSERT WITH CHECK (public.is_active_admin() AND auth.uid() = actor_id);

DROP POLICY IF EXISTS "Admins can view audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS "Super admins can view audit logs" ON public.audit_logs;
CREATE POLICY "Super admins can view audit logs" ON public.audit_logs
    FOR SELECT USING (public.is_super_admin());

REVOKE UPDATE, DELETE ON public.audit_logs FROM anon, authenticated;

-- ============================================================================
-- Provision inactive default profile on new auth.users row (never auto-promotes)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, company_name, church_unit, role, is_active, sms_balance)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(BTRIM(NEW.raw_user_meta_data->>'full_name'), ''), 'VineLink Administrator'),
    NEW.email,
    'RCCG True Vine Assembly',
    COALESCE(NEW.raw_user_meta_data->>'church_unit', ''),
    'communications_admin',
    FALSE,
    0
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 13. Scheduled Messages & Recipients Tables
-- ============================================================================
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

