import { newId, randomToken } from "@/lib/auth/crypto";
import { auditStmt, notifyStmt } from "@/lib/audit/logger";
import { notFound } from "@/lib/errors/app-error";
import { deliverWebhook, dispatchWebhookEvent } from "@/lib/webhooks/dispatcher";
import type { AuthContext } from "@/types";

export async function listWebhooks(db: D1Database, ctx: AuthContext) {
  const { results } = await db
    .prepare(
      `SELECT id, name, url, events, enabled, last_status AS lastStatus, last_triggered_at AS lastTriggeredAt, created_at AS createdAt
         FROM webhooks WHERE organization_id = ? ORDER BY created_at DESC`,
    )
    .bind(ctx.organizationId)
    .all<Record<string, unknown>>();
  return results.map((w) => ({
    ...w,
    enabled: w.enabled === 1,
    events: String(w.events ?? "").split(",").filter(Boolean),
  }));
}

export async function createWebhook(
  db: D1Database,
  ctx: AuthContext,
  input: { name: string; url: string; events: string[] },
) {
  const id = newId();
  const secret = `whsec_${randomToken().slice(0, 32)}`;
  await db.batch([
    db
      .prepare("INSERT INTO webhooks (id, organization_id, name, url, secret, events, enabled) VALUES (?,?,?,?,?,?,1)")
      .bind(id, ctx.organizationId, input.name, input.url, secret, input.events.join(",")),
    auditStmt(db, ctx.organizationId, ctx.userId, "webhook.created", "webhook", id, { name: input.name, events: input.events }),
  ]);
  return { id, secret };
}

export async function deleteWebhook(db: D1Database, ctx: AuthContext, id: string) {
  const res = await db.prepare("DELETE FROM webhooks WHERE id = ? AND organization_id = ?").bind(id, ctx.organizationId).run();
  if (!res.meta.changes) throw notFound("Webhook not found.");
  await auditStmt(db, ctx.organizationId, ctx.userId, "webhook.deleted", "webhook", id).run();
}

export async function testWebhook(db: D1Database, ctx: AuthContext, id: string) {
  const hook = await db
    .prepare("SELECT id, url, secret, name FROM webhooks WHERE id = ? AND organization_id = ?")
    .bind(id, ctx.organizationId)
    .first<{ id: string; url: string; secret: string; name: string }>();
  if (!hook) throw notFound("Webhook not found.");
  const status = await deliverWebhook(db, hook, "webhook.test", {
    organizationId: ctx.organizationId,
    organizationName: ctx.organizationName,
    webhookName: hook.name,
  });
  return { status };
}

export async function getPublicFormInfo(db: D1Database, token: string) {
  const row = await db
    .prepare("SELECT name, lead_capture_enabled AS enabled FROM organizations WHERE lead_capture_token = ?")
    .bind(token)
    .first<{ name: string; enabled: number }>();
  if (!row || row.enabled !== 1) throw notFound("This lead capture form is unavailable.");
  return { organizationName: row.name };
}

export async function submitPublicLead(
  db: D1Database,
  token: string,
  input: { name: string; email: string; company: string | null; title: string; estimatedValue: number },
) {
  const org = await db
    .prepare("SELECT id, name, default_currency AS currency, lead_capture_enabled AS enabled FROM organizations WHERE lead_capture_token = ?")
    .bind(token)
    .first<{ id: string; name: string; currency: string; enabled: number }>();
  if (!org || org.enabled !== 1) throw notFound("This lead capture form is unavailable.");

  const owner = await db
    .prepare("SELECT user_id AS userId FROM memberships WHERE organization_id = ? AND role = 'owner' ORDER BY joined_at ASC LIMIT 1")
    .bind(org.id)
    .first<{ userId: string }>();

  const id = newId();
  const now = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO leads (id, organization_id, title, contact_name, contact_email, company_name, source, status, score,
                            estimated_value_cents, currency, tags, owner_id, created_at, updated_at)
         VALUES (?,?,?,?,?,?,'website','new',50,?,?, 'web-form', ?,?,?)`,
      )
      .bind(id, org.id, input.title, input.name, input.email, input.company, input.estimatedValue, org.currency || "USD", owner?.userId ?? null, now, now),
    auditStmt(db, org.id, null, "lead.captured_public", "lead", id, { title: input.title, email: input.email }),
  ];
  if (owner?.userId) {
    stmts.push(notifyStmt(db, org.id, owner.userId, "New web form lead", `${input.name} submitted "${input.title}".`, "assignment"));
  }
  await db.batch(stmts);
  await dispatchWebhookEvent(db, org.id, "lead.created", { id, title: input.title, name: input.name, email: input.email, company: input.company, source: "website" });
  return { id };
}
