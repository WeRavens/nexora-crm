import { sessionRoute, readJson } from "@/lib/api/route";
import { createOrgSchema } from "@/lib/validations";
import { createOrganization } from "@/features/auth/service";
import { switchOrganization } from "@/lib/auth/session";
import { ok } from "@/lib/errors/app-error";

export const POST = sessionRoute(async ({ req, db, state }) => {
  const input = createOrgSchema.parse(await readJson(req));
  const res = await createOrganization(db, state.identity.userId, input);
  await switchOrganization(db, state.identity, res.organizationId);
  return ok(res, res.created ? 201 : 200);
});
