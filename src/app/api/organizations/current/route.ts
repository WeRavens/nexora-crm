import { authedRoute, readJson } from "@/lib/api/route";
import { deleteOrgSchema, updateOrgSchema } from "@/lib/validations";
import { deleteOrganization, getOrganization, updateOrganization } from "@/features/auth/service";

export const GET = authedRoute(async ({ db, ctx }) => getOrganization(db, ctx.organizationId));

export const PATCH = authedRoute(
  async ({ req, db, ctx }) => {
    const input = updateOrgSchema.parse(await readJson(req));
    const res = await updateOrganization(db, ctx, input);
    return { updated: true, ...res };
  },
  { permission: "org:update" },
);

export const DELETE = authedRoute(
  async ({ req, db, ctx }) => {
    const input = deleteOrgSchema.parse(await readJson(req));
    await deleteOrganization(db, ctx, input.confirmName);
    return { deleted: true };
  },
  { permission: "org:delete" },
);
