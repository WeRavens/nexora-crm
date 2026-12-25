import { newId } from "@/lib/auth/crypto";
import { auditStmt, notifyStmt } from "@/lib/audit/logger";
import { badRequest, forbidden, notFound } from "@/lib/errors/app-error";
import { canAssignTo, requireModifyRecord } from "@/lib/permissions/rbac";
import { likePattern } from "@/lib/utils";
import type { AuthContext, Paged } from "@/types";

export interface ActivityInput {
  type: "call" | "email" | "meeting" | "task" | "note";
  subject: string;
  description?: string | null;
  dueAt?: string | null;
  priority: "low" | "medium" | "high" | "urgent";
  status: "open" | "completed" | "cancelled";
  contactId?: string | null;
  companyId?: string | null;
  leadId?: string | null;
  dealId?: string | null;
  assignedTo?: string | null;
}

async function validateActivityRefs(db: D1Database, ctx: AuthContext, input: ActivityInput) {
  const checks: Array<[string, string | null | undefined, string]> = [
    ["contacts", input.contactId, "contact"],
    ["companies", input.companyId, "company"],
    ["leads", input.leadId, "lead"],
    ["deals", input.dealId, "deal"],
  ];
  for (const [table, id, label] of checks) {
    if (!id) continue;
    const row = await db.prepare(`SELECT 1 FROM ${table} WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`).bind(id, ctx.organizationId).first();
    if (!row) throw badRequest(`Selected ${label} does not belong to this organization.`);
  }
  if (input.assignedTo) {
    if (!canAssignTo(ctx, input.assignedTo)) throw forbidden("You can only assign activities to yourself.");
    const m = await db.prepare("SELECT 1 FROM memberships WHERE user_id = ? AND organization_id = ?").bind(input.assignedTo, ctx.organizationId).first();
    if (!m) throw badRequest("Selected assignee is not a member of this organization.");
  }
}

export async function listActivities(
  db: D1Database,
  ctx: AuthContext,
  opts: {
    tab?: string;
    type?: string;
    priority?: string;
    q?: string;
    contactId?: string;
    companyId?: string;
    leadId?: string;
    dealId?: string;
    page: number;
    pageSize: number;
  },
): Promise<Paged<Record<string, unknown>>> {
  const where: string[] = ["a.organization_id = ?", "a.deleted_at IS NULL"];
  const args: unknown[] = [ctx.organizationId];
  const nowIso = new Date().toISOString();

  if (ctx.role === "sales_rep" && ctx.repVisibility === "own") {
    where.push("(a.assigned_to = ? OR a.created_by = ?)");
    args.push(ctx.userId, ctx.userId);
  }

  if (opts.tab === "upcoming") {
    where.push("a.status = 'open' AND a.due_at IS NOT NULL AND a.due_at >= ?");
    args.push(nowIso);
  } else if (opts.tab === "overdue") {
    where.push("a.status = 'open' AND a.due_at IS NOT NULL AND a.due_at < ?");
    args.push(nowIso);
  } else if (opts.tab === "completed") {
    where.push("a.status = 'completed'");
  } else if (opts.tab === "mine") {
    where.push("a.assigned_to = ?");
    args.push(ctx.userId);
  }

  if (opts.type) {
    where.push("a.type = ?");
    args.push(opts.type);
  }
  if (opts.priority) {
    where.push("a.priority = ?");
    args.push(opts.priority);
  }
  if (opts.contactId) {
    where.push("a.contact_id = ?");
    args.push(opts.contactId);
  }
  if (opts.companyId) {
    where.push("a.company_id = ?");
    args.push(opts.companyId);
  }
  if (opts.leadId) {
    where.push("a.lead_id = ?");
    args.push(opts.leadId);
  }
  if (opts.dealId) {
    where.push("a.deal_id = ?");
    args.push(opts.dealId);
  }
  if (opts.q) {
    where.push("(a.subject LIKE ? ESCAPE '\\' OR a.description LIKE ? ESCAPE '\\')");
    const p = likePattern(opts.q);
    args.push(p, p);
  }

  const whereSql = where.join(" AND ");
  const offset = (opts.page - 1) * opts.pageSize;
  const orderSql = opts.tab === "upcoming" || opts.tab === "overdue" ? "a.due_at ASC" : "COALESCE(a.due_at, a.created_at) DESC";

  const [countRow, list] = await Promise.all([
    db.prepare(`SELECT COUNT(*) AS total FROM activities a WHERE ${whereSql}`).bind(...args).first<{ total: number }>(),
    db
      .prepare(
        `SELECT a.id, a.type, a.subject, a.description, a.due_at AS dueAt, a.completed_at AS completedAt,
                a.status, a.priority, a.contact_id AS contactId,
                (CASE WHEN ct.id IS NOT NULL THEN ct.first_name || ' ' || ct.last_name ELSE NULL END) AS contactName,
                a.company_id AS companyId, co.name AS companyName,
                a.lead_id AS leadId, l.title AS leadTitle,
                a.deal_id AS dealId, d.title AS dealTitle,
                a.assigned_to AS assignedTo, p.full_name AS assigneeName,
                a.created_by AS createdBy, a.created_at AS createdAt, a.updated_at AS updatedAt
           FROM activities a
           LEFT JOIN contacts ct ON ct.id = a.contact_id
           LEFT JOIN companies co ON co.id = a.company_id
           LEFT JOIN leads l ON l.id = a.lead_id
           LEFT JOIN deals d ON d.id = a.deal_id
           LEFT JOIN profiles p ON p.id = a.assigned_to
          WHERE ${whereSql}
          ORDER BY ${orderSql}
          LIMIT ? OFFSET ?`,
      )
      .bind(...args, opts.pageSize, offset)
      .all(),
  ]);

  return { items: list.results, total: countRow?.total ?? 0, page: opts.page, pageSize: opts.pageSize };
}

