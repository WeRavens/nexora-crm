import { newId } from "@/lib/auth/crypto";
import { auditStmt } from "@/lib/audit/logger";
import { conflict, notFound } from "@/lib/errors/app-error";
import { likePattern } from "@/lib/utils";
import type { AuthContext, Paged } from "@/types";

export interface CompanyRow {
  id: string;
  name: string;
  website: string | null;
  industry: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  description: string | null;
  tags: string;
  contactCount: number;
  dealCount: number;
  openValueCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyInput {
  name: string;
  website?: string | null;
  industry?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  description?: string | null;
  tags?: string;
}

const SORT_COLS: Record<string, string> = {
  name: "c.name",
  industry: "c.industry",
  country: "c.country",
  createdAt: "c.created_at",
};

export async function listCompanies(
  db: D1Database,
  ctx: AuthContext,
  opts: { q?: string; industry?: string; country?: string; sort?: string; dir?: string; page: number; pageSize: number },
): Promise<Paged<CompanyRow>> {
  const where: string[] = ["c.organization_id = ?", "c.deleted_at IS NULL"];
  const args: unknown[] = [ctx.organizationId];
  if (opts.q) {
    where.push("(c.name LIKE ? ESCAPE '\\' OR c.industry LIKE ? ESCAPE '\\' OR c.city LIKE ? ESCAPE '\\' OR c.country LIKE ? ESCAPE '\\' OR c.tags LIKE ? ESCAPE '\\')");
    const p = likePattern(opts.q);
    args.push(p, p, p, p, p);
  }
  if (opts.industry) {
    where.push("c.industry = ?");
    args.push(opts.industry);
  }
  if (opts.country) {
    where.push("c.country = ?");
    args.push(opts.country);
  }
  const whereSql = where.join(" AND ");
  const sortCol = SORT_COLS[opts.sort ?? ""] ?? "c.name";
  const sortDir = opts.dir === "desc" ? "DESC" : "ASC";
  const offset = (opts.page - 1) * opts.pageSize;

  const [countRow, list] = await Promise.all([
    db.prepare(`SELECT COUNT(*) AS total FROM companies c WHERE ${whereSql}`).bind(...args).first<{ total: number }>(),
    db
      .prepare(
        `SELECT c.id, c.name, c.website, c.industry, c.phone, c.address, c.city, c.country, c.description, c.tags,
                c.created_at AS createdAt, c.updated_at AS updatedAt,
                (SELECT COUNT(*) FROM contacts ct WHERE ct.company_id = c.id AND ct.organization_id = c.organization_id AND ct.deleted_at IS NULL) AS contactCount,
                (SELECT COUNT(*) FROM deals d WHERE d.company_id = c.id AND d.organization_id = c.organization_id AND d.deleted_at IS NULL) AS dealCount,
                (SELECT COALESCE(SUM(d.amount_cents),0) FROM deals d WHERE d.company_id = c.id AND d.organization_id = c.organization_id AND d.status = 'open' AND d.deleted_at IS NULL) AS openValueCents
           FROM companies c
          WHERE ${whereSql}
          ORDER BY ${sortCol} ${sortDir}
          LIMIT ? OFFSET ?`,
      )
      .bind(...args, opts.pageSize, offset)
      .all<CompanyRow>(),
  ]);

  return { items: list.results, total: countRow?.total ?? 0, page: opts.page, pageSize: opts.pageSize };
}

export async function getCompanyById(db: D1Database, ctx: AuthContext, id: string) {
  const company = await db
    .prepare(
      `SELECT id, name, website, industry, phone, address, city, country, description, tags,
              created_at AS createdAt, updated_at AS updatedAt
         FROM companies WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    )
    .bind(id, ctx.organizationId)
    .first();
  if (!company) throw notFound("Company not found.");

  const [contacts, deals, activities] = await Promise.all([
    db
      .prepare(
        `SELECT id, first_name AS firstName, last_name AS lastName, email, phone, job_title AS jobTitle
           FROM contacts WHERE company_id = ? AND organization_id = ? AND deleted_at IS NULL ORDER BY last_name ASC, first_name ASC`,
      )
      .bind(id, ctx.organizationId)
      .all(),
    db
      .prepare(
        `SELECT d.id, d.title, d.amount_cents AS amountCents, d.currency, d.status, d.expected_close_date AS expectedCloseDate,
                s.name AS stageName, p.full_name AS ownerName
           FROM deals d
           JOIN pipeline_stages s ON s.id = d.stage_id
           LEFT JOIN profiles p ON p.id = d.owner_id
          WHERE d.company_id = ? AND d.organization_id = ? AND d.deleted_at IS NULL
          ORDER BY d.created_at DESC`,
      )
      .bind(id, ctx.organizationId)
      .all(),
    db
      .prepare(
        `SELECT a.id, a.type, a.subject, a.description, a.status, a.priority, a.due_at AS dueAt, a.created_at AS createdAt,
                p.full_name AS assigneeName
           FROM activities a LEFT JOIN profiles p ON p.id = a.assigned_to
          WHERE a.company_id = ? AND a.organization_id = ? AND a.deleted_at IS NULL
          ORDER BY a.created_at DESC LIMIT 50`,
      )
      .bind(id, ctx.organizationId)
      .all(),
  ]);

  return { company, contacts: contacts.results, deals: deals.results, activities: activities.results };
}

export async function createCompany(db: D1Database, ctx: AuthContext, input: CompanyInput) {
  const id = newId();
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT INTO companies (id, organization_id, name, website, industry, phone, address, city, country, description, tags, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        id, ctx.organizationId, input.name, input.website ?? null, input.industry ?? null,
        input.phone ?? null, input.address ?? null, input.city ?? null, input.country ?? null,
        input.description ?? null, input.tags ?? "", now, now,
      ),
    auditStmt(db, ctx.organizationId, ctx.userId, "company.created", "company", id, { name: input.name }),
  ]);
  return { id };
}

export async function updateCompany(db: D1Database, ctx: AuthContext, id: string, input: CompanyInput) {
  const exists = await db
    .prepare("SELECT id FROM companies WHERE id = ? AND organization_id = ? AND deleted_at IS NULL")
    .bind(id, ctx.organizationId)
    .first();
  if (!exists) throw notFound("Company not found.");
  await db.batch([
    db
      .prepare(
        `UPDATE companies
            SET name = ?, website = ?, industry = ?, phone = ?, address = ?, city = ?, country = ?, description = ?, tags = ?, updated_at = ?
          WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
      )
      .bind(
        input.name, input.website ?? null, input.industry ?? null, input.phone ?? null,
        input.address ?? null, input.city ?? null, input.country ?? null, input.description ?? null,
        input.tags ?? "", new Date().toISOString(), id, ctx.organizationId,
      ),
    auditStmt(db, ctx.organizationId, ctx.userId, "company.updated", "company", id, { name: input.name }),
  ]);
  return { id };
}

