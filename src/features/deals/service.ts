import { newId } from "@/lib/auth/crypto";
import { auditStmt, notifyStmt } from "@/lib/audit/logger";
import { badRequest, forbidden, notFound } from "@/lib/errors/app-error";
import { canAssignTo, requireModifyRecord } from "@/lib/permissions/rbac";
import { weightedCents } from "@/lib/utils/currency";
import { likePattern } from "@/lib/utils";
import { dispatchWebhookEvent } from "@/lib/webhooks/dispatcher";
import type { AuthContext, Paged } from "@/types";

export interface DealInput {
  title: string;
  description?: string | null;
  amount: number;
  currency: string;
  pipelineId: string;
  stageId: string;
  companyId?: string | null;
  contactId?: string | null;
  ownerId?: string | null;
  expectedCloseDate?: string | null;
  lostReason?: string | null;
  tags?: string;
}

const SORT_COLS: Record<string, string> = {
  title: "d.title",
  amount: "d.amount_cents",
  expectedCloseDate: "d.expected_close_date",
  status: "d.status",
  createdAt: "d.created_at",
};

async function validateStage(db: D1Database, ctx: AuthContext, pipelineId: string, stageId: string) {
  const stage = await db
    .prepare(
      `SELECT id, name, probability, stage_type AS stageType
         FROM pipeline_stages WHERE id = ? AND pipeline_id = ? AND organization_id = ?`,
    )
    .bind(stageId, pipelineId, ctx.organizationId)
    .first<{ id: string; name: string; probability: number; stageType: "open" | "won" | "lost" }>();
  if (!stage) throw badRequest("Selected stage does not belong to this pipeline and organization.", { stageId: "Invalid stage" });
  return stage;
}

async function validateDealRefs(
  db: D1Database,
  ctx: AuthContext,
  companyId?: string | null,
  contactId?: string | null,
  ownerId?: string | null,
) {
  if (companyId) {
    const c = await db.prepare("SELECT 1 FROM companies WHERE id = ? AND organization_id = ? AND deleted_at IS NULL").bind(companyId, ctx.organizationId).first();
    if (!c) throw badRequest("Selected company does not belong to this organization.");
  }
  if (contactId) {
    const c = await db.prepare("SELECT 1 FROM contacts WHERE id = ? AND organization_id = ? AND deleted_at IS NULL").bind(contactId, ctx.organizationId).first();
    if (!c) throw badRequest("Selected contact does not belong to this organization.");
  }
  if (ownerId) {
    if (!canAssignTo(ctx, ownerId)) throw forbidden("You can only assign deals to yourself.");
    const m = await db.prepare("SELECT 1 FROM memberships WHERE user_id = ? AND organization_id = ?").bind(ownerId, ctx.organizationId).first();
    if (!m) throw badRequest("Selected owner is not a member of this organization.");
  }
}

