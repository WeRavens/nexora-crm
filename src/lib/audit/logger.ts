import { newId } from "@/lib/auth/crypto";

export function auditStmt(
  db: D1Database,
  orgId: string,
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata?: Record<string, unknown>,
): D1PreparedStatement {
  return db
    .prepare(
      "INSERT INTO audit_logs (id, organization_id, actor_id, action, entity_type, entity_id, metadata) VALUES (?,?,?,?,?,?,?)",
    )
    .bind(newId(), orgId, actorId, action, entityType, entityId, metadata ? JSON.stringify(metadata) : null);
}

export function notifyStmt(
  db: D1Database,
  orgId: string,
  userId: string,
  title: string,
  message: string,
  type: "info" | "success" | "warning" | "assignment" = "info",
): D1PreparedStatement {
  return db
    .prepare("INSERT INTO notifications (id, organization_id, user_id, title, message, type) VALUES (?,?,?,?,?,?)")
    .bind(newId(), orgId, userId, title, message, type);
}