export async function deleteCompany(db: D1Database, ctx: AuthContext, id: string) {
  const exists = await db
    .prepare("SELECT name FROM companies WHERE id = ? AND organization_id = ? AND deleted_at IS NULL")
    .bind(id, ctx.organizationId)
    .first<{ name: string }>();
  if (!exists) throw notFound("Company not found.");

  const deps = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM contacts WHERE company_id = ? AND organization_id = ? AND deleted_at IS NULL) AS contacts,
         (SELECT COUNT(*) FROM deals WHERE company_id = ? AND organization_id = ? AND deleted_at IS NULL) AS deals,
         (SELECT COUNT(*) FROM leads WHERE company_id = ? AND organization_id = ? AND deleted_at IS NULL) AS leads`,
    )
    .bind(id, ctx.organizationId, id, ctx.organizationId, id, ctx.organizationId)
    .first<{ contacts: number; deals: number; leads: number }>();

  const total = (deps?.contacts ?? 0) + (deps?.deals ?? 0) + (deps?.leads ?? 0);
  if (total > 0) {
    throw conflict(
      `Cannot delete "${exists.name}" while it has ${deps?.contacts ?? 0} contact(s), ${deps?.deals ?? 0} deal(s), and ${deps?.leads ?? 0} lead(s). Reassign or remove them first.`,
    );
  }
  const now = new Date().toISOString();
  await db.batch([
    db.prepare("UPDATE companies SET deleted_at = ?, updated_at = ? WHERE id = ? AND organization_id = ?").bind(now, now, id, ctx.organizationId),
    auditStmt(db, ctx.organizationId, ctx.userId, "company.deleted", "company", id, { name: exists.name }),
  ]);
}
