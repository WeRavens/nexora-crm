import { authedRoute } from "@/lib/api/route";
import { setDefaultPipeline } from "@/features/pipelines/service";

export const POST = authedRoute<{ id: string }>(
  async ({ db, ctx, params }) => {
    await setDefaultPipeline(db, ctx, params.id);
    return { updated: true };
  },
  { permission: "pipelines:manage" },
);