export async function listDeals(
  db: D1Database,
  ctx: AuthContext,
  opts: {
    q?: string;
    status?: string;
    pipelineId?: string;
    stageId?: string;
    ownerId?: string;
    sort?: string;
    dir?: string;
    page: number;
    pageSize: number;
  },
): Promise<Paged<Record<string, unknown>>> {
  const where: string[] = ["d.organization_id = ?", "d.deleted_at IS NULL"];
  const args: unknown[] = [ctx.organizationId];
  if (ctx.role === "sales_rep" && ctx.repVisibility === "own") {
    where.push("d.owner_id = ?");
    args.push(ctx.userId);
  }
  if (opts.q) {
    where.push("(d.title LIKE ? ESCAPE '\\' OR co.name LIKE ? ESCAPE '\\' OR ct.first_name LIKE ? ESCAPE '\\' OR ct.last_name LIKE ? ESCAPE '\\' OR d.tags LIKE ? ESCAPE '\\')");
    const p = likePattern(opts.q);
    args.push(p, p, p, p, p);
  }
  if (opts.status) {
    where.push("d.status = ?");
    args.push(opts.status);
  }
  if (opts.pipelineId) {
    where.push("d.pipeline_id = ?");
    args.push(opts.pipelineId);
  }
  if (opts.stageId) {
    where.push("d.stage_id = ?");
    args.push(opts.stageId);
  }
  if (opts.ownerId) {
    where.push("d.owner_id = ?");
    args.push(opts.ownerId);
  }
  const whereSql = where.join(" AND ");
  const sortCol = SORT_COLS[opts.sort ?? ""] ?? "d.created_at";
  const sortDir = opts.dir === "asc" ? "ASC" : "DESC";
  const offset = (opts.page - 1) * opts.pageSize;

  const [countRow, list] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS total FROM deals d
           LEFT JOIN companies co ON co.id = d.company_id
           LEFT JOIN contacts ct ON ct.id = d.contact_id
          WHERE ${whereSql}`,
      )
      .bind(...args)
      .first<{ total: number }>(),
    db
      .prepare(
        `SELECT d.id, d.title, d.description, d.amount_cents AS amountCents, d.currency, d.status,
                d.lost_reason AS lostReason, d.tags,
                d.expected_close_date AS expectedCloseDate, d.pipeline_id AS pipelineId, d.stage_id AS stageId,
                s.name AS stageName, s.probability AS probability, s.stage_type AS stageType,
                pl.name AS pipelineName, d.company_id AS companyId, co.name AS companyName,
                d.contact_id AS contactId, (COALESCE(ct.first_name,'') || ' ' || COALESCE(ct.last_name,'')) AS contactName,
                d.owner_id AS ownerId, p.full_name AS ownerName, d.closed_at AS closedAt,
                d.created_at AS createdAt, d.updated_at AS updatedAt
           FROM deals d
           JOIN pipeline_stages s ON s.id = d.stage_id
           JOIN pipelines pl ON pl.id = d.pipeline_id
           LEFT JOIN companies co ON co.id = d.company_id
           LEFT JOIN contacts ct ON ct.id = d.contact_id
           LEFT JOIN profiles p ON p.id = d.owner_id
          WHERE ${whereSql}
          ORDER BY ${sortCol} ${sortDir}
          LIMIT ? OFFSET ?`,
      )
      .bind(...args, opts.pageSize, offset)
      .all(),
  ]);

  return { items: list.results, total: countRow?.total ?? 0, page: opts.page, pageSize: opts.pageSize };
}

export async function getBoardData(
  db: D1Database,
  ctx: AuthContext,
  opts: { pipelineId?: string; ownerId?: string; q?: string; closeFrom?: string; closeTo?: string },
) {
  const pipelines = await db
    .prepare("SELECT id, name, is_default AS isDefault FROM pipelines WHERE organization_id = ? ORDER BY is_default DESC, created_at ASC")
    .bind(ctx.organizationId)
    .all<{ id: string; name: string; isDefault: number }>();

  const activePipeline = pipelines.results.find((p) => p.id === opts.pipelineId) ?? pipelines.results[0];
  if (!activePipeline) {
    return { pipelines: [], activePipeline: null, stages: [], deals: [], summary: { openCount: 0, openValueCents: 0, weightedValueCents: 0, wonValueCents: 0 } };
  }

  const stages = await db
    .prepare(
      `SELECT id, name, position, probability, stage_type AS stageType
         FROM pipeline_stages WHERE pipeline_id = ? AND organization_id = ? ORDER BY position ASC`,
    )
    .bind(activePipeline.id, ctx.organizationId)
    .all<{ id: string; name: string; position: number; probability: number; stageType: "open" | "won" | "lost" }>();

  const where: string[] = ["d.organization_id = ?", "d.pipeline_id = ?", "d.deleted_at IS NULL"];
  const args: unknown[] = [ctx.organizationId, activePipeline.id];
  if (ctx.role === "sales_rep" && ctx.repVisibility === "own") {
    where.push("d.owner_id = ?");
    args.push(ctx.userId);
  }
  if (opts.ownerId) {
    where.push("d.owner_id = ?");
    args.push(opts.ownerId);
  }
  if (opts.q) {
    where.push("(d.title LIKE ? ESCAPE '\\' OR co.name LIKE ? ESCAPE '\\' OR d.tags LIKE ? ESCAPE '\\')");
    const p = likePattern(opts.q);
    args.push(p, p, p);
  }
  if (opts.closeFrom) {
    where.push("d.expected_close_date >= ?");
    args.push(opts.closeFrom);
  }
  if (opts.closeTo) {
    where.push("d.expected_close_date <= ?");
    args.push(opts.closeTo);
  }

  const dealsRes = await db
    .prepare(
      `SELECT d.id, d.title, d.amount_cents AS amountCents, d.currency, d.status, d.lost_reason AS lostReason, d.tags,
              d.expected_close_date AS expectedCloseDate, d.stage_id AS stageId,
              d.company_id AS companyId, co.name AS companyName,
              d.owner_id AS ownerId, p.full_name AS ownerName
         FROM deals d
         LEFT JOIN companies co ON co.id = d.company_id
         LEFT JOIN profiles p ON p.id = d.owner_id
        WHERE ${where.join(" AND ")}
        ORDER BY d.updated_at DESC`,
    )
    .bind(...args)
    .all<{
      id: string; title: string; amountCents: number; currency: string; status: string;
      lostReason: string | null; tags: string;
      expectedCloseDate: string | null; stageId: string; companyId: string | null;
      companyName: string | null; ownerId: string | null; ownerName: string | null;
    }>();

  const stageProb = new Map(stages.results.map((s) => [s.id, s]));
  let openCount = 0;
  let openValueCents = 0;
  let weightedValueCents = 0;
  let wonValueCents = 0;
  for (const d of dealsRes.results) {
    const s = stageProb.get(d.stageId);
    if (d.status === "open") {
      openCount++;
      openValueCents += d.amountCents;
      weightedValueCents += weightedCents(d.amountCents, s?.probability ?? 0);
    } else if (d.status === "won") {
      wonValueCents += d.amountCents;
    }
  }

  return {
    pipelines: pipelines.results.map((p) => ({ id: p.id, name: p.name, isDefault: p.isDefault === 1 })),
    activePipeline: { id: activePipeline.id, name: activePipeline.name },
    stages: stages.results,
    deals: dealsRes.results,
    summary: { openCount, openValueCents, weightedValueCents, wonValueCents },
  };
}

export async function getDealById(db: D1Database, ctx: AuthContext, id: string) {
  const deal = await db
    .prepare(
      `SELECT d.id, d.title, d.description, d.amount_cents AS amountCents, d.currency, d.status,
              d.lost_reason AS lostReason, d.tags,
              d.expected_close_date AS expectedCloseDate, d.pipeline_id AS pipelineId, pl.name AS pipelineName,
              d.stage_id AS stageId, s.name AS stageName, s.probability AS probability, s.stage_type AS stageType,
              d.company_id AS companyId, co.name AS companyName,
              d.contact_id AS contactId, (COALESCE(ct.first_name,'') || ' ' || COALESCE(ct.last_name,'')) AS contactName,
              d.lead_id AS leadId, d.owner_id AS ownerId, p.full_name AS ownerName,
              d.closed_at AS closedAt, d.created_at AS createdAt, d.updated_at AS updatedAt
         FROM deals d
         JOIN pipelines pl ON pl.id = d.pipeline_id
         JOIN pipeline_stages s ON s.id = d.stage_id
         LEFT JOIN companies co ON co.id = d.company_id
         LEFT JOIN contacts ct ON ct.id = d.contact_id
         LEFT JOIN profiles p ON p.id = d.owner_id
        WHERE d.id = ? AND d.organization_id = ? AND d.deleted_at IS NULL`,
    )
    .bind(id, ctx.organizationId)
    .first<{ pipelineId: string; ownerId: string | null; [k: string]: unknown }>();
  if (!deal) throw notFound("Deal not found.");
  if (ctx.role === "sales_rep" && ctx.repVisibility === "own" && deal.ownerId !== ctx.userId) {
    throw notFound("Deal not found.");
  }

  const [stages, activities] = await Promise.all([
    db
      .prepare(
        `SELECT id, name, position, probability, stage_type AS stageType
           FROM pipeline_stages WHERE pipeline_id = ? AND organization_id = ? ORDER BY position ASC`,
      )
      .bind(deal.pipelineId, ctx.organizationId)
      .all(),
    db
      .prepare(
        `SELECT a.id, a.type, a.subject, a.description, a.status, a.priority, a.due_at AS dueAt, a.created_at AS createdAt,
                p.full_name AS assigneeName
           FROM activities a LEFT JOIN profiles p ON p.id = a.assigned_to
          WHERE a.deal_id = ? AND a.organization_id = ? AND a.deleted_at IS NULL ORDER BY a.created_at DESC LIMIT 50`,
      )
      .bind(id, ctx.organizationId)
      .all(),
  ]);

  return { deal, stages: stages.results, activities: activities.results };
}

export async function createDeal(db: D1Database, ctx: AuthContext, input: DealInput) {
  const stage = await validateStage(db, ctx, input.pipelineId, input.stageId);
  const ownerId = input.ownerId ?? ctx.userId;
  await validateDealRefs(db, ctx, input.companyId, input.contactId, ownerId);

  const id = newId();
  const now = new Date().toISOString();
  const status = stage.stageType === "won" ? "won" : stage.stageType === "lost" ? "lost" : "open";
  await db.batch([
    db
      .prepare(
        `INSERT INTO deals (id, organization_id, pipeline_id, stage_id, company_id, contact_id, title, description,
                            amount_cents, currency, expected_close_date, status, lost_reason, tags, owner_id, created_at, updated_at, closed_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        id, ctx.organizationId, input.pipelineId, input.stageId, input.companyId ?? null, input.contactId ?? null,
        input.title, input.description ?? null, input.amount, input.currency, input.expectedCloseDate ?? null,
        status, status === "lost" ? input.lostReason ?? null : null, input.tags ?? "",
        ownerId, now, now, status === "open" ? null : now,
      ),
    auditStmt(db, ctx.organizationId, ctx.userId, "deal.created", "deal", id, { title: input.title, amountCents: input.amount }),
  ]);
  return { id };
}

