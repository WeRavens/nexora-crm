-- NEXORA CRM initial schema (Cloudflare D1 / SQLite)
-- Money is stored as integer cents + ISO 4217 currency. Timestamps are ISO-8601 UTC text.
-- Cross-entity links use composite (id, organization_id) foreign keys so the database itself
-- refuses to link records that belong to different organizations.

PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));

CREATE TABLE profiles (
  id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (length(full_name) BETWEEN 1 AND 120),
  avatar_url TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 120),
  slug TEXT NOT NULL UNIQUE,
  logo_url TEXT,
  industry TEXT,
  website TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE memberships (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner','admin','manager','sales_rep')),
  joined_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (organization_id, user_id)
);
CREATE INDEX memberships_user_idx ON memberships (user_id);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  active_organization_id TEXT REFERENCES organizations(id) ON DELETE SET NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE rate_limits (
  key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

CREATE TABLE invitations (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','manager','sales_rep')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  accepted_at TEXT,
  invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX invitations_org_idx ON invitations (organization_id, created_at);

CREATE TABLE companies (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  website TEXT,
  industry TEXT,
  phone TEXT,
  address TEXT,
  city TEXT,
  country TEXT,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (id, organization_id)
);
CREATE INDEX companies_org_name_idx ON companies (organization_id, name);

CREATE TABLE contacts (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  company_id TEXT,
  first_name TEXT NOT NULL CHECK (length(first_name) BETWEEN 1 AND 80),
  last_name TEXT NOT NULL CHECK (length(last_name) BETWEEN 1 AND 80),
  email TEXT,
  phone TEXT,
  job_title TEXT,
  source TEXT,
  notes TEXT,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (id, organization_id),
  FOREIGN KEY (company_id, organization_id) REFERENCES companies (id, organization_id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX contacts_org_email_unique ON contacts (organization_id, lower(email)) WHERE email IS NOT NULL AND email <> '';
CREATE INDEX contacts_org_name_idx ON contacts (organization_id, last_name, first_name);
CREATE INDEX contacts_company_idx ON contacts (company_id);
CREATE INDEX contacts_owner_idx ON contacts (organization_id, owner_id);

CREATE TABLE leads (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  company_id TEXT,
  contact_id TEXT,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  contact_name TEXT,
  contact_email TEXT,
  company_name TEXT,
  source TEXT NOT NULL DEFAULT 'other' CHECK (source IN ('website','referral','social_media','advertisement','cold_calling','event','other')),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','qualified','unqualified','converted')),
  score INTEGER NOT NULL DEFAULT 0 CHECK (score BETWEEN 0 AND 100),
  estimated_value_cents INTEGER NOT NULL DEFAULT 0 CHECK (estimated_value_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (length(currency) = 3),
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  converted_deal_id TEXT,
  converted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (id, organization_id),
  FOREIGN KEY (company_id, organization_id) REFERENCES companies (id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (contact_id, organization_id) REFERENCES contacts (id, organization_id) ON DELETE RESTRICT
);
CREATE INDEX leads_org_status_idx ON leads (organization_id, status, created_at);
CREATE INDEX leads_owner_idx ON leads (organization_id, owner_id);

CREATE TABLE pipelines (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (id, organization_id)
);
CREATE UNIQUE INDEX pipelines_one_default ON pipelines (organization_id) WHERE is_default = 1;

CREATE TABLE pipeline_stages (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  pipeline_id TEXT NOT NULL,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  position INTEGER NOT NULL CHECK (position >= 0),
  probability INTEGER NOT NULL DEFAULT 0 CHECK (probability BETWEEN 0 AND 100),
  stage_type TEXT NOT NULL DEFAULT 'open' CHECK (stage_type IN ('open','won','lost')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (id, organization_id),
  UNIQUE (id, pipeline_id),
  FOREIGN KEY (pipeline_id, organization_id) REFERENCES pipelines (id, organization_id) ON DELETE CASCADE
);
CREATE INDEX stages_pipeline_idx ON pipeline_stages (pipeline_id, position);

CREATE TABLE deals (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  pipeline_id TEXT NOT NULL,
  stage_id TEXT NOT NULL,
  company_id TEXT,
  contact_id TEXT,
  lead_id TEXT,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  description TEXT,
  amount_cents INTEGER NOT NULL DEFAULT 0 CHECK (amount_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (length(currency) = 3),
  expected_close_date TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','won','lost')),
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  closed_at TEXT,
  UNIQUE (id, organization_id),
  FOREIGN KEY (pipeline_id, organization_id) REFERENCES pipelines (id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (stage_id, pipeline_id) REFERENCES pipeline_stages (id, pipeline_id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, organization_id) REFERENCES companies (id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (contact_id, organization_id) REFERENCES contacts (id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (lead_id, organization_id) REFERENCES leads (id, organization_id) ON DELETE RESTRICT
);
CREATE INDEX deals_org_status_idx ON deals (organization_id, status, created_at);
CREATE INDEX deals_stage_idx ON deals (stage_id);
CREATE INDEX deals_owner_idx ON deals (organization_id, owner_id);
CREATE UNIQUE INDEX deals_lead_unique ON deals (lead_id) WHERE lead_id IS NOT NULL;

CREATE TABLE activities (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('call','email','meeting','task','note')),
  subject TEXT NOT NULL CHECK (length(subject) BETWEEN 1 AND 200),
  description TEXT,
  due_at TEXT,
  completed_at TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','completed','cancelled')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','urgent')),
  contact_id TEXT,
  company_id TEXT,
  lead_id TEXT,
  deal_id TEXT,
  assigned_to TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (contact_id, organization_id) REFERENCES contacts (id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, organization_id) REFERENCES companies (id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (lead_id, organization_id) REFERENCES leads (id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (deal_id, organization_id) REFERENCES deals (id, organization_id) ON DELETE CASCADE
);
CREATE INDEX activities_org_due_idx ON activities (organization_id, status, due_at);
CREATE INDEX activities_assignee_idx ON activities (organization_id, assigned_to);
CREATE INDEX activities_contact_idx ON activities (contact_id);
CREATE INDEX activities_company_idx ON activities (company_id);
CREATE INDEX activities_lead_idx ON activities (lead_id);
CREATE INDEX activities_deal_idx ON activities (deal_id);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info','success','warning','assignment')),
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX notifications_user_idx ON notifications (user_id, organization_id, read_at, created_at);

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  actor_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  metadata TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX audit_logs_org_idx ON audit_logs (organization_id, created_at);

-- Append-only for ordinary application operations. Rows may only disappear through the
-- ON DELETE CASCADE of deleting the whole organization (SQLite fires DELETE triggers for cascades,
-- so organization deletion first disables nothing: it is performed by an explicit, owner-only
-- service that archives nothing and is itself recorded in the platform log). See docs/security.md.
CREATE TRIGGER audit_logs_no_update BEFORE UPDATE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit_logs is append-only');
END;

CREATE TRIGGER audit_logs_no_delete BEFORE DELETE ON audit_logs
WHEN EXISTS (SELECT 1 FROM organizations WHERE id = OLD.organization_id)
BEGIN
  SELECT RAISE(ABORT, 'audit_logs is append-only');
END;
