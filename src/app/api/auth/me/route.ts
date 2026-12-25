import { sessionRoute } from "@/lib/api/route";
import { listMemberships } from "@/lib/auth/session";

export const GET = sessionRoute(async ({ db, state }) => {
  const memberships = await listMemberships(db, state.identity.userId);
  let unreadCount = 0;
  if (state.ctx) {
    const row = await db
      .prepare("SELECT COUNT(*) AS c FROM notifications WHERE organization_id = ? AND user_id = ? AND read_at IS NULL")
      .bind(state.ctx.organizationId, state.ctx.userId)
      .first<{ c: number }>();
    unreadCount = row?.c ?? 0;
  }
  return {
    user: { id: state.identity.userId, email: state.identity.email, fullName: state.identity.fullName },
    activeOrganization: state.ctx
      ? {
          id: state.ctx.organizationId,
          name: state.ctx.organizationName,
          role: state.ctx.role,
          defaultCurrency: state.ctx.defaultCurrency,
          repVisibility: state.ctx.repVisibility,
        }
      : null,
    memberships,
    unreadCount,
  };
});
