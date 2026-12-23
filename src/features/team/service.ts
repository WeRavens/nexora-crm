import { newId, randomToken, sha256Hex } from "@/lib/auth/crypto";
import { auditStmt, notifyStmt } from "@/lib/audit/logger";
import { badRequest, conflict, forbidden, notFound } from "@/lib/errors/app-error";
import { canManageMember, grantableRoles } from "@/lib/permissions/rbac";
import type { AuthContext, Role } from "@/types";

export const INVITE_TTL_DAYS = 7;

export async function listTeam(db: D1Database, ctx: AuthContext) {
  const [members, invitations] = await Promise.all([
    db
      .prepare(
        `SELECT m.user_id AS userId, m.role, m.joined_at AS joinedAt, p.full_name AS fullName, u.email,
                (SELECT COUNT(*) FROM deals d WHERE d.organization_id = m.organization_id AND d.owner_id = m.user_id AND d.status = 'open') AS openDeals,
                (SELECT COUNT(*) FROM deals d WHERE d.organization_id = m.organization_id AND d.owner_id = m.user_id AND d.status = 'won') AS wonDeals,
                (SELECT COALESCE(SUM(d.amount_cents),0) FROM deals d WHERE d.organization_id = m.organization_id AND d.owner_id = m.user_id AND d.status = 'won') AS wonCents,
                (SELECT COUNT(*) FROM activities a WHERE a.organization_id = m.organization_id AND a.assigned_to = m.user_id AND a.status = 'open') AS openTasks,
                (SELECT COUNT(*) FROM activities a WHERE a.organization_id = m.organization_id AND a.assigned_to = m.user_id AND a.status = 'completed') AS completedTasks
           FROM memberships m JOIN users u ON u.id = m.user_id JOIN profiles p ON p.id = m.user_id
          WHERE m.organization_id = ? ORDER BY m.joined_at ASC`,
      )
      .bind(ctx.organizationId)
      .all(),
    db
      .prepare(
        `SELECT id, email, role, expires_at AS expiresAt, accepted_at AS acceptedAt, created_at AS createdAt
           FROM invitations WHERE organization_id = ? ORDER BY created_at DESC LIMIT 50`,
      )
      .bind(ctx.organizationId)
      .all<{ id: string; email: string; role: string; expiresAt: string; acceptedAt: string | null; createdAt: string }>(),
  ]);
  const now = Date.now();
  return {
    members: members.results,
    invitations: invitations.results.map((i) => ({
      ...i,
      status: i.acceptedAt ? "accepted" : new Date(i.expiresAt).getTime() < now ? "expired" : "pending",
    })),
  };
}

export async function createInvitation(db: D1Database, ctx: AuthContext, input: { email: string; role: Role }) {
  if (!grantableRoles(ctx.role).includes(input.role)) throw forbidden("You cannot invite someone with that role.");
  const existingMember = await db
    .prepare("SELECT 1 AS x FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.organization_id = ? AND lower(u.email) = lower(?)")
    .bind(ctx.organizationId, input.email)
    .first();
  if (existingMember) throw conflict("That person is already a member of this organization.", { email: "Already a member" });
  const pending = await db
    .prepare("SELECT 1 AS x FROM invitations WHERE organization_id = ? AND lower(email) = lower(?) AND accepted_at IS NULL AND expires_at > ?")
    .bind(ctx.organizationId, input.email, new Date().toISOString())
    .first();
  if (pending) throw conflict("A pending invitation already exists for this email. Revoke it to create a new one.", { email: "Already invited" });

  const token = randomToken();
  const id = newId();
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86400_000).toISOString();
  await db.batch([
    db
      .prepare("INSERT INTO invitations (id, organization_id, email, role, token_hash, expires_at, invited_by) VALUES (?,?,?,?,?,?,?)")
      .bind(id, ctx.organizationId, input.email, input.role, await sha256Hex(token), expiresAt, ctx.userId),
    auditStmt(db, ctx.organizationId, ctx.userId, "invitation.created", "invitation", id, { email: input.email, role: input.role }),
  ]);
  // The raw token is returned exactly once; only its hash is stored.
  return { id, token, expiresAt };
}

