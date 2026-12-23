import { authedRoute, readJson } from "@/lib/api/route";
import { activitySchema } from "@/lib/validations";
import { deleteActivity, updateActivity } from "@/features/activities/service";

export const PATCH = authedRoute<{ id: string }>(async ({ req, db, ctx, params }) => {
  const input = activitySchema.partial().parse(await readJson(req));
  return updateActivity(db, ctx, params.id, input);
});

export const DELETE = authedRoute<{ id: string }>(async ({ db, ctx, params }) => {
  await deleteActivity(db, ctx, params.id);
  return { deleted: true };
});
