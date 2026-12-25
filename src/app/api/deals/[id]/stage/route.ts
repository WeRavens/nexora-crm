import { authedRoute, readJson } from "@/lib/api/route";
import { moveDealSchema } from "@/lib/validations";
import { moveDealStage } from "@/features/deals/service";

export const PATCH = authedRoute<{ id: string }>(async ({ req, db, ctx, params }) => {
  const { stageId, lostReason } = moveDealSchema.parse(await readJson(req));
  return moveDealStage(db, ctx, params.id, stageId, lostReason);
});
