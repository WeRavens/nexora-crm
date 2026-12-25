import { sessionRoute } from "@/lib/api/route";
import { revokeSessionById } from "@/lib/auth/session";

export const DELETE = sessionRoute<{ id: string }>(async ({ db, params, state }) => {
  await revokeSessionById(db, state.identity.userId, params.id);
  return { revoked: true };
});