export async function createActivity(db: D1Database, ctx: AuthContext, input: ActivityInput) {
  const assignedTo = input.assignedTo ?? ctx.userId;
  await validateActivityRefs(db, ctx, { ...input, assignedTo });
  const id = newId();
  const now = new Date().toISOString();
  const completedAt = input.status === "completed" ? now : null;
  await db.batch([
    db
      .prepare(
        `INSERT INTO activities (id, organization_id, type, subject, description, due_at, completed_at, status, priority,
                                 contact_id, company_id, lead_id, deal_id, assigned_to, created_by, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        id, ctx.organizationId, input.type, input.subject, input.description ?? null, input.dueAt ?? null,
        completedAt, input.status, input.priority, input.contactId ?? null, input.companyId ?? null,
        input.leadId ?? null, input.dealId ?? null, assignedTo, ctx.userId, now, now,
      ),
    auditStmt(db, ctx.organizationId, ctx.userId, "activity.created", "activity", id, { type: input.type, subject: input.subject }),
    ...(assignedTo && assignedTo !== ctx.userId
      ? [notifyStmt(db, ctx.organizationId, assignedTo, "New task assigned", `${input.subject} was assigned to you.`, "assignment")]
      : []),
  ]);
  return { id };
}

export async function updateActivity(db: D1Database, ctx: AuthContext, id: string, input: Partial<ActivityInput>) {
  const existing = await db
    .prepare(
      `SELECT type, subject, description, due_at AS dueAt, status, priority, contact_id AS contactId, company_id AS companyId,
              lead_id AS leadId, deal_id AS dealId, assigned_to AS assignedTo, created_by AS createdBy, completed_at AS completedAt
         FROM activities WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    )
    .bind(id, ctx.organizationId)
    .first<ActivityInput & { createdBy: string | null; completedAt: string | null }>();
  if (!existing) throw notFound("Activity not found.");
  requireModifyRecord(ctx, existing.assignedTo ?? existing.createdBy);

  const merged: ActivityInput = {
    type: input.type ?? existing.type,
    subject: input.subject ?? existing.subject,
    description: input.description === undefined ? existing.description : input.description,
    dueAt: input.dueAt === undefined ? existing.dueAt : input.dueAt,
    status: input.status ?? existing.status,
    priority: input.priority ?? existing.priority,
    contactId: input.contactId === undefined ? existing.contactId : input.contactId,
    companyId: input.companyId === undefined ? existing.companyId : input.companyId,
    leadId: input.leadId === undefined ? existing.leadId : input.leadId,
    dealId: input.dealId === undefined ? existing.dealId : input.dealId,
    assignedTo: input.assignedTo === undefined ? existing.assignedTo : input.assignedTo,
  };
  await validateActivityRefs(db, ctx, merged);

  const now = new Date().toISOString();
  const completedAt = merged.status === "completed" ? existing.completedAt ?? now : null;
  await db.batch([
    db
      .prepare(
        `UPDATE activities
            SET type = ?, subject = ?, description = ?, due_at = ?, completed_at = ?, status = ?, priority = ?,
                contact_id = ?, company_id = ?, lead_id = ?, deal_id = ?, assigned_to = ?, updated_at = ?
          WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
      )
      .bind(
        merged.type, merged.subject, merged.description ?? null, merged.dueAt ?? null, completedAt,
        merged.status, merged.priority, merged.contactId ?? null, merged.companyId ?? null,
        merged.leadId ?? null, merged.dealId ?? null, merged.assignedTo ?? null, now, id, ctx.organizationId,
      ),
    auditStmt(db, ctx.organizationId, ctx.userId, "activity.updated", "activity", id, { status: merged.status }),
  ]);
  return { id, status: merged.status, completedAt };
}

export async function deleteActivity(db: D1Database, ctx: AuthContext, id: string) {
  const existing = await db
    .prepare("SELECT assigned_to AS assignedTo, created_by AS createdBy, subject FROM activities WHERE id = ? AND organization_id = ? AND deleted_at IS NULL")
    .bind(id, ctx.organizationId)
    .first<{ assignedTo: string | null; createdBy: string | null; subject: string }>();
  if (!existing) throw notFound("Activity not found.");
  requireModifyRecord(ctx, existing.assignedTo ?? existing.createdBy);
  const now = new Date().toISOString();
  await db.batch([
    db.prepare("UPDATE activities SET deleted_at = ?, updated_at = ? WHERE id = ? AND organization_id = ?").bind(now, now, id, ctx.organizationId),
    auditStmt(db, ctx.organizationId, ctx.userId, "activity.deleted", "activity", id, { subject: existing.subject }),
  ]);
}
