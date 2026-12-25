import { authedRoute, readJson } from "@/lib/api/route";
import { deleteStageSchema, stageUpdateSchema } from "@/lib/validations";
import { deleteStage, updateStage } from "@/features/pipelines/service";

export const PATCH = authedRoute<{ id: string; stageId: string }>(
  async ({ req, db, ctx, params }) => {
    const input = stageUpdateSchema.parse(await readJson(req));
    await updateStage(db, ctx, params.id, params.stageId, input);
    return { updated: true };
  },
  { permission: "pipelines:manage" },
);

export const DELETE = authedRoute<{ id: string; stageId: string }>(
  async ({ req, db, ctx, params }) => {
    const { migrateToStageId } = deleteStageSchema.parse(await readJson(req));
    await deleteStage(db, ctx, params.id, params.stageId, migrateToStageId);
    return { deleted: true };
  },
  { permission: "pipelines:manage" },
);
