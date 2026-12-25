import { computeKpis } from "./kpi";
import { toCsv } from "@/lib/utils/csv";
import { SOURCE_LABELS, type AuthContext, type LeadSource } from "@/types";

export function rangeToCutoff(range: string | null): string | null {
  const days = range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : range === "12m" ? 365 : null;
  return days ? new Date(Date.now() - days * 86400_000).toISOString() : null;
}

export async function getDashboardData(db: D1Database, ctx: AuthContext, range: string | null) {
  const cutoff = rangeToCutoff(range);
  const dealDateCond = cutoff ? "AND d.created_at >= ?" : "";
  const leadDateCond = cutoff ? "AND l.created_at >= ?" : "";
  const dealArgs = cutoff ? [ctx.organizationId, cutoff] : [ctx.organizationId];
  const leadArgs = cutoff ? [ctx.organizationId, cutoff] : [ctx.organizationId];

  const [dealsRaw, leadsRaw, byStage, bySource, repPerf, recentActivities, upcomingTasks, recentDeals, lostReasons] = await Promise.all([
    db
      .prepare(
        `SELECT d.amount_cents AS amountCents, d.status, s.probability, d.created_at AS createdAt, d.closed_at AS closedAt
           FROM deals d JOIN pipeline_stages s ON s.id = d.stage_id
          WHERE d.organization_id = ? AND d.deleted_at IS NULL ${dealDateCond}`,
      )
      .bind(...dealArgs)
      .all<{ amountCents: number; status: "open" | "won" | "lost"; probability: number; createdAt: string; closedAt: string | null }>(),
    db
      .prepare(`SELECT l.status FROM leads l WHERE l.organization_id = ? AND l.deleted_at IS NULL ${leadDateCond}`)
      .bind(...leadArgs)
      .all<{ status: "new" | "contacted" | "qualified" | "unqualified" | "converted" }>(),
    db
      .prepare(
        `SELECT s.name AS stage, s.position, s.stage_type AS stageType,
                COUNT(d.id) AS count, COALESCE(SUM(d.amount_cents),0) AS valueCents
           FROM pipeline_stages s
           JOIN pipelines pl ON pl.id = s.pipeline_id AND pl.is_default = 1
           LEFT JOIN deals d ON d.stage_id = s.id AND d.organization_id = s.organization_id AND d.deleted_at IS NULL ${cutoff ? "AND d.created_at >= ?" : ""}
          WHERE s.organization_id = ?
          GROUP BY s.id, s.name, s.position, s.stage_type
          ORDER BY s.position ASC`,
      )
      .bind(...(cutoff ? [cutoff, ctx.organizationId] : [ctx.organizationId]))
      .all<{ stage: string; position: number; stageType: string; count: number; valueCents: number }>(),
    db
      .prepare(
        `SELECT l.source, COUNT(*) AS count,
                SUM(CASE WHEN l.status = 'converted' THEN 1 ELSE 0 END) AS converted
           FROM leads l WHERE l.organization_id = ? AND l.deleted_at IS NULL ${leadDateCond}
          GROUP BY l.source ORDER BY count DESC`,
      )
      .bind(...leadArgs)
      .all<{ source: string; count: number; converted: number }>(),
    db
      .prepare(
        `SELECT p.id AS userId, p.full_name AS name, m.role,
                COUNT(CASE WHEN d.status = 'won' THEN 1 END) AS wonDeals,
                COUNT(CASE WHEN d.status = 'open' THEN 1 END) AS openDeals,
                COALESCE(SUM(CASE WHEN d.status = 'won' THEN d.amount_cents ELSE 0 END),0) AS revenueCents
           FROM memberships m
           JOIN profiles p ON p.id = m.user_id
           LEFT JOIN deals d ON d.owner_id = m.user_id AND d.organization_id = m.organization_id AND d.deleted_at IS NULL ${cutoff ? "AND d.created_at >= ?" : ""}
          WHERE m.organization_id = ?
          GROUP BY p.id, p.full_name, m.role
          ORDER BY revenueCents DESC, wonDeals DESC`,
      )
      .bind(...(cutoff ? [cutoff, ctx.organizationId] : [ctx.organizationId]))
      .all<{ userId: string; name: string; role: string; wonDeals: number; openDeals: number; revenueCents: number }>(),
    db
      .prepare(
        `SELECT a.id, a.type, a.subject, a.status, a.priority, a.due_at AS dueAt, a.created_at AS createdAt,
                p.full_name AS assigneeName
           FROM activities a LEFT JOIN profiles p ON p.id = a.assigned_to
          WHERE a.organization_id = ? AND a.deleted_at IS NULL ORDER BY a.created_at DESC LIMIT 8`,
      )
      .bind(ctx.organizationId)
      .all(),
    db
      .prepare(
        `SELECT a.id, a.type, a.subject, a.priority, a.due_at AS dueAt, p.full_name AS assigneeName
           FROM activities a LEFT JOIN profiles p ON p.id = a.assigned_to
          WHERE a.organization_id = ? AND a.deleted_at IS NULL AND a.status = 'open' AND a.due_at IS NOT NULL
          ORDER BY a.due_at ASC LIMIT 8`,
      )
      .bind(ctx.organizationId)
      .all(),
    db
      .prepare(
        `SELECT d.id, d.title, d.amount_cents AS amountCents, d.currency, d.status,
                s.name AS stageName, co.name AS companyName, p.full_name AS ownerName, d.created_at AS createdAt
           FROM deals d
           JOIN pipeline_stages s ON s.id = d.stage_id
           LEFT JOIN companies co ON co.id = d.company_id
           LEFT JOIN profiles p ON p.id = d.owner_id
          WHERE d.organization_id = ? AND d.deleted_at IS NULL ORDER BY d.created_at DESC LIMIT 6`,
      )
      .bind(ctx.organizationId)
      .all(),
    db
      .prepare(
        `SELECT COALESCE(NULLIF(trim(d.lost_reason), ''), 'Unspecified') AS reason, COUNT(*) AS count, COALESCE(SUM(d.amount_cents),0) AS valueCents
           FROM deals d
          WHERE d.organization_id = ? AND d.deleted_at IS NULL AND d.status = 'lost' ${dealDateCond}
          GROUP BY reason ORDER BY count DESC`,
      )
      .bind(...dealArgs)
      .all<{ reason: string; count: number; valueCents: number }>(),
  ]);

  const monthlyRows = await db
    .prepare(
      `SELECT substr(COALESCE(d.closed_at, d.created_at), 1, 7) AS month,
              COALESCE(SUM(CASE WHEN d.status = 'won' THEN d.amount_cents ELSE 0 END), 0) AS revenueCents,
              COUNT(CASE WHEN d.status = 'won' THEN 1 END) AS wonCount,
              COUNT(CASE WHEN d.status = 'lost' THEN 1 END) AS lostCount
         FROM deals d
        WHERE d.organization_id = ? AND d.deleted_at IS NULL AND d.status IN ('won','lost') ${cutoff ? "AND COALESCE(d.closed_at, d.created_at) >= ?" : ""}
        GROUP BY month ORDER BY month ASC`,
    )
    .bind(...dealArgs)
    .all<{ month: string; revenueCents: number; wonCount: number; lostCount: number }>();

  const kpis = computeKpis(dealsRaw.results, leadsRaw.results);

  return {
    currency: ctx.defaultCurrency || "USD",
    kpis,
    revenueOverTime: monthlyRows.results.map((r) => ({
      month: r.month,
      revenue: Math.round(r.revenueCents / 100),
      won: r.wonCount,
      lost: r.lostCount,
    })),
    dealsByStage: byStage.results.map((r) => ({
      stage: r.stage,
      count: r.count,
      value: Math.round(r.valueCents / 100),
      stageType: r.stageType,
    })),
    leadsBySource: bySource.results.map((r) => ({
      source: SOURCE_LABELS[r.source as LeadSource] ?? r.source,
      rawSource: r.source,
      count: r.count,
      converted: r.converted,
      conversionRate: r.count > 0 ? Math.round((r.converted / r.count) * 1000) / 10 : 0,
    })),
    repPerformance: repPerf.results.map((r) => ({
      ...r,
      revenue: Math.round(r.revenueCents / 100),
    })),
    lostReasons: lostReasons.results,
    recentActivities: recentActivities.results,
    upcomingTasks: upcomingTasks.results,
    recentDeals: recentDeals.results,
  };
}

