import { authedRoute, readJson } from "@/lib/api/route";
import { changeRoleSchema } from "@/lib/validations";
import { changeMemberRole, removeMember } from "@/features/team/service";

export const PATCH = authedRoute<{ userId: string }>(
  async ({ req, db, ctx, params }) => {
    const { role } = changeRoleSchema.parse(await readJson(req));
    await changeMemberRole(db, ctx, params.userId, role);
    return { updated: true };
  },
  { permission: "team:manage" },
);

export const DELETE = authedRoute<{ userId: string }>(
  async ({ db, ctx, params }) => {
    await removeMember(db, ctx, params.userId);
    return { removed: true };
  },
  { permission: "team:manage" },
);
