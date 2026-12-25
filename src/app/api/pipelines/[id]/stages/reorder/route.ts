import { authedRoute, readJson } from "@/lib/api/route";
import { reorderStagesSchema } from "@/lib/validations";
import { reorderStages } from "@/features/pipelines/service";

export const POST = authedRoute<{ id: string }>(
  async ({ req, db, ctx, params }) => {
    const { stageIds } = reorderStagesSchema.parse(await readJson(req));
    await reorderStages(db, ctx, params.id, stageIds);
    return { reordered: true };
  },
  { permission: "pipelines:manage" },
);