export async function revokeInvitation(db: D1Database, ctx: AuthContext, invitationId: string) {
  const res = await db
    .prepare("DELETE FROM invitations WHERE id = ? AND organization_id = ? AND accepted_at IS NULL")
    .bind(invitationId, ctx.organizationId)
    .run();
  if (!res.meta.changes) throw notFound("Invitation not found.");
  await auditStmt(db, ctx.organizationId, ctx.userId, "invitation.revoked", "invitation", invitationId).run();
}

async function ownerCount(db: D1Database, orgId: string): Promise<number> {
  const r = await db.prepare("SELECT COUNT(*) AS c FROM memberships WHERE organization_id = ? AND role = 'owner'").bind(orgId).first<{ c: number }>();
  return r?.c ?? 0;
}

async function getMember(db: D1Database, orgId: string, userId: string) {
  const m = await db
    .prepare("SELECT user_id AS userId, role FROM memberships WHERE organization_id = ? AND user_id = ?")
    .bind(orgId, userId)
    .first<{ userId: string; role: Role }>();
  if (!m) throw notFound("Member not found in this organization.");
  return m;
}

export async function changeMemberRole(db: D1Database, ctx: AuthContext, targetUserId: string, newRole: Role) {
  if (targetUserId === ctx.userId) throw forbidden("You cannot change your own role.");
  const target = await getMember(db, ctx.organizationId, targetUserId);
  if (!canManageMember(ctx.role, target.role)) throw forbidden("You cannot modify this member.");
  if (!grantableRoles(ctx.role).includes(newRole)) throw forbidden("You cannot grant that role.");
  if (target.role === "owner" && newRole !== "owner" && (await ownerCount(db, ctx.organizationId)) <= 1) {
    throw badRequest("An organization must keep at least one owner.");
  }
  await db.batch([
    db.prepare("UPDATE memberships SET role = ? WHERE organization_id = ? AND user_id = ?").bind(newRole, ctx.organizationId, targetUserId),
    auditStmt(db, ctx.organizationId, ctx.userId, "member.role_changed", "membership", targetUserId, { from: target.role, to: newRole }),
    notifyStmt(db, ctx.organizationId, targetUserId, "Your role changed", `Your role is now ${newRole.replace("_", " ")}.`, "info"),
  ]);
}

export async function removeMember(db: D1Database, ctx: AuthContext, targetUserId: string) {
  const target = await getMember(db, ctx.organizationId, targetUserId);
  if (targetUserId !== ctx.userId && !canManageMember(ctx.role, target.role)) throw forbidden("You cannot remove this member.");
  if (target.role === "owner" && (await ownerCount(db, ctx.organizationId)) <= 1) {
    throw badRequest("You cannot remove the last owner of an organization.");
  }
  await db.batch([
    // Unassign their open work so nothing is orphaned silently.
    db.prepare("UPDATE contacts SET owner_id = NULL WHERE organization_id = ? AND owner_id = ?").bind(ctx.organizationId, targetUserId),
    db.prepare("UPDATE leads SET owner_id = NULL WHERE organization_id = ? AND owner_id = ?").bind(ctx.organizationId, targetUserId),
    db.prepare("UPDATE deals SET owner_id = NULL WHERE organization_id = ? AND owner_id = ?").bind(ctx.organizationId, targetUserId),
    db.prepare("UPDATE activities SET assigned_to = NULL WHERE organization_id = ? AND assigned_to = ?").bind(ctx.organizationId, targetUserId),
    db.prepare("DELETE FROM memberships WHERE organization_id = ? AND user_id = ?").bind(ctx.organizationId, targetUserId),
    db.prepare("UPDATE sessions SET active_organization_id = NULL WHERE user_id = ? AND active_organization_id = ?").bind(targetUserId, ctx.organizationId),
    auditStmt(db, ctx.organizationId, ctx.userId, "member.removed", "membership", targetUserId, { role: target.role }),
  ]);
}
