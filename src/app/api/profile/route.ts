import { sessionRoute, readJson } from "@/lib/api/route";
import { profileSchema } from "@/lib/validations";
import { updateProfile } from "@/features/notifications/service";

export const PATCH = sessionRoute(async ({ req, db, state }) => {
  // .strict() on profileSchema explicitly rejects any unexpected fields like `role`.
  const input = profileSchema.parse(await readJson(req));
  await updateProfile(db, state.identity.userId, input);
  return { updated: true };
});
