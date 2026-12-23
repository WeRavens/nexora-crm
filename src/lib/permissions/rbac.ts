import { forbidden } from "@/lib/errors/app-error";
import type { AuthContext, Role } from "@/types";

export type Permission =
  | "org:update"
  | "org:delete"
  | "pipelines:manage"
  | "audit:view"
  | "team:view"
  | "team:manage"
  | "reports:view"
  | "records:delete_any"
  | "records:assign_any";

const MATRIX: Record<Permission, readonly Role[]> = {
  "org:update": ["owner", "admin"],
  "org:delete": ["owner"],
  "pipelines:manage": ["owner", "admin"],
  "audit:view": ["owner", "admin"],
  "team:view": ["owner", "admin", "manager"],
  "team:manage": ["owner", "admin"],
  "reports:view": ["owner", "admin", "manager"],
  "records:delete_any": ["owner", "admin", "manager"],
  "records:assign_any": ["owner", "admin", "manager"],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return MATRIX[permission].includes(role);
}

export function requirePermission(ctx: Pick<AuthContext, "role">, permission: Permission): void {
  if (!hasPermission(ctx.role, permission)) throw forbidden();
}

/** Sales reps may only change records they own / are assigned to; managers and above may change any. */
export function canModifyRecord(ctx: Pick<AuthContext, "role" | "userId">, ownerId: string | null | undefined): boolean {
  if (ctx.role !== "sales_rep") return true;
  return ownerId === ctx.userId;
}

export function requireModifyRecord(ctx: Pick<AuthContext, "role" | "userId">, ownerId: string | null | undefined): void {
  if (!canModifyRecord(ctx, ownerId)) throw forbidden("You can only change records assigned to you.");
}

/** Sales reps can only assign records to themselves. */
export function canAssignTo(ctx: Pick<AuthContext, "role" | "userId">, assigneeId: string | null | undefined): boolean {
  if (!assigneeId) return true;
  if (hasPermission(ctx.role, "records:assign_any")) return true;
  return assigneeId === ctx.userId;
}

/** Roles an actor may grant (invite with / change a member to). Prevents role escalation. */
export function grantableRoles(actor: Role): Role[] {
  if (actor === "owner") return ["owner", "admin", "manager", "sales_rep"];
  if (actor === "admin") return ["manager", "sales_rep"];
  return [];
}

/** Can the actor change/remove a member who currently holds `targetRole`? */
export function canManageMember(actor: Role, targetRole: Role): boolean {
  if (actor === "owner") return true;
  if (actor === "admin") return targetRole === "manager" || targetRole === "sales_rep";
  return false;
}

/** Navigation items (href) the role may see. */
export function navAllowed(role: Role, key: "reports" | "team" | "settings" | "other"): boolean {
  if (key === "reports") return hasPermission(role, "reports:view");
  if (key === "team") return hasPermission(role, "team:view");
  return true;
}
