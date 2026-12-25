import { sessionRoute, readJson } from "@/lib/api/route";
import { changePasswordSchema } from "@/lib/validations";
import { changePassword } from "@/features/auth/service";

export const POST = sessionRoute(async ({ req, db, state }) => {
  const input = changePasswordSchema.parse(await readJson(req));
  await changePassword(db, state.identity.userId, state.identity.sessionId, input.currentPassword, input.newPassword);
  return { changed: true };
});
