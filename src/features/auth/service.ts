import { hashPassword, newId, randomToken, sha256Hex, verifyPassword } from "@/lib/auth/crypto";
import { auditStmt } from "@/lib/audit/logger";
import { badRequest, conflict, forbidden, notFound, unauthorized } from "@/lib/errors/app-error";
import { slugify } from "@/lib/utils";
import { DEFAULT_PIPELINE_STAGES, type AuthContext, type RepVisibility } from "@/types";
import type { Identity } from "@/lib/auth/session";

const DUMMY_HASH = "pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

export async function registerUser(db: D1Database, input: { fullName: string; email: string; password: string }) {
  const existing = await db.prepare("SELECT 1 AS x FROM users WHERE lower(email) = lower(?)").bind(input.email).first();
  if (existing) throw conflict("An account with this email already exists.", { email: "Email already registered" });
  const userId = newId();
  await db.batch([
    db.prepare("INSERT INTO users (id, email, password_hash) VALUES (?,?,?)").bind(userId, input.email, await hashPassword(input.password)),
    db.prepare("INSERT INTO profiles (id, full_name) VALUES (?,?)").bind(userId, input.fullName),
  ]);
  return userId;
}

export async function authenticate(db: D1Database, email: string, password: string): Promise<string> {
  const row = await db
    .prepare("SELECT id, password_hash AS hash FROM users WHERE lower(email) = lower(?)")
    .bind(email)
    .first<{ id: string; hash: string }>();
  const valid = await verifyPassword(password, row?.hash ?? DUMMY_HASH);
  if (!row || !valid) throw unauthorized("Incorrect email or password.");
  return row.id;
}

export async function changePassword(
  db: D1Database,
  userId: string,
  currentSessionId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const row = await db.prepare("SELECT password_hash AS hash FROM users WHERE id = ?").bind(userId).first<{ hash: string }>();
  if (!row || !(await verifyPassword(currentPassword, row.hash))) {
    throw badRequest("Current password is incorrect.", { currentPassword: "Incorrect password" });
  }
  await db.batch([
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashPassword(newPassword), userId),
    db.prepare("DELETE FROM sessions WHERE user_id = ? AND id <> ?").bind(userId, currentSessionId),
  ]);
}

export async function requestPasswordReset(db: D1Database, email: string): Promise<{ token: string } | null> {
  const user = await db.prepare("SELECT id FROM users WHERE lower(email) = lower(?)").bind(email).first<{ id: string }>();
  if (!user) return null;
  const token = randomToken();
  await db
    .prepare("INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES (?,?,?,?)")
    .bind(newId(), user.id, await sha256Hex(token), new Date(Date.now() + 60 * 60 * 1000).toISOString())
    .run();
  return { token };
}

export async function resetPassword(db: D1Database, token: string, password: string): Promise<void> {
  const row = await db
    .prepare("SELECT id, user_id AS userId, expires_at AS expiresAt, used_at AS usedAt FROM password_reset_tokens WHERE token_hash = ?")
    .bind(await sha256Hex(token))
    .first<{ id: string; userId: string; expiresAt: string; usedAt: string | null }>();
  if (!row || row.usedAt || new Date(row.expiresAt).getTime() < Date.now()) {
    throw badRequest("This reset link is invalid or has expired.");
  }
  await db.batch([
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashPassword(password), row.userId),
    db.prepare("UPDATE password_reset_tokens SET used_at = ? WHERE id = ?").bind(new Date().toISOString(), row.id),
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(row.userId),
  ]);
}

export async function createOrganization(
  db: D1Database,
  userId: string,
  input: { name: string; industry: string | null; website: string | null },
): Promise<{ organizationId: string; created: boolean }> {
  const dup = await db
    .prepare(
      `SELECT o.id FROM organizations o JOIN memberships m ON m.organization_id = o.id
        WHERE m.user_id = ? AND m.role = 'owner' AND lower(o.name) = lower(?)`,
    )
    .bind(userId, input.name)
    .first<{ id: string }>();
  if (dup) return { organizationId: dup.id, created: false };

  const base = slugify(input.name);
  let slug = base;
  while (await db.prepare("SELECT 1 AS x FROM organizations WHERE slug = ?").bind(slug).first()) {
    slug = `${base}-${randomToken().slice(0, 4).toLowerCase().replace(/[^a-z0-9]/g, "x")}`;
  }

  const orgId = newId();
  const pipelineId = newId();
  const stmts: D1PreparedStatement[] = [
    db
      .prepare("INSERT INTO organizations (id, name, slug, industry, website, created_by) VALUES (?,?,?,?,?,?)")
      .bind(orgId, input.name, slug, input.industry, input.website, userId),
    db.prepare("INSERT INTO memberships (id, organization_id, user_id, role) VALUES (?,?,?, 'owner')").bind(newId(), orgId, userId),
    db.prepare("INSERT INTO pipelines (id, organization_id, name, is_default) VALUES (?,?,?,1)").bind(pipelineId, orgId, "Sales Pipeline"),
    ...DEFAULT_PIPELINE_STAGES.map((s, i) =>
      db
        .prepare("INSERT INTO pipeline_stages (id, organization_id, pipeline_id, name, position, probability, stage_type) VALUES (?,?,?,?,?,?,?)")
        .bind(newId(), orgId, pipelineId, s.name, i, s.probability, s.stage_type),
    ),
    auditStmt(db, orgId, userId, "organization.created", "organization", orgId, { name: input.name }),
  ];
  await db.batch(stmts);
  return { organizationId: orgId, created: true };
}