export async function exportCsv(db: D1Database, ctx: AuthContext, type: string, range: string | null): Promise<{ filename: string; csv: string }> {
  const cutoff = rangeToCutoff(range);
  if (type === "leads") {
    const { results } = await db
      .prepare(
        `SELECT l.title, l.contact_name AS contactName, l.contact_email AS contactEmail, l.company_name AS companyName,
                l.source, l.status, l.score, l.estimated_value_cents AS valueCents, l.currency, l.tags, p.full_name AS owner, l.created_at AS createdAt
           FROM leads l LEFT JOIN profiles p ON p.id = l.owner_id
          WHERE l.organization_id = ? AND l.deleted_at IS NULL ${cutoff ? "AND l.created_at >= ?" : ""}
          ORDER BY l.created_at DESC`,
      )
      .bind(...(cutoff ? [ctx.organizationId, cutoff] : [ctx.organizationId]))
      .all<Record<string, unknown>>();
    return {
      filename: "nexora-leads.csv",
      csv: toCsv(
        ["Title", "Contact", "Email", "Company", "Source", "Status", "Score", "Estimated Value", "Currency", "Tags", "Owner", "Created At"],
        results.map((r) => [
          r.title, r.contactName, r.contactEmail, r.companyName, r.source, r.status, r.score,
          (Number(r.valueCents ?? 0) / 100).toFixed(2), r.currency, r.tags, r.owner, r.createdAt,
        ]),
      ),
    };
  }
  if (type === "reps") {
    const dash = await getDashboardData(db, ctx, range);
    return {
      filename: "nexora-team-performance.csv",
      csv: toCsv(
        ["Member", "Role", "Won Deals", "Open Deals", `Revenue (${ctx.defaultCurrency})`],
        dash.repPerformance.map((r) => [r.name, r.role, r.wonDeals, r.openDeals, (r.revenueCents / 100).toFixed(2)]),
      ),
    };
  }
  const { results } = await db
    .prepare(
      `SELECT d.title, co.name AS company, s.name AS stage, d.status, d.amount_cents AS amountCents,
              d.currency, d.lost_reason AS lostReason, d.tags, d.expected_close_date AS closeDate, p.full_name AS owner, d.created_at AS createdAt, d.closed_at AS closedAt
         FROM deals d
         JOIN pipeline_stages s ON s.id = d.stage_id
         LEFT JOIN companies co ON co.id = d.company_id
         LEFT JOIN profiles p ON p.id = d.owner_id
        WHERE d.organization_id = ? AND d.deleted_at IS NULL ${cutoff ? "AND d.created_at >= ?" : ""}
        ORDER BY d.created_at DESC`,
    )
    .bind(...(cutoff ? [ctx.organizationId, cutoff] : [ctx.organizationId]))
    .all<Record<string, unknown>>();
  return {
    filename: "nexora-deals.csv",
    csv: toCsv(
      ["Title", "Company", "Stage", "Status", "Amount", "Currency", "Lost Reason", "Tags", "Expected Close", "Owner", "Created At", "Closed At"],
      results.map((r) => [
        r.title, r.company, r.stage, r.status, (Number(r.amountCents ?? 0) / 100).toFixed(2),
        r.currency, r.lostReason, r.tags, r.closeDate, r.owner, r.createdAt, r.closedAt,
      ]),
    ),
  };
}
