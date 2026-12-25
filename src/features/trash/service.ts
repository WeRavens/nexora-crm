import { auditStmt } from "@/lib/audit/logger";
import { notFound } from "@/lib/errors/app-error";
import type { AuthContext } from "@/types";

export type TrashEntity = "companies" | "contacts" | "leads" | "deals" | "activities";

export interface TrashItem {
  entity: TrashEntity;
  id: string;
  label: string;
  deletedAt: string;
}

export async function listTrash(db: D1Database, ctx: AuthContext, entity?: string): Promise<TrashItem[]> {
  const want = (e: TrashEntity) => !entity || entity === e;
  const queries: Array<Promise<{ results: Array<{ id: string; label: string; deletedAt: string }> }>> = [];
  const types: TrashEntity[] = [];

  if (want("companies")) {
    types.push("companies");
    queries.push(db.prepare("SELECT id, name AS label, deleted_at AS deletedAt FROM companies WHERE organization_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 50").bind(ctx.organizationId).all());
  }
  if (want("contacts")) {
    types.push("contacts");
    queries.push(db.prepare("SELECT id, (first_name || ' ' || last_name) AS label, deleted_at AS deletedAt FROM contacts WHERE organization_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 50").bind(ctx.organizationId).all());
  }
  if (want("leads")) {
    types.push("leads");
    queries.push(db.prepare("SELECT id, title AS label, deleted_at AS deletedAt FROM leads WHERE organization_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 50").bind(ctx.organizationId).all());
  }
  if (want("deals")) {
    types.push("deals");
    queries.push(db.prepare("SELECT id, title AS label, deleted_at AS deletedAt FROM deals WHERE organization_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 50").bind(ctx.organizationId).all());
  }
  if (want("activities")) {
    types.push("activities");
    queries.push(db.prepare("SELECT id, subject AS label, deleted_at AS deletedAt FROM activities WHERE organization_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 50").bind(ctx.organizationId).all());
  }

  const results = await Promise.all(queries);
  const items: TrashItem[] = [];
  results.forEach((r, i) => {
    for (const row of r.results) items.push({ entity: types[i], ...row });
  });
  return items.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

export async function restoreTrashItem(db: D1Database, ctx: AuthContext, entity: TrashEntity, id: string) {
  const res = await db
    .prepare(`UPDATE ${entity} SET deleted_at = NULL, updated_at = ? WHERE id = ? AND organization_id = ? AND deleted_at IS NOT NULL`)
    .bind(new Date().toISOString(), id, ctx.organizationId)
    .run();
  if (!res.meta.changes) throw notFound("Item not found in trash.");
  await auditStmt(db, ctx.organizationId, ctx.userId, `${entity}.restored`, entity, id).run();
}

export async function purgeTrashItem(db: D1Database, ctx: AuthContext, entity: TrashEntity, id: string) {
  const res = await db
    .prepare(`DELETE FROM ${entity} WHERE id = ? AND organization_id = ? AND deleted_at IS NOT NULL`)
    .bind(id, ctx.organizationId)
    .run();
  if (!res.meta.changes) throw notFound("Item not found in trash.");
  await auditStmt(db, ctx.organizationId, ctx.userId, `${entity}.purged`, entity, id).run();
}
