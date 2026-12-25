import { authedRoute } from "@/lib/api/route";
import { listTrash } from "@/features/trash/service";

export const GET = authedRoute(
  async ({ url, db, ctx }) => listTrash(db, ctx, url.searchParams.get("entity") || undefined),
  { permission: "records:delete_any" },
);