export async function getOrganization(db: D1Database, orgId: string): Promise<{
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  website: string | null;
  logoUrl: string | null;
  defaultCurrency: string;
  repVisibility: RepVisibility;
  leadCaptureEnabled: boolean;
  leadCaptureToken: string | null;
  createdAt: string;
}> {
  const org = await db
    .prepare(
      `SELECT id, name, slug, industry, website, logo_url AS logoUrl,
              default_currency AS defaultCurrency, rep_visibility AS repVisibility,
              lead_capture_enabled AS leadCaptureEnabled, lead_capture_token AS leadCaptureToken,
              created_at AS createdAt
         FROM organizations WHERE id = ?`,
    )
    .bind(orgId)
    .first<{
      id: string;
      name: string;
      slug: string;
      industry: string | null;
      website: string | null;
      logoUrl: string | null;
      defaultCurrency: string;
      repVisibility: RepVisibility;
      leadCaptureEnabled: number;
      leadCaptureToken: string | null;
      createdAt: string;
    }>();
  if (!org) throw notFound("Organization not found.");
  return { ...org, leadCaptureEnabled: org.leadCaptureEnabled === 1 };
}

export async function updateOrganization(
  db: D1Database,
  ctx: AuthContext,
  input: {
    name?: string;
    industry?: string | null;
    website?: string | null;
    defaultCurrency?: string;
    repVisibility?: RepVisibility;
    leadCaptureEnabled?: boolean;
  },
) {
  const current = (await getOrganization(db, ctx.organizationId)) as {
    name: string;
    industry: string | null;
    website: string | null;
    defaultCurrency: string;
    repVisibility: RepVisibility;
    leadCaptureEnabled: boolean;
    leadCaptureToken: string | null;
  };
  let captureToken = current.leadCaptureToken;
  if (input.leadCaptureEnabled && !captureToken) {
    captureToken = randomToken().slice(0, 24);
  }
  await db.batch([
    db
      .prepare(
        `UPDATE organizations
            SET name = ?, industry = ?, website = ?, default_currency = ?, rep_visibility = ?,
                lead_capture_enabled = ?, lead_capture_token = ?, updated_at = ?
          WHERE id = ?`,
      )
      .bind(
        input.name ?? current.name,
        input.industry === undefined ? current.industry : input.industry,
        input.website === undefined ? current.website : input.website,
        input.defaultCurrency ?? current.defaultCurrency,
        input.repVisibility ?? current.repVisibility,
        (input.leadCaptureEnabled ?? current.leadCaptureEnabled) ? 1 : 0,
        captureToken,
        new Date().toISOString(),
        ctx.organizationId,
      ),
    auditStmt(db, ctx.organizationId, ctx.userId, "organization.updated", "organization", ctx.organizationId),
  ]);
  return { leadCaptureToken: captureToken };
}

export async function deleteOrganization(db: D1Database, ctx: AuthContext, confirmName: string) {
  if (ctx.role !== "owner") throw forbidden();
  const org = (await getOrganization(db, ctx.organizationId)) as { name: string };
  if (confirmName.trim() !== org.name) throw badRequest("Type the organization name exactly to confirm deletion.");
  await db.prepare("DELETE FROM organizations WHERE id = ?").bind(ctx.organizationId).run();
}

export async function getInvitation(db: D1Database, token: string) {
  const row = await db
    .prepare(
      `SELECT i.id, i.email, i.role, i.expires_at AS expiresAt, i.accepted_at AS acceptedAt,
              i.organization_id AS organizationId, o.name AS organizationName
         FROM invitations i JOIN organizations o ON o.id = i.organization_id WHERE i.token_hash = ?`,
    )
    .bind(await sha256Hex(token))
    .first<{ id: string; email: string; role: string; expiresAt: string; acceptedAt: string | null; organizationId: string; organizationName: string }>();
  if (!row) throw notFound("This invitation link is invalid.");
  const expired = new Date(row.expiresAt).getTime() < Date.now();
  return { ...row, expired, valid: !row.acceptedAt && !expired };
}

export async function acceptInvitation(db: D1Database, identity: Identity, token: string): Promise<string> {
  const inv = await getInvitation(db, token);
  if (inv.acceptedAt) throw conflict("This invitation has already been used.");
  if (inv.expired) throw badRequest("This invitation has expired. Ask your administrator for a new one.");
  if (inv.email.toLowerCase() !== identity.email.toLowerCase()) {
    throw forbidden(`This invitation was sent to ${inv.email}. Sign in with that account to accept it.`);
  }
  const member = await db
    .prepare("SELECT 1 AS x FROM memberships WHERE organization_id = ? AND user_id = ?")
    .bind(inv.organizationId, identity.userId)
    .first();
  if (member) throw conflict("You are already a member of this organization.");
  await db.batch([
    db.prepare("INSERT INTO memberships (id, organization_id, user_id, role) VALUES (?,?,?,?)").bind(newId(), inv.organizationId, identity.userId, inv.role),
    db.prepare("UPDATE invitations SET accepted_at = ? WHERE id = ? AND accepted_at IS NULL").bind(new Date().toISOString(), inv.id),
    db.prepare("UPDATE sessions SET active_organization_id = ? WHERE id = ?").bind(inv.organizationId, identity.sessionId),
    auditStmt(db, inv.organizationId, identity.userId, "member.joined", "membership", identity.userId, { role: inv.role }),
  ]);
  return inv.organizationId;
}
