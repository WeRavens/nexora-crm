import { sessionRoute } from "@/lib/api/route";
import { listUserSessions } from "@/lib/auth/session";

export const GET = sessionRoute(async ({ db, state }) => {
  return listUserSessions(db, state.identity.userId, state.identity.sessionId);
});
