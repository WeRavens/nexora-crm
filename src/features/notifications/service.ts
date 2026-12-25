import { likePattern } from "@/lib/utils";
import type { AuthContext } from "@/types";

export async function listNotifications(db: D1Database, ctx: AuthContext) {
  const [items, unread] = await Promise.all([
    db
      .prepare(
        `SELECT id, title, message, type, read_at AS readAt, created_at AS createdAt
           FROM notifications WHERE organization_id = ? AND user_id = ?
          ORDER BY created_at DESC LIMIT 30`,
      )
      .bind(ctx.organizationId, ctx.userId)
      .all(),
    db
      .prepare("SELECT COUNT(*) AS c FROM notifications WHERE organization_id = ? AND user_id = ? AND read_at IS NULL")
      .bind(ctx.organizationId, ctx.userId)
      .first<{ c: number }>(),
  ]);
  return { items: items.results, unreadCount: unread?.c ?? 0 };
}

export async function markNotificationRead(db: D1Database, ctx: AuthContext, id: string) {
  await db
    .prepare("UPDATE notifications SET read_at = ? WHERE id = ? AND organization_id = ? AND user_id = ?")
    .bind(new Date().toISOString(), id, ctx.organizationId, ctx.userId)
    .run();
}

export async function markAllNotificationsRead(db: D1Database, ctx: AuthContext) {
  await db
    .prepare("UPDATE notifications SET read_at = ? WHERE organization_id = ? AND user_id = ? AND read_at IS NULL")
    .bind(new Date().toISOString(), ctx.organizationId, ctx.userId)
    .run();
}

export async function listAuditLogs(db: D1Database, ctx: AuthContext, page: number, pageSize: number) {
  const offset = (page - 1) * pageSize;
  const [countRow, list] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS total FROM audit_logs WHERE organization_id = ?").bind(ctx.organizationId).first<{ total: number }>(),
    db
      .prepare(
        `SELECT l.id, l.action, l.entity_type AS entityType, l.entity_id AS entityId, l.metadata, l.created_at AS createdAt,
                p.full_name AS actorName
           FROM audit_logs l LEFT JOIN profiles p ON p.id = l.actor_id
          WHERE l.organization_id = ?
          ORDER BY l.created_at DESC LIMIT ? OFFSET ?`,
      )
      .bind(ctx.organizationId, pageSize, offset)
      .all(),
  ]);
  return { items: list.results, total: countRow?.total ?? 0, page, pageSize };
}

export async function globalSearch(db: D1Database, ctx: AuthContext, q: string) {
  const p = likePattern(q.trim());
  if (!q.trim()) return { companies: [], contacts: [], leads: [], deals: [] };
  const ownOnly = ctx.role === "sales_rep" && ctx.repVisibility === "own";
  const ownerClause = ownOnly ? "AND owner_id = ?" : "";
  const args = ownOnly ? [ctx.organizationId, p, ctx.userId] : [ctx.organizationId, p];
  const contactArgs = ownOnly ? [ctx.organizationId, p, p, p, ctx.userId] : [ctx.organizationId, p, p, p];

  const [companies, contacts, leads, deals] = await Promise.all([
    db.prepare("SELECT id, name, industry FROM companies WHERE organization_id = ? AND deleted_at IS NULL AND name LIKE ? ESCAPE '\\' LIMIT 5").bind(ctx.organizationId, p).all(),
    db
      .prepare(
        `SELECT id, first_name || ' ' || last_name AS name, email FROM contacts WHERE organization_id = ? AND deleted_at IS NULL AND (first_name LIKE ? ESCAPE '\\' OR last_name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\') ${ownerClause} LIMIT 5`,
      )
      .bind(...contactArgs)
      .all(),
    db.prepare(`SELECT id, title, status FROM leads WHERE organization_id = ? AND deleted_at IS NULL AND title LIKE ? ESCAPE '\\' ${ownerClause} LIMIT 5`).bind(...args).all(),
    db.prepare(`SELECT id, title, status, amount_cents AS amountCents, currency FROM deals WHERE organization_id = ? AND deleted_at IS NULL AND title LIKE ? ESCAPE '\\' ${ownerClause} LIMIT 5`).bind(...args).all(),
  ]);
  return { companies: companies.results, contacts: contacts.results, leads: leads.results, deals: deals.results };
}

export async function updateProfile(db: D1Database, userId: string, input: { fullName: string; avatarUrl: string | null }) {
  await db
    .prepare("UPDATE profiles SET full_name = ?, avatar_url = ?, updated_at = ? WHERE id = ?")
    .bind(input.fullName, input.avatarUrl, new Date().toISOString(), userId)
    .run();
}
