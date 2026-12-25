import { newId, randomToken, sha256Hex } from "@/lib/auth/crypto";
import { forbidden } from "@/lib/errors/app-error";
import type { AuthContext, RepVisibility, Role } from "@/types";

export const SESSION_COOKIE = "nexora_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14;

export interface Identity {
  userId: string;
  email: string;
  fullName: string;
  sessionId: string;
}

export interface SessionState {
  identity: Identity;
  /** null when the user is authenticated but has not created/joined an organization yet. */
  ctx: AuthContext | null;
}

export interface MembershipInfo {
  organizationId: string;
  name: string;
  slug: string;
  role: Role;
  defaultCurrency: string;
  repVisibility: RepVisibility;
}

export async function createSession(db: D1Database, userId: string, organizationId: string | null) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db
    .prepare("INSERT INTO sessions (id, user_id, token_hash, active_organization_id, expires_at) VALUES (?,?,?,?,?)")
    .bind(newId(), userId, await sha256Hex(token), organizationId, expiresAt.toISOString())
    .run();
  if (Math.random() < 0.05) {
    const now = new Date().toISOString();
    await db.batch([
      db.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now),
      db.prepare("DELETE FROM password_reset_tokens WHERE expires_at < ? OR used_at IS NOT NULL").bind(now),
    ]);
  }
  return { token, expiresAt };
}

export async function listMemberships(db: D1Database, userId: string): Promise<MembershipInfo[]> {
  const { results } = await db
    .prepare(
      `SELECT m.organization_id AS organizationId, o.name, o.slug, m.role,
              o.default_currency AS defaultCurrency, o.rep_visibility AS repVisibility
         FROM memberships m JOIN organizations o ON o.id = m.organization_id
        WHERE m.user_id = ? ORDER BY m.joined_at ASC`,
    )
    .bind(userId)
    .all<MembershipInfo>();
  return results;
}

/**
 * Validates the session token and resolves the live organization role & settings from DB
 * (never from the cookie), so role/policy changes and removals take effect on the next request.
 */
export async function resolveSession(db: D1Database, token: string | undefined | null): Promise<SessionState | null> {
  if (!token) return null;
  const row = await db
    .prepare(
      `SELECT s.id AS sessionId, s.active_organization_id AS activeOrg, s.expires_at AS expiresAt,
              u.id AS userId, u.email, p.full_name AS fullName
         FROM sessions s JOIN users u ON u.id = s.user_id JOIN profiles p ON p.id = u.id
        WHERE s.token_hash = ?`,
    )
    .bind(await sha256Hex(token))
    .first<{ sessionId: string; activeOrg: string | null; expiresAt: string; userId: string; email: string; fullName: string }>();
  if (!row || new Date(row.expiresAt).getTime() < Date.now()) return null;

  const identity: Identity = { userId: row.userId, email: row.email, fullName: row.fullName, sessionId: row.sessionId };
  const memberships = await listMemberships(db, row.userId);
  let active = memberships.find((m) => m.organizationId === row.activeOrg);
  if (!active && memberships.length > 0) {
    active = memberships[0];
    await db.prepare("UPDATE sessions SET active_organization_id = ? WHERE id = ?").bind(active.organizationId, row.sessionId).run();
  }
  if (!active) return { identity, ctx: null };
  return {
    identity,
    ctx: {
      ...identity,
      organizationId: active.organizationId,
      organizationName: active.name,
      role: active.role,
      defaultCurrency: active.defaultCurrency || "USD",
      repVisibility: active.repVisibility === "own" ? "own" : "all",
    },
  };
}

export async function switchOrganization(db: D1Database, identity: Identity, organizationId: string): Promise<void> {
  const m = await db
    .prepare("SELECT 1 AS ok FROM memberships WHERE organization_id = ? AND user_id = ?")
    .bind(organizationId, identity.userId)
    .first();
  if (!m) throw forbidden("You are not a member of that organization.");
  await db.prepare("UPDATE sessions SET active_organization_id = ? WHERE id = ?").bind(organizationId, identity.sessionId).run();
}

export async function revokeSessionByToken(db: D1Database, token: string): Promise<void> {
  await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
}

export async function revokeAllUserSessions(db: D1Database, userId: string): Promise<void> {
  await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId).run();
}

export async function listUserSessions(db: D1Database, userId: string, currentSessionId: string) {
  const now = new Date().toISOString();
  const { results } = await db
    .prepare(
      `SELECT id, created_at AS createdAt, expires_at AS expiresAt, active_organization_id AS activeOrgId
         FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC`,
    )
    .bind(userId, now)
    .all<{ id: string; createdAt: string; expiresAt: string; activeOrgId: string | null }>();
  return results.map((r) => ({ ...r, current: r.id === currentSessionId }));
}

export async function revokeSessionById(db: D1Database, userId: string, sessionId: string) {
  await db.prepare("DELETE FROM sessions WHERE id = ? AND user_id = ?").bind(sessionId, userId).run();
}

export async function revokeOtherSessions(db: D1Database, userId: string, currentSessionId: string) {
  const res = await db.prepare("DELETE FROM sessions WHERE user_id = ? AND id <> ?").bind(userId, currentSessionId).run();
  return res.meta.changes ?? 0;
}
