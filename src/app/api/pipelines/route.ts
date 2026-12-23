import { z } from "zod";
import { authedRoute, readJson } from "@/lib/api/route";
import { createPipeline, listPipelinesWithStages } from "@/features/pipelines/service";
import { ok } from "@/lib/errors/app-error";

export const GET = authedRoute(async ({ db, ctx }) => listPipelinesWithStages(db, ctx));

export const POST = authedRoute(
  async ({ req, db, ctx }) => {
    const { name } = z.object({ name: z.string().trim().min(2).max(120) }).parse(await readJson(req));
    return ok(await createPipeline(db, ctx, name), 201);
  },
  { permission: "pipelines:manage" },
);
