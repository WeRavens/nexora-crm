import { authedRoute, readJson } from "@/lib/api/route";
import { leadSchema } from "@/lib/validations";
import { deleteLead, getLeadById, updateLead } from "@/features/leads/service";

export const GET = authedRoute<{ id: string }>(async ({ db, ctx, params }) => getLeadById(db, ctx, params.id));

export const PATCH = authedRoute<{ id: string }>(async ({ req, db, ctx, params }) => {
  const input = leadSchema.parse(await readJson(req));
  return updateLead(db, ctx, params.id, input);
});

export const DELETE = authedRoute<{ id: string }>(async ({ db, ctx, params }) => {
  await deleteLead(db, ctx, params.id);
  return { deleted: true };
});
