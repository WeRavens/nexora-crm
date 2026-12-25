import { authedRoute, readJson } from "@/lib/api/route";
import { bulkActionSchema } from "@/lib/validations";
import { runBulkAction } from "@/features/import-bulk/service";

export const POST = authedRoute(async ({ req, db, ctx }) => {
  const input = bulkActionSchema.parse(await readJson(req));
  return runBulkAction(db, ctx, input);
});
