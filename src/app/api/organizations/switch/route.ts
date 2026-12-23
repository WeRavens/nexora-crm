import { sessionRoute, readJson } from "@/lib/api/route";
import { switchOrgSchema } from "@/lib/validations";
import { switchOrganization } from "@/lib/auth/session";

export const POST = sessionRoute(async ({ req, db, state }) => {
  const input = switchOrgSchema.parse(await readJson(req));
  await switchOrganization(db, state.identity, input.organizationId);
  return { organizationId: input.organizationId };
});
