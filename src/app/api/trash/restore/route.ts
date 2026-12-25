import { authedRoute, readJson } from "@/lib/api/route";
import { trashActionSchema } from "@/lib/validations";
import { restoreTrashItem } from "@/features/trash/service";

export const POST = authedRoute(
  async ({ req, db, ctx }) => {
    const { entity, id } = trashActionSchema.parse(await readJson(req));
    await restoreTrashItem(db, ctx, entity, id);
    return { restored: true };
  },
  { permission: "records:delete_any" },
);
