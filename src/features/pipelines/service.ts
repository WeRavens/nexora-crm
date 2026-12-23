import { newId } from "@/lib/auth/crypto";
import { auditStmt } from "@/lib/audit/logger";
import { notFound } from "@/lib/errors/app-error";
import { DEFAULT_PIPELINE_STAGES, type AuthContext } from "@/types";

export interface StageRow {
  id: string;
  pipelineId: string;
  name: string;
  position: number;
  probability: number;
  stageType: "open" | "won" | "lost";
}

export interface PipelineWithStages {
  id: string;
  name: string;
  isDefault: boolean;
  stages: StageRow[];
}

export async function listPipelinesWithStages(db: D1Database, ctx: AuthContext): Promise<PipelineWithStages[]> {
  const [pipes, stages] = await Promise.all([
    db
      .prepare("SELECT id, name, is_default AS isDefault FROM pipelines WHERE organization_id = ? ORDER BY is_default DESC, created_at ASC")
      .bind(ctx.organizationId)
      .all<{ id: string; name: string; isDefault: number }>(),
    db
      .prepare(
        `SELECT id, pipeline_id AS pipelineId, name, position, probability, stage_type AS stageType
           FROM pipeline_stages WHERE organization_id = ? ORDER BY position ASC`,
      )
      .bind(ctx.organizationId)
      .all<StageRow>(),
  ]);

  return pipes.results.map((p) => ({
    id: p.id,
    name: p.name,
    isDefault: p.isDefault === 1,
    stages: stages.results.filter((s) => s.pipelineId === p.id),
  }));
}

export async function createPipeline(db: D1Database, ctx: AuthContext, name: string) {
  const id = newId();
  await db.batch([
    db.prepare("INSERT INTO pipelines (id, organization_id, name, is_default) VALUES (?,?,?,0)").bind(id, ctx.organizationId, name),
    ...DEFAULT_PIPELINE_STAGES.map((s, i) =>
      db
        .prepare("INSERT INTO pipeline_stages (id, organization_id, pipeline_id, name, position, probability, stage_type) VALUES (?,?,?,?,?,?,?)")
        .bind(newId(), ctx.organizationId, id, s.name, i, s.probability, s.stage_type),
    ),
    auditStmt(db, ctx.organizationId, ctx.userId, "pipeline.created", "pipeline", id, { name }),
  ]);
  return { id };
}

export async function updateStage(
  db: D1Database,
  ctx: AuthContext,
  pipelineId: string,
  stageId: string,
  input: { name: string; probability: number },
) {
  const res = await db
    .prepare(
      "UPDATE pipeline_stages SET name = ?, probability = ?, updated_at = ? WHERE id = ? AND pipeline_id = ? AND organization_id = ?",
    )
    .bind(input.name, input.probability, new Date().toISOString(), stageId, pipelineId, ctx.organizationId)
    .run();
  if (!res.meta.changes) throw notFound("Pipeline stage not found.");
  await auditStmt(db, ctx.organizationId, ctx.userId, "pipeline_stage.updated", "pipeline_stage", stageId, input).run();
}
