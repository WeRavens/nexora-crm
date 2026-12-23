import { authedRoute, readJson } from "@/lib/api/route";
import { dealSchema } from "@/lib/validations";
import { deleteDeal, getDealById, updateDeal } from "@/features/deals/service";

export const GET = authedRoute<{ id: string }>(async ({ db, ctx, params }) => getDealById(db, ctx, params.id));

export const PATCH = authedRoute<{ id: string }>(async ({ req, db, ctx, params }) => {
  const input = dealSchema.parse(await readJson(req));
  return updateDeal(db, ctx, params.id, input);
});

export const DELETE = authedRoute<{ id: string }>(async ({ db, ctx, params }) => {
  await deleteDeal(db, ctx, params.id);
  return { deleted: true };
});
