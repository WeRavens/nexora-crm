import { newId } from "@/lib/auth/crypto";
import { auditStmt } from "@/lib/audit/logger";
import { badRequest, conflict, forbidden, notFound } from "@/lib/errors/app-error";
import { canAssignTo, requireModifyRecord } from "@/lib/permissions/rbac";
import { likePattern } from "@/lib/utils";
import type { AuthContext, Paged } from "@/types";

export interface ContactInput {
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  jobTitle?: string | null;
  source?: string | null;
  notes?: string | null;
  companyId?: string | null;
  ownerId?: string | null;
  tags?: string;
}

const SORT_COLS: Record<string, string> = {
  name: "ct.last_name",
  email: "ct.email",
  company: "co.name",
  createdAt: "ct.created_at",
};

async function validateRefs(db: D1Database, ctx: AuthContext, companyId?: string | null, ownerId?: string | null) {
  if (companyId) {
    const c = await db
      .prepare("SELECT 1 FROM companies WHERE id = ? AND organization_id = ? AND deleted_at IS NULL")
      .bind(companyId, ctx.organizationId)
      .first();
    if (!c) throw badRequest("Selected company does not belong to this organization.", { companyId: "Invalid company" });
  }
  if (ownerId) {
    if (!canAssignTo(ctx, ownerId)) throw forbidden("You can only assign records to yourself.");
    const m = await db
      .prepare("SELECT 1 FROM memberships WHERE user_id = ? AND organization_id = ?")
      .bind(ownerId, ctx.organizationId)
      .first();
    if (!m) throw badRequest("Selected owner is not a member of this organization.", { ownerId: "Invalid owner" });
  }
}

export async function listContacts(
  db: D1Database,
  ctx: AuthContext,
  opts: { q?: string; companyId?: string; ownerId?: string; source?: string; sort?: string; dir?: string; page: number; pageSize: number },
): Promise<Paged<Record<string, unknown>>> {
  const where: string[] = ["ct.organization_id = ?", "ct.deleted_at IS NULL"];
  const args: unknown[] = [ctx.organizationId];
  if (ctx.role === "sales_rep" && ctx.repVisibility === "own") {
    where.push("ct.owner_id = ?");
    args.push(ctx.userId);
  }
  if (opts.q) {
    where.push("(ct.first_name LIKE ? ESCAPE '\\' OR ct.last_name LIKE ? ESCAPE '\\' OR ct.email LIKE ? ESCAPE '\\' OR ct.job_title LIKE ? ESCAPE '\\' OR co.name LIKE ? ESCAPE '\\' OR ct.tags LIKE ? ESCAPE '\\')");
    const p = likePattern(opts.q);
    args.push(p, p, p, p, p, p);
  }
  if (opts.companyId) {
    where.push("ct.company_id = ?");
    args.push(opts.companyId);
  }
  if (opts.ownerId) {
    where.push("ct.owner_id = ?");
    args.push(opts.ownerId);
  }
  if (opts.source) {
    where.push("ct.source = ?");
    args.push(opts.source);
  }
  const whereSql = where.join(" AND ");
  const sortCol = SORT_COLS[opts.sort ?? ""] ?? "ct.created_at";
  const sortDir = opts.dir === "asc" ? "ASC" : "DESC";
  const offset = (opts.page - 1) * opts.pageSize;

  const [countRow, list] = await Promise.all([
    db
      .prepare(`SELECT COUNT(*) AS total FROM contacts ct LEFT JOIN companies co ON co.id = ct.company_id WHERE ${whereSql}`)
      .bind(...args)
      .first<{ total: number }>(),
    db
      .prepare(
        `SELECT ct.id, ct.first_name AS firstName, ct.last_name AS lastName, ct.email, ct.phone,
                ct.job_title AS jobTitle, ct.source, ct.notes, ct.tags, ct.company_id AS companyId,
                co.name AS companyName, ct.owner_id AS ownerId, p.full_name AS ownerName,
                ct.created_at AS createdAt, ct.updated_at AS updatedAt
           FROM contacts ct
           LEFT JOIN companies co ON co.id = ct.company_id
           LEFT JOIN profiles p ON p.id = ct.owner_id
          WHERE ${whereSql}
          ORDER BY ${sortCol} ${sortDir}
          LIMIT ? OFFSET ?`,
      )
      .bind(...args, opts.pageSize, offset)
      .all(),
  ]);
  return { items: list.results, total: countRow?.total ?? 0, page: opts.page, pageSize: opts.pageSize };
}

