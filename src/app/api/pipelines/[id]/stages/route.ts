import { authedRoute, readJson } from "@/lib/api/route";
import { createStageSchema } from "@/lib/validations";
import { createStage } from "@/features/pipelines/service";
import { ok } from "@/lib/errors/app-error";

export const POST = authedRoute<{ id: string }>(
  async ({ req, db, ctx, params }) => {
    const input = createStageSchema.parse(await readJson(req));
    return ok(await createStage(db, ctx, params.id, input), 201);
  },
  { permission: "pipelines:manage" },
);
