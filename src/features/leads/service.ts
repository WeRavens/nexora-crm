import { newId } from "@/lib/auth/crypto";
import { auditStmt, notifyStmt } from "@/lib/audit/logger";
import { badRequest, conflict, forbidden, notFound } from "@/lib/errors/app-error";
import { canAssignTo, requireModifyRecord } from "@/lib/permissions/rbac";
import { likePattern } from "@/lib/utils";
import { dispatchWebhookEvent } from "@/lib/webhooks/dispatcher";
import type { AuthContext, Paged } from "@/types";

export interface LeadInput {
  title: string;
  contactName?: string | null;
  contactEmail?: string | null;
  companyName?: string | null;
  source: string;
  status: string;
  score: number;
  estimatedValue: number;
  currency: string;
  ownerId?: string | null;
  companyId?: string | null;
  contactId?: string | null;
  tags?: string;
}

const SORT_COLS: Record<string, string> = {
  title: "l.title",
  score: "l.score",
  value: "l.estimated_value_cents",
  status: "l.status",
  createdAt: "l.created_at",
};

export async function listLeads(
  db: D1Database,
  ctx: AuthContext,
  opts: { q?: string; status?: string; source?: string; ownerId?: string; sort?: string; dir?: string; page: number; pageSize: number },
): Promise<Paged<Record<string, unknown>>> {
  const where: string[] = ["l.organization_id = ?", "l.deleted_at IS NULL"];
  const args: unknown[] = [ctx.organizationId];
  if (ctx.role === "sales_rep" && ctx.repVisibility === "own") {
    where.push("l.owner_id = ?");
    args.push(ctx.userId);
  }
  if (opts.q) {
    where.push("(l.title LIKE ? ESCAPE '\\' OR l.contact_name LIKE ? ESCAPE '\\' OR l.contact_email LIKE ? ESCAPE '\\' OR l.company_name LIKE ? ESCAPE '\\' OR l.tags LIKE ? ESCAPE '\\')");
    const p = likePattern(opts.q);
    args.push(p, p, p, p, p);
  }
  if (opts.status) {
    where.push("l.status = ?");
    args.push(opts.status);
  }
  if (opts.source) {
    where.push("l.source = ?");
    args.push(opts.source);
  }
  if (opts.ownerId) {
    where.push("l.owner_id = ?");
    args.push(opts.ownerId);
  }
  const whereSql = where.join(" AND ");
  const sortCol = SORT_COLS[opts.sort ?? ""] ?? "l.created_at";
  const sortDir = opts.dir === "asc" ? "ASC" : "DESC";
  const offset = (opts.page - 1) * opts.pageSize;

  const [countRow, list] = await Promise.all([
    db.prepare(`SELECT COUNT(*) AS total FROM leads l WHERE ${whereSql}`).bind(...args).first<{ total: number }>(),
    db
      .prepare(
        `SELECT l.id, l.title, l.contact_name AS contactName, l.contact_email AS contactEmail, l.company_name AS companyName,
                l.source, l.status, l.score, l.estimated_value_cents AS estimatedValueCents, l.currency, l.tags,
                l.owner_id AS ownerId, p.full_name AS ownerName, l.company_id AS companyId, l.contact_id AS contactId,
                l.converted_deal_id AS convertedDealId, l.converted_at AS convertedAt,
                l.created_at AS createdAt, l.updated_at AS updatedAt
           FROM leads l LEFT JOIN profiles p ON p.id = l.owner_id
          WHERE ${whereSql}
          ORDER BY ${sortCol} ${sortDir}
          LIMIT ? OFFSET ?`,
      )
      .bind(...args, opts.pageSize, offset)
      .all(),
  ]);
  return { items: list.results, total: countRow?.total ?? 0, page: opts.page, pageSize: opts.pageSize };
}

