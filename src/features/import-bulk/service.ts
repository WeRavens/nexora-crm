import { newId } from "@/lib/auth/crypto";
import { auditStmt } from "@/lib/audit/logger";
import { badRequest, forbidden } from "@/lib/errors/app-error";
import { canAssignTo } from "@/lib/permissions/rbac";
import { companySchema, contactSchema, leadSchema } from "@/lib/validations";
import type { AuthContext } from "@/types";

export interface ImportSummary {
  imported: number;
  skipped: number;
  errors: Array<{ row: number; message: string }>;
}

const MAX_IMPORT_ROWS = 500;

export async function importRecords(
  db: D1Database,
  ctx: AuthContext,
  entity: "companies" | "contacts" | "leads",
  rows: Record<string, string>[],
): Promise<ImportSummary> {
  if (!Array.isArray(rows) || rows.length === 0) throw badRequest("No rows provided for import.");
  if (rows.length > MAX_IMPORT_ROWS) throw badRequest(`Maximum ${MAX_IMPORT_ROWS} rows per import.`);

  const now = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [];
  const errors: Array<{ row: number; message: string }> = [];
  let skipped = 0;

  if (entity === "companies") {
    const existing = await db.prepare("SELECT lower(name) AS name FROM companies WHERE organization_id = ? AND deleted_at IS NULL").bind(ctx.organizationId).all<{ name: string }>();
    const seen = new Set(existing.results.map((r) => r.name));
    rows.forEach((raw, idx) => {
      const parsed = companySchema.safeParse(raw);
      if (!parsed.success) {
        errors.push({ row: idx + 1, message: parsed.error.issues[0]?.message ?? "Invalid row" });
        return;
      }
      const key = parsed.data.name.toLowerCase();
      if (seen.has(key)) {
        skipped++;
        return;
      }
      seen.add(key);
      stmts.push(
        db
          .prepare(
            "INSERT INTO companies (id, organization_id, name, website, industry, phone, city, country, description, tags, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
          )
          .bind(
            newId(), ctx.organizationId, parsed.data.name, parsed.data.website ?? null,
            parsed.data.industry ?? null, parsed.data.phone ?? null, parsed.data.city ?? null,
            parsed.data.country ?? null, parsed.data.description ?? null, parsed.data.tags ?? "", now, now,
          ),
      );
    });
  } else if (entity === "contacts") {
    const existing = await db
      .prepare("SELECT lower(email) AS email FROM contacts WHERE organization_id = ? AND email IS NOT NULL AND deleted_at IS NULL")
      .bind(ctx.organizationId)
      .all<{ email: string }>();
    const seenEmails = new Set(existing.results.map((r) => r.email));
    rows.forEach((raw, idx) => {
      const parsed = contactSchema.safeParse(raw);
      if (!parsed.success) {
        errors.push({ row: idx + 1, message: parsed.error.issues[0]?.message ?? "Invalid row" });
        return;
      }
      if (parsed.data.email) {
        const key = parsed.data.email.toLowerCase();
        if (seenEmails.has(key)) {
          skipped++;
          return;
        }
        seenEmails.add(key);
      }
      stmts.push(
        db
          .prepare(
            "INSERT INTO contacts (id, organization_id, first_name, last_name, email, phone, job_title, source, notes, tags, owner_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
          )
          .bind(
            newId(), ctx.organizationId, parsed.data.firstName, parsed.data.lastName,
            parsed.data.email ?? null, parsed.data.phone ?? null, parsed.data.jobTitle ?? null,
            parsed.data.source ?? "other", parsed.data.notes ?? null, parsed.data.tags ?? "", ctx.userId, now, now,
          ),
      );
    });
  } else {
    rows.forEach((raw, idx) => {
      const parsed = leadSchema.safeParse({
        ...raw,
        source: raw.source || "other",
        status: raw.status || "new",
        estimatedValue: raw.estimatedValue || 0,
        currency: raw.currency || ctx.defaultCurrency,
        score: raw.score || 0,
      });
      if (!parsed.success) {
        errors.push({ row: idx + 1, message: parsed.error.issues[0]?.message ?? "Invalid row" });
        return;
      }
      stmts.push(
        db
          .prepare(
            "INSERT INTO leads (id, organization_id, title, contact_name, contact_email, company_name, source, status, score, estimated_value_cents, currency, tags, owner_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          )
          .bind(
            newId(), ctx.organizationId, parsed.data.title, parsed.data.contactName ?? null,
            parsed.data.contactEmail ?? null, parsed.data.companyName ?? null, parsed.data.source,
            parsed.data.status, parsed.data.score, parsed.data.estimatedValue, parsed.data.currency,
            parsed.data.tags ?? "", ctx.userId, now, now,
          ),
      );
    });
  }

  // Batch in chunks of 50 to stay well within D1 batch limits.
  for (let i = 0; i < stmts.length; i += 50) {
    await db.batch(stmts.slice(i, i + 50));
  }
  await auditStmt(db, ctx.organizationId, ctx.userId, `${entity}.imported`, entity, null, {
    imported: stmts.length,
    skipped,
    errors: errors.length,
  }).run();

  return { imported: stmts.length, skipped, errors: errors.slice(0, 20) };
}

export async function runBulkAction(
  db: D1Database,
  ctx: AuthContext,
  input: { entity: "contacts" | "leads" | "deals"; ids: string[]; action: "delete" | "assign_owner" | "update_status" | "add_tag"; value?: string | null },
) {
  const now = new Date().toISOString();
  const placeholders = input.ids.map(() => "?").join(",");

  if (input.action === "delete") {
    if (ctx.role === "sales_rep") throw forbidden("Only managers and above can perform bulk deletion.");
    const res = await db
      .prepare(`UPDATE ${input.entity} SET deleted_at = ?, updated_at = ? WHERE organization_id = ? AND id IN (${placeholders}) AND deleted_at IS NULL`)
      .bind(now, now, ctx.organizationId, ...input.ids)
      .run();
    await auditStmt(db, ctx.organizationId, ctx.userId, `${input.entity}.bulk_deleted`, input.entity, null, { count: res.meta.changes }).run();
    return { affected: res.meta.changes ?? 0 };
  }

  if (input.action === "assign_owner") {
    const ownerId = input.value || null;
    if (ownerId) {
      if (!canAssignTo(ctx, ownerId)) throw forbidden("You can only assign records to yourself.");
      const member = await db.prepare("SELECT 1 FROM memberships WHERE user_id = ? AND organization_id = ?").bind(ownerId, ctx.organizationId).first();
      if (!member) throw badRequest("Selected owner is not a member of this organization.");
    }
    const res = await db
      .prepare(`UPDATE ${input.entity} SET owner_id = ?, updated_at = ? WHERE organization_id = ? AND id IN (${placeholders}) AND deleted_at IS NULL`)
      .bind(ownerId, now, ctx.organizationId, ...input.ids)
      .run();
    return { affected: res.meta.changes ?? 0 };
  }

  if (input.action === "update_status") {
    if (input.entity !== "leads") throw badRequest("Bulk status updates are supported for leads.");
    const allowed = ["new", "contacted", "qualified", "unqualified"];
    if (!input.value || !allowed.includes(input.value)) throw badRequest("Invalid lead status.");
    const res = await db
      .prepare(`UPDATE leads SET status = ?, updated_at = ? WHERE organization_id = ? AND id IN (${placeholders}) AND status <> 'converted' AND deleted_at IS NULL`)
      .bind(input.value, now, ctx.organizationId, ...input.ids)
      .run();
    return { affected: res.meta.changes ?? 0 };
  }

  if (input.action === "add_tag") {
    const tag = (input.value ?? "").trim().replace(/,/g, "");
    if (!tag) throw badRequest("Enter a tag name.");
    const res = await db
      .prepare(
        `UPDATE ${input.entity}
            SET tags = CASE WHEN tags = '' THEN ? ELSE tags || ', ' || ? END, updated_at = ?
          WHERE organization_id = ? AND id IN (${placeholders}) AND deleted_at IS NULL`,
      )
      .bind(tag, tag, now, ctx.organizationId, ...input.ids)
      .run();
    return { affected: res.meta.changes ?? 0 };
  }

  throw badRequest("Unsupported bulk action.");
}
