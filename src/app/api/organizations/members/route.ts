import { authedRoute } from "@/lib/api/route";

/** Lightweight member list for owner/assignee dropdowns across CRM forms. */
export const GET = authedRoute(async ({ db, ctx }) => {
  const { results } = await db
    .prepare(
      `SELECT m.user_id AS userId, p.full_name AS fullName, m.role
         FROM memberships m JOIN profiles p ON p.id = m.user_id
        WHERE m.organization_id = ?
        ORDER BY p.full_name ASC`,
    )
    .bind(ctx.organizationId)
    .all<{ userId: string; fullName: string; role: string }>();
  return results;
});