export async function updateDeal(db: D1Database, ctx: AuthContext, id: string, input: DealInput) {
  const existing = await db
    .prepare("SELECT owner_id AS ownerId, status, closed_at AS closedAt FROM deals WHERE id = ? AND organization_id = ? AND deleted_at IS NULL")
    .bind(id, ctx.organizationId)
    .first<{ ownerId: string | null; status: string; closedAt: string | null }>();
  if (!existing) throw notFound("Deal not found.");
  requireModifyRecord(ctx, existing.ownerId);

  const stage = await validateStage(db, ctx, input.pipelineId, input.stageId);
  const ownerId = input.ownerId === undefined ? existing.ownerId : input.ownerId;
  await validateDealRefs(db, ctx, input.companyId, input.contactId, ownerId);

  const status = stage.stageType === "won" ? "won" : stage.stageType === "lost" ? "lost" : "open";
  const now = new Date().toISOString();
  const closedAt = status === "open" ? null : existing.closedAt ?? now;
  await db.batch([
    db
      .prepare(
        `UPDATE deals
            SET pipeline_id = ?, stage_id = ?, company_id = ?, contact_id = ?, title = ?, description = ?,
                amount_cents = ?, currency = ?, expected_close_date = ?, status = ?, lost_reason = ?, tags = ?,
                owner_id = ?, updated_at = ?, closed_at = ?
          WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
      )
      .bind(
        input.pipelineId, input.stageId, input.companyId ?? null, input.contactId ?? null,
        input.title, input.description ?? null, input.amount, input.currency, input.expectedCloseDate ?? null,
        status, status === "lost" ? input.lostReason ?? null : null, input.tags ?? "",
        ownerId, now, closedAt, id, ctx.organizationId,
      ),
    auditStmt(db, ctx.organizationId, ctx.userId, "deal.updated", "deal", id, { amountCents: input.amount, status }),
  ]);
  return { id, status };
}

export async function moveDealStage(
  db: D1Database,
  ctx: AuthContext,
  dealId: string,
  stageId: string,
  lostReason?: string | null,
) {
  const deal = await db
    .prepare(
      "SELECT id, title, amount_cents AS amountCents, currency, pipeline_id AS pipelineId, stage_id AS stageId, owner_id AS ownerId, status, closed_at AS closedAt FROM deals WHERE id = ? AND organization_id = ? AND deleted_at IS NULL",
    )
    .bind(dealId, ctx.organizationId)
    .first<{ id: string; title: string; amountCents: number; currency: string; pipelineId: string; stageId: string; ownerId: string | null; status: string; closedAt: string | null }>();
  if (!deal) throw notFound("Deal not found.");
  requireModifyRecord(ctx, deal.ownerId);

  const stage = await validateStage(db, ctx, deal.pipelineId, stageId);
  const status = stage.stageType === "won" ? "won" : stage.stageType === "lost" ? "lost" : "open";
  const now = new Date().toISOString();
  const closedAt = status === "open" ? null : deal.closedAt ?? now;
  const reasonToSave = status === "lost" ? lostReason ?? null : null;

  const stmts: D1PreparedStatement[] = [
    db
      .prepare("UPDATE deals SET stage_id = ?, status = ?, lost_reason = ?, closed_at = ?, updated_at = ? WHERE id = ? AND organization_id = ?")
      .bind(stage.id, status, reasonToSave, closedAt, now, dealId, ctx.organizationId),
    auditStmt(db, ctx.organizationId, ctx.userId, "deal.stage_moved", "deal", dealId, {
      fromStageId: deal.stageId,
      toStageId: stage.id,
      toStageName: stage.name,
      status,
      ...(reasonToSave ? { lostReason: reasonToSave } : {}),
    }),
  ];
  if (deal.ownerId && status !== deal.status && (status === "won" || status === "lost")) {
    stmts.push(
      notifyStmt(
        db,
        ctx.organizationId,
        deal.ownerId,
        status === "won" ? "Deal closed won" : "Deal marked lost",
        `"${deal.title}" moved to ${stage.name}.`,
        status === "won" ? "success" : "warning",
      ),
    );
  }
  await db.batch(stmts);
  await dispatchWebhookEvent(db, ctx.organizationId, "deal.stage_moved", {
    dealId,
    title: deal.title,
    stageName: stage.name,
    status,
    amountCents: deal.amountCents,
    currency: deal.currency,
  });
  if (status === "won" && deal.status !== "won") {
    await dispatchWebhookEvent(db, ctx.organizationId, "deal.won", { dealId, title: deal.title, amountCents: deal.amountCents, currency: deal.currency });
  }
  if (status === "lost" && deal.status !== "lost") {
    await dispatchWebhookEvent(db, ctx.organizationId, "deal.lost", { dealId, title: deal.title, lostReason: reasonToSave, amountCents: deal.amountCents });
  }
  return { id: dealId, stageId: stage.id, status, closedAt, lostReason: reasonToSave };
}

export async function deleteDeal(db: D1Database, ctx: AuthContext, id: string) {
  const existing = await db
    .prepare("SELECT owner_id AS ownerId, title FROM deals WHERE id = ? AND organization_id = ? AND deleted_at IS NULL")
    .bind(id, ctx.organizationId)
    .first<{ ownerId: string | null; title: string }>();
  if (!existing) throw notFound("Deal not found.");
  requireModifyRecord(ctx, existing.ownerId);
  const now = new Date().toISOString();
  await db.batch([
    db.prepare("UPDATE deals SET deleted_at = ?, updated_at = ? WHERE id = ? AND organization_id = ?").bind(now, now, id, ctx.organizationId),
    auditStmt(db, ctx.organizationId, ctx.userId, "deal.deleted", "deal", id, { title: existing.title }),
  ]);
}
