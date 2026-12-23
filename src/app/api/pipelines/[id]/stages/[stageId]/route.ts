import { authedRoute, readJson } from "@/lib/api/route";
import { stageUpdateSchema } from "@/lib/validations";
import { updateStage } from "@/features/pipelines/service";

export const PATCH = authedRoute<{ id: string; stageId: string }>(
  async ({ req, db, ctx, params }) => {
    const input = stageUpdateSchema.parse(await readJson(req));
    await updateStage(db, ctx, params.id, params.stageId, input);
    return { updated: true };
  },
  { permission: "pipelines:manage" },
);
