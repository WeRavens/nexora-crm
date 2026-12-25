import { authedRoute, readJson } from "@/lib/api/route";
import { trashActionSchema } from "@/lib/validations";
import { purgeTrashItem } from "@/features/trash/service";

export const DELETE = authedRoute(
  async ({ req, db, ctx }) => {
    const { entity, id } = trashActionSchema.parse(await readJson(req));
    await purgeTrashItem(db, ctx, entity, id);
    return { purged: true };
  },
  { permission: "org:update" },
);