export async function getLeadById(db: D1Database, ctx: AuthContext, id: string) {
  const lead = await db
    .prepare(
      `SELECT l.id, l.title, l.contact_name AS contactName, l.contact_email AS contactEmail, l.company_name AS companyName,
              l.source, l.status, l.score, l.estimated_value_cents AS estimatedValueCents, l.currency, l.tags,
              l.owner_id AS ownerId, p.full_name AS ownerName, l.company_id AS companyId, l.contact_id AS contactId,
              l.converted_deal_id AS convertedDealId, l.converted_at AS convertedAt,
              l.created_at AS createdAt, l.updated_at AS updatedAt
         FROM leads l LEFT JOIN profiles p ON p.id = l.owner_id
        WHERE l.id = ? AND l.organization_id = ? AND l.deleted_at IS NULL`,
    )
    .bind(id, ctx.organizationId)
    .first<{ ownerId: string | null; [k: string]: unknown }>();
  if (!lead) throw notFound("Lead not found.");
  if (ctx.role === "sales_rep" && ctx.repVisibility === "own" && lead.ownerId !== ctx.userId) {
    throw notFound("Lead not found.");
  }

  const activities = await db
    .prepare(
      `SELECT a.id, a.type, a.subject, a.description, a.status, a.priority, a.due_at AS dueAt, a.created_at AS createdAt,
              p.full_name AS assigneeName
         FROM activities a LEFT JOIN profiles p ON p.id = a.assigned_to
        WHERE a.lead_id = ? AND a.organization_id = ? AND a.deleted_at IS NULL ORDER BY a.created_at DESC LIMIT 50`,
    )
    .bind(id, ctx.organizationId)
    .all();

  return { lead, activities: activities.results };
}

export async function createLead(db: D1Database, ctx: AuthContext, input: LeadInput) {
  const ownerId = input.ownerId ?? ctx.userId;
  if (!canAssignTo(ctx, ownerId)) throw forbidden("You can only assign leads to yourself.");
  if (ownerId) {
    const m = await db.prepare("SELECT 1 FROM memberships WHERE user_id = ? AND organization_id = ?").bind(ownerId, ctx.organizationId).first();
    if (!m) throw badRequest("Selected owner is not in this organization.");
  }
  const id = newId();
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT INTO leads (id, organization_id, company_id, contact_id, title, contact_name, contact_email, company_name,
                            source, status, score, estimated_value_cents, currency, tags, owner_id, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        id, ctx.organizationId, input.companyId ?? null, input.contactId ?? null, input.title,
        input.contactName ?? null, input.contactEmail ?? null, input.companyName ?? null,
        input.source, input.status, input.score, input.estimatedValue, input.currency,
        input.tags ?? "", ownerId, now, now,
      ),
    auditStmt(db, ctx.organizationId, ctx.userId, "lead.created", "lead", id, { title: input.title }),
    ...(ownerId && ownerId !== ctx.userId
      ? [notifyStmt(db, ctx.organizationId, ownerId, "New lead assigned", `${input.title} was assigned to you.`, "assignment")]
      : []),
  ]);
  await dispatchWebhookEvent(db, ctx.organizationId, "lead.created", { id, title: input.title, source: input.source, estimatedValueCents: input.estimatedValue });
  return { id };
}

