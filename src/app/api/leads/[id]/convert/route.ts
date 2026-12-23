import { authedRoute, readJson } from "@/lib/api/route";
import { convertLeadSchema } from "@/lib/validations";
import { convertLead } from "@/features/leads/service";

export const POST = authedRoute<{ id: string }>(async ({ req, db, ctx, params }) => {
  const input = convertLeadSchema.parse(await readJson(req));
  return convertLead(db, ctx, params.id, input);
});
