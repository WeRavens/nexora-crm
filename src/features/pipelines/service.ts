import { newId } from "@/lib/auth/crypto";
import { auditStmt } from "@/lib/audit/logger";
import { badRequest, conflict, notFound } from "@/lib/errors/app-error";
import { DEFAULT_PIPELINE_STAGES, type AuthContext } from "@/types";

export interface StageRow {
  id: string;
  pipelineId: string;
  name: string;
  position: number;
  probability: number;
  stageType: "open" | "won" | "lost";
  dealCount?: number;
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
        `SELECT s.id, s.pipeline_id AS pipelineId, s.name, s.position, s.probability, s.stage_type AS stageType,
                (SELECT COUNT(*) FROM deals d WHERE d.stage_id = s.id AND d.organization_id = s.organization_id AND d.deleted_at IS NULL) AS dealCount
           FROM pipeline_stages s WHERE s.organization_id = ? ORDER BY s.position ASC`,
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

export async function setDefaultPipeline(db: D1Database, ctx: AuthContext, pipelineId: string) {
  const exists = await db
    .prepare("SELECT 1 FROM pipelines WHERE id = ? AND organization_id = ?")
    .bind(pipelineId, ctx.organizationId)
    .first();
  if (!exists) throw notFound("Pipeline not found.");
  await db.batch([
    db.prepare("UPDATE pipelines SET is_default = 0 WHERE organization_id = ?").bind(ctx.organizationId),
    db.prepare("UPDATE pipelines SET is_default = 1, updated_at = ? WHERE id = ? AND organization_id = ?").bind(new Date().toISOString(), pipelineId, ctx.organizationId),
    auditStmt(db, ctx.organizationId, ctx.userId, "pipeline.set_default", "pipeline", pipelineId),
  ]);
}

export async function createStage(
  db: D1Database,
  ctx: AuthContext,
  pipelineId: string,
  input: { name: string; probability: number; stageType: "open" | "won" | "lost" },
) {
  const exists = await db
    .prepare("SELECT 1 FROM pipelines WHERE id = ? AND organization_id = ?")
    .bind(pipelineId, ctx.organizationId)
    .first();
  if (!exists) throw notFound("Pipeline not found.");
  const maxPos = await db
    .prepare("SELECT COALESCE(MAX(position), -1) AS m FROM pipeline_stages WHERE pipeline_id = ? AND organization_id = ?")
    .bind(pipelineId, ctx.organizationId)
    .first<{ m: number }>();
  const id = newId();
  await db.batch([
    db
      .prepare(
        "INSERT INTO pipeline_stages (id, organization_id, pipeline_id, name, position, probability, stage_type) VALUES (?,?,?,?,?,?,?)",
      )
      .bind(id, ctx.organizationId, pipelineId, input.name, (maxPos?.m ?? -1) + 1, input.probability, input.stageType),
    auditStmt(db, ctx.organizationId, ctx.userId, "pipeline_stage.created", "pipeline_stage", id, input),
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

export async function reorderStages(db: D1Database, ctx: AuthContext, pipelineId: string, stageIds: string[]) {
  const { results } = await db
    .prepare("SELECT id FROM pipeline_stages WHERE pipeline_id = ? AND organization_id = ?")
    .bind(pipelineId, ctx.organizationId)
    .all<{ id: string }>();
  const validIds = new Set(results.map((r) => r.id));
  if (stageIds.length !== validIds.size || stageIds.some((id) => !validIds.has(id))) {
    throw badRequest("Stage order list must include every stage in this pipeline.");
  }
  const now = new Date().toISOString();
  await db.batch([
    ...stageIds.map((id, idx) =>
      db
        .prepare("UPDATE pipeline_stages SET position = ?, updated_at = ? WHERE id = ? AND pipeline_id = ? AND organization_id = ?")
        .bind(idx, now, id, pipelineId, ctx.organizationId),
    ),
    auditStmt(db, ctx.organizationId, ctx.userId, "pipeline.reordered", "pipeline", pipelineId),
  ]);
}

export async function deleteStage(
  db: D1Database,
  ctx: AuthContext,
  pipelineId: string,
  stageId: string,
  migrateToStageId?: string | null,
) {
  const stages = await db
    .prepare("SELECT id, name, stage_type AS stageType FROM pipeline_stages WHERE pipeline_id = ? AND organization_id = ?")
    .bind(pipelineId, ctx.organizationId)
    .all<{ id: string; name: string; stageType: "open" | "won" | "lost" }>();
  const target = stages.results.find((s) => s.id === stageId);
  if (!target) throw notFound("Pipeline stage not found.");
  if (stages.results.length <= 1) throw badRequest("A pipeline must keep at least one stage.");

  const dealsCount = await db
    .prepare("SELECT COUNT(*) AS c FROM deals WHERE stage_id = ? AND organization_id = ?")
    .bind(stageId, ctx.organizationId)
    .first<{ c: number }>();

  const stmts: D1PreparedStatement[] = [];
  if ((dealsCount?.c ?? 0) > 0) {
    if (!migrateToStageId || migrateToStageId === stageId) {
      throw conflict(`This stage has ${dealsCount?.c} deal(s). Select another stage to migrate them into first.`);
    }
    const dest = stages.results.find((s) => s.id === migrateToStageId);
    if (!dest) throw badRequest("Target stage does not belong to this pipeline.");
    const nextStatus = dest.stageType === "won" ? "won" : dest.stageType === "lost" ? "lost" : "open";
    const now = new Date().toISOString();
    stmts.push(
      db
        .prepare("UPDATE deals SET stage_id = ?, status = ?, closed_at = ?, updated_at = ? WHERE stage_id = ? AND organization_id = ?")
        .bind(dest.id, nextStatus, nextStatus === "open" ? null : now, now, stageId, ctx.organizationId),
    );
  }
  stmts.push(
    db.prepare("DELETE FROM pipeline_stages WHERE id = ? AND pipeline_id = ? AND organization_id = ?").bind(stageId, pipelineId, ctx.organizationId),
    auditStmt(db, ctx.organizationId, ctx.userId, "pipeline_stage.deleted", "pipeline_stage", stageId, { name: target.name, migratedTo: migrateToStageId ?? null }),
  );
  await db.batch(stmts);
}
