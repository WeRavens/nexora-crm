-- NEXORA CRM Phase 2 additive upgrades (safe on existing populated D1 databases)
-- Adds: default_currency, rep_visibility, lead_capture, soft deletes, tags, lost_reason, webhooks.

ALTER TABLE organizations ADD COLUMN default_currency TEXT NOT NULL DEFAULT 'USD';
ALTER TABLE organizations ADD COLUMN rep_visibility TEXT NOT NULL DEFAULT 'all' CHECK (rep_visibility IN ('all','own'));
ALTER TABLE organizations ADD COLUMN lead_capture_enabled INTEGER NOT NULL DEFAULT 0 CHECK (lead_capture_enabled IN (0,1));
ALTER TABLE organizations ADD COLUMN lead_capture_token TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS organizations_capture_token_unique
  ON organizations (lead_capture_token) WHERE lead_capture_token IS NOT NULL;

ALTER TABLE companies ADD COLUMN deleted_at TEXT;
ALTER TABLE companies ADD COLUMN tags TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS companies_org_deleted_idx ON companies (organization_id, deleted_at);

ALTER TABLE contacts ADD COLUMN deleted_at TEXT;
ALTER TABLE contacts ADD COLUMN tags TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS contacts_org_deleted_idx ON contacts (organization_id, deleted_at);
DROP INDEX IF EXISTS contacts_org_email_unique;
CREATE UNIQUE INDEX contacts_org_email_unique
  ON contacts (organization_id, lower(email))
  WHERE email IS NOT NULL AND email <> '' AND deleted_at IS NULL;

ALTER TABLE leads ADD COLUMN deleted_at TEXT;
ALTER TABLE leads ADD COLUMN tags TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS leads_org_deleted_idx ON leads (organization_id, deleted_at);

ALTER TABLE deals ADD COLUMN deleted_at TEXT;
ALTER TABLE deals ADD COLUMN tags TEXT NOT NULL DEFAULT '';
ALTER TABLE deals ADD COLUMN lost_reason TEXT;
CREATE INDEX IF NOT EXISTS deals_org_deleted_idx ON deals (organization_id, deleted_at);

ALTER TABLE activities ADD COLUMN deleted_at TEXT;
CREATE INDEX IF NOT EXISTS activities_org_deleted_idx ON activities (organization_id, deleted_at);

CREATE TABLE IF NOT EXISTS webhooks (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  url TEXT NOT NULL,
  secret TEXT NOT NULL,
  events TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  last_status INTEGER,
  last_triggered_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS webhooks_org_idx ON webhooks (organization_id, enabled);
