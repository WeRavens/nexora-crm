import { sessionRoute } from "@/lib/api/route";
import { revokeOtherSessions } from "@/lib/auth/session";

export const POST = sessionRoute(async ({ db, state }) => {
  const count = await revokeOtherSessions(db, state.identity.userId, state.identity.sessionId);
  return { revokedCount: count };
});