export async function updateLead(db: D1Database, ctx: AuthContext, id: string, input: LeadInput) {
  const existing = await db
    .prepare("SELECT owner_id AS ownerId, status FROM leads WHERE id = ? AND organization_id = ? AND deleted_at IS NULL")
    .bind(id, ctx.organizationId)
    .first<{ ownerId: string | null; status: string }>();
  if (!existing) throw notFound("Lead not found.");
  requireModifyRecord(ctx, existing.ownerId);
  if (existing.status === "converted") throw badRequest("Converted leads cannot be edited.");

  const ownerId = input.ownerId === undefined ? existing.ownerId : input.ownerId;
  if (!canAssignTo(ctx, ownerId)) throw forbidden("You can only assign leads to yourself.");

  await db.batch([
    db
      .prepare(
        `UPDATE leads
            SET title = ?, contact_name = ?, contact_email = ?, company_name = ?, source = ?, status = ?,
                score = ?, estimated_value_cents = ?, currency = ?, tags = ?, owner_id = ?, updated_at = ?
          WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
      )
      .bind(
        input.title, input.contactName ?? null, input.contactEmail ?? null, input.companyName ?? null,
        input.source, input.status, input.score, input.estimatedValue, input.currency,
        input.tags ?? "", ownerId, new Date().toISOString(), id, ctx.organizationId,
      ),
    auditStmt(db, ctx.organizationId, ctx.userId, "lead.updated", "lead", id, { status: input.status }),
  ]);
  return { id };
}

export async function deleteLead(db: D1Database, ctx: AuthContext, id: string) {
  const existing = await db
    .prepare("SELECT owner_id AS ownerId, status, title FROM leads WHERE id = ? AND organization_id = ? AND deleted_at IS NULL")
    .bind(id, ctx.organizationId)
    .first<{ ownerId: string | null; status: string; title: string }>();
  if (!existing) throw notFound("Lead not found.");
  requireModifyRecord(ctx, existing.ownerId);
  if (existing.status === "converted") throw conflict("Converted leads are kept for deal history and cannot be deleted.");
  const now = new Date().toISOString();
  await db.batch([
    db.prepare("UPDATE leads SET deleted_at = ?, updated_at = ? WHERE id = ? AND organization_id = ?").bind(now, now, id, ctx.organizationId),
    auditStmt(db, ctx.organizationId, ctx.userId, "lead.deleted", "lead", id, { title: existing.title }),
  ]);
}

export async function convertLead(
  db: D1Database,
  ctx: AuthContext,
  leadId: string,
  input: {
    createCompany?: boolean;
    dealTitle?: string | null;
    amount?: number;
    pipelineId?: string | null;
    stageId?: string | null;
    ownerId?: string | null;
    expectedCloseDate?: string | null;
  },
) {
  const lead = await db
    .prepare(
      `SELECT id, title, contact_name AS contactName, contact_email AS contactEmail, company_name AS companyName,
              company_id AS companyId, contact_id AS contactId, source, status,
              estimated_value_cents AS estimatedValueCents, currency, owner_id AS ownerId,
              converted_deal_id AS convertedDealId
         FROM leads WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    )
    .bind(leadId, ctx.organizationId)
    .first<{
      id: string; title: string; contactName: string | null; contactEmail: string | null; companyName: string | null;
      companyId: string | null; contactId: string | null; source: string; status: string;
      estimatedValueCents: number; currency: string; ownerId: string | null; convertedDealId: string | null;
    }>();
  if (!lead) throw notFound("Lead not found.");
  requireModifyRecord(ctx, lead.ownerId);

  if (lead.status === "converted" && lead.convertedDealId) {
    return { dealId: lead.convertedDealId, contactId: lead.contactId, companyId: lead.companyId, alreadyConverted: true };
  }
  if (lead.status === "unqualified") {
    throw badRequest("Unqualified leads cannot be converted. Qualify the lead first.");
  }

  let pipelineId = input.pipelineId ?? null;
  if (!pipelineId) {
    const def = await db
      .prepare("SELECT id FROM pipelines WHERE organization_id = ? ORDER BY is_default DESC, created_at ASC LIMIT 1")
      .bind(ctx.organizationId)
      .first<{ id: string }>();
    if (!def) throw badRequest("No pipeline found for this organization.");
    pipelineId = def.id;
  }
  let stageId = input.stageId ?? null;
  let stageType: string;
  if (stageId) {
    const st = await db
      .prepare("SELECT id, stage_type AS stageType FROM pipeline_stages WHERE id = ? AND pipeline_id = ? AND organization_id = ?")
      .bind(stageId, pipelineId, ctx.organizationId)
      .first<{ id: string; stageType: string }>();
    if (!st) throw badRequest("Selected stage does not belong to this pipeline.");
    stageType = st.stageType;
  } else {
    const st = await db
      .prepare("SELECT id, stage_type AS stageType FROM pipeline_stages WHERE pipeline_id = ? AND organization_id = ? AND stage_type = 'open' ORDER BY position ASC LIMIT 1")
      .bind(pipelineId, ctx.organizationId)
      .first<{ id: string; stageType: string }>();
    if (!st) throw badRequest("Selected pipeline has no open stage.");
    stageId = st.id;
    stageType = st.stageType;
  }

  const ownerId = input.ownerId ?? lead.ownerId ?? ctx.userId;
  if (!canAssignTo(ctx, ownerId)) throw forbidden("You can only assign converted deals to yourself.");

  const now = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [];

  let companyId = lead.companyId;
  if (!companyId && input.createCompany !== false && lead.companyName) {
    const existingCo = await db
      .prepare("SELECT id FROM companies WHERE organization_id = ? AND lower(name) = lower(?) AND deleted_at IS NULL LIMIT 1")
      .bind(ctx.organizationId, lead.companyName)
      .first<{ id: string }>();
    if (existingCo) {
      companyId = existingCo.id;
    } else {
      companyId = newId();
      stmts.push(
        db
          .prepare("INSERT INTO companies (id, organization_id, name, created_at, updated_at) VALUES (?,?,?,?,?)")
          .bind(companyId, ctx.organizationId, lead.companyName, now, now),
      );
    }
  }

  let contactId = lead.contactId;
  if (!contactId && lead.contactEmail) {
    const existingCt = await db
      .prepare("SELECT id FROM contacts WHERE organization_id = ? AND lower(email) = lower(?) AND deleted_at IS NULL LIMIT 1")
      .bind(ctx.organizationId, lead.contactEmail)
      .first<{ id: string }>();
    if (existingCt) contactId = existingCt.id;
  }
  if (!contactId) {
    contactId = newId();
    const parts = (lead.contactName ?? lead.title).trim().split(/\s+/);
    const firstName = parts[0]?.slice(0, 80) || "Lead";
    const lastName = parts.slice(1).join(" ").slice(0, 80) || "Contact";
    stmts.push(
      db
        .prepare(
          `INSERT INTO contacts (id, organization_id, company_id, first_name, last_name, email, source, owner_id, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)`,
        )
        .bind(contactId, ctx.organizationId, companyId ?? null, firstName, lastName, lead.contactEmail ?? null, lead.source, ownerId, now, now),
    );
  }

  const dealId = newId();
  const dealTitle = input.dealTitle || lead.title;
  const amountCents = input.amount ?? lead.estimatedValueCents;
  const dealStatus = stageType === "won" ? "won" : stageType === "lost" ? "lost" : "open";
  stmts.push(
    db
      .prepare(
        `INSERT INTO deals (id, organization_id, pipeline_id, stage_id, company_id, contact_id, lead_id, title,
                            amount_cents, currency, expected_close_date, status, owner_id, created_at, updated_at, closed_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        dealId, ctx.organizationId, pipelineId, stageId, companyId ?? null, contactId, lead.id,
        dealTitle, amountCents, lead.currency, input.expectedCloseDate ?? null, dealStatus,
        ownerId, now, now, dealStatus === "open" ? null : now,
      ),
    db
      .prepare(
        `UPDATE leads SET status = 'converted', company_id = ?, contact_id = ?, converted_deal_id = ?, converted_at = ?, updated_at = ?
          WHERE id = ? AND organization_id = ?`,
      )
      .bind(companyId ?? null, contactId, dealId, now, now, lead.id, ctx.organizationId),
    auditStmt(db, ctx.organizationId, ctx.userId, "lead.converted", "lead", lead.id, { dealId, contactId, companyId }),
    notifyStmt(db, ctx.organizationId, ownerId, "Lead converted to deal", `"${dealTitle}" was created from a converted lead.`, "success"),
  );

  await db.batch(stmts);
  await dispatchWebhookEvent(db, ctx.organizationId, "lead.converted", { leadId: lead.id, dealId, contactId, companyId, dealTitle, amountCents });
  return { dealId, contactId, companyId, alreadyConverted: false };
}