export async function getContactById(db: D1Database, ctx: AuthContext, id: string) {
  const contact = await db
    .prepare(
      `SELECT ct.id, ct.first_name AS firstName, ct.last_name AS lastName, ct.email, ct.phone,
              ct.job_title AS jobTitle, ct.source, ct.notes, ct.tags, ct.company_id AS companyId,
              co.name AS companyName, ct.owner_id AS ownerId, p.full_name AS ownerName,
              ct.created_at AS createdAt, ct.updated_at AS updatedAt
         FROM contacts ct
         LEFT JOIN companies co ON co.id = ct.company_id
         LEFT JOIN profiles p ON p.id = ct.owner_id
        WHERE ct.id = ? AND ct.organization_id = ? AND ct.deleted_at IS NULL`,
    )
    .bind(id, ctx.organizationId)
    .first<{ ownerId: string | null; [k: string]: unknown }>();
  if (!contact) throw notFound("Contact not found.");
  if (ctx.role === "sales_rep" && ctx.repVisibility === "own" && contact.ownerId !== ctx.userId) {
    throw notFound("Contact not found.");
  }

  const [deals, leads, activities] = await Promise.all([
    db
      .prepare(
        `SELECT d.id, d.title, d.amount_cents AS amountCents, d.currency, d.status, s.name AS stageName
           FROM deals d JOIN pipeline_stages s ON s.id = d.stage_id
          WHERE d.contact_id = ? AND d.organization_id = ? AND d.deleted_at IS NULL ORDER BY d.created_at DESC`,
      )
      .bind(id, ctx.organizationId)
      .all(),
    db
      .prepare(
        `SELECT id, title, status, source, score, estimated_value_cents AS estimatedValueCents, currency
           FROM leads WHERE contact_id = ? AND organization_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`,
      )
      .bind(id, ctx.organizationId)
      .all(),
    db
      .prepare(
        `SELECT a.id, a.type, a.subject, a.description, a.status, a.priority, a.due_at AS dueAt, a.created_at AS createdAt,
                p.full_name AS assigneeName
           FROM activities a LEFT JOIN profiles p ON p.id = a.assigned_to
          WHERE a.contact_id = ? AND a.organization_id = ? AND a.deleted_at IS NULL ORDER BY a.created_at DESC LIMIT 50`,
      )
      .bind(id, ctx.organizationId)
      .all(),
  ]);

  return { contact, deals: deals.results, leads: leads.results, activities: activities.results };
}

export async function createContact(db: D1Database, ctx: AuthContext, input: ContactInput) {
  const ownerId = input.ownerId ?? ctx.userId;
  await validateRefs(db, ctx, input.companyId, ownerId);
  if (input.email) {
    const dup = await db
      .prepare("SELECT 1 FROM contacts WHERE organization_id = ? AND lower(email) = lower(?) AND deleted_at IS NULL")
      .bind(ctx.organizationId, input.email)
      .first();
    if (dup) throw conflict("A contact with this email already exists in your organization.", { email: "Duplicate email" });
  }
  const id = newId();
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT INTO contacts (id, organization_id, company_id, first_name, last_name, email, phone, job_title, source, notes, tags, owner_id, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        id, ctx.organizationId, input.companyId ?? null, input.firstName, input.lastName,
        input.email ?? null, input.phone ?? null, input.jobTitle ?? null, input.source ?? null,
        input.notes ?? null, input.tags ?? "", ownerId, now, now,
      ),
    auditStmt(db, ctx.organizationId, ctx.userId, "contact.created", "contact", id, { name: `${input.firstName} ${input.lastName}` }),
  ]);
  return { id };
}

export async function updateContact(db: D1Database, ctx: AuthContext, id: string, input: ContactInput) {
  const existing = await db
    .prepare("SELECT owner_id AS ownerId FROM contacts WHERE id = ? AND organization_id = ? AND deleted_at IS NULL")
    .bind(id, ctx.organizationId)
    .first<{ ownerId: string | null }>();
  if (!existing) throw notFound("Contact not found.");
  requireModifyRecord(ctx, existing.ownerId);

  const ownerId = input.ownerId === undefined ? existing.ownerId : input.ownerId;
  await validateRefs(db, ctx, input.companyId, ownerId);
  if (input.email) {
    const dup = await db
      .prepare("SELECT 1 FROM contacts WHERE organization_id = ? AND lower(email) = lower(?) AND id <> ? AND deleted_at IS NULL")
      .bind(ctx.organizationId, input.email, id)
      .first();
    if (dup) throw conflict("Another contact with this email already exists.", { email: "Duplicate email" });
  }
  await db.batch([
    db
      .prepare(
        `UPDATE contacts
            SET company_id = ?, first_name = ?, last_name = ?, email = ?, phone = ?, job_title = ?, source = ?, notes = ?, tags = ?, owner_id = ?, updated_at = ?
          WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
      )
      .bind(
        input.companyId ?? null, input.firstName, input.lastName, input.email ?? null,
        input.phone ?? null, input.jobTitle ?? null, input.source ?? null, input.notes ?? null,
        input.tags ?? "", ownerId, new Date().toISOString(), id, ctx.organizationId,
      ),
    auditStmt(db, ctx.organizationId, ctx.userId, "contact.updated", "contact", id),
  ]);
  return { id };
}

export async function deleteContact(db: D1Database, ctx: AuthContext, id: string) {
  const existing = await db
    .prepare("SELECT owner_id AS ownerId, first_name AS firstName, last_name AS lastName FROM contacts WHERE id = ? AND organization_id = ? AND deleted_at IS NULL")
    .bind(id, ctx.organizationId)
    .first<{ ownerId: string | null; firstName: string; lastName: string }>();
  if (!existing) throw notFound("Contact not found.");
  requireModifyRecord(ctx, existing.ownerId);

  const deps = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM deals WHERE contact_id = ? AND organization_id = ? AND deleted_at IS NULL) AS deals,
         (SELECT COUNT(*) FROM leads WHERE contact_id = ? AND organization_id = ? AND deleted_at IS NULL) AS leads`,
    )
    .bind(id, ctx.organizationId, id, ctx.organizationId)
    .first<{ deals: number; leads: number }>();
  if ((deps?.deals ?? 0) + (deps?.leads ?? 0) > 0) {
    throw conflict(`Cannot delete this contact while linked to ${deps?.deals ?? 0} deal(s) and ${deps?.leads ?? 0} lead(s).`);
  }
  const now = new Date().toISOString();
  await db.batch([
    db.prepare("UPDATE contacts SET deleted_at = ?, updated_at = ? WHERE id = ? AND organization_id = ?").bind(now, now, id, ctx.organizationId),
    auditStmt(db, ctx.organizationId, ctx.userId, "contact.deleted", "contact", id, { name: `${existing.firstName} ${existing.lastName}` }),
  ]);
}
