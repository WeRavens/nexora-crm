import { describe, expect, it } from "vitest";
import { canAssignTo, canManageMember, canModifyRecord, grantableRoles, hasPermission } from "@/lib/permissions/rbac";

describe("RBAC permissions matrix", () => {
  it("enforces owner/admin/manager/sales_rep boundaries", () => {
    expect(hasPermission("owner", "org:delete")).toBe(true);
    expect(hasPermission("admin", "org:delete")).toBe(false);
    expect(hasPermission("admin", "team:manage")).toBe(true);
    expect(hasPermission("manager", "team:manage")).toBe(false);
    expect(hasPermission("manager", "reports:view")).toBe(true);
    expect(hasPermission("sales_rep", "reports:view")).toBe(false);
    expect(hasPermission("sales_rep", "team:view")).toBe(false);
  });

  it("prevents privilege escalation", () => {
    expect(grantableRoles("owner")).toEqual(["owner", "admin", "manager", "sales_rep"]);
    expect(grantableRoles("admin")).toEqual(["manager", "sales_rep"]);
    expect(grantableRoles("manager")).toEqual([]);
    expect(canManageMember("admin", "owner")).toBe(false);
    expect(canManageMember("admin", "admin")).toBe(false);
    expect(canManageMember("admin", "sales_rep")).toBe(true);
  });

  it("restricts sales_rep modifications and assignments to own records", () => {
    expect(canModifyRecord({ role: "sales_rep", userId: "u1" }, "u1")).toBe(true);
    expect(canModifyRecord({ role: "sales_rep", userId: "u1" }, "u2")).toBe(false);
    expect(canModifyRecord({ role: "manager", userId: "u1" }, "u2")).toBe(true);
    expect(canAssignTo({ role: "sales_rep", userId: "u1" }, "u2")).toBe(false);
    expect(canAssignTo({ role: "sales_rep", userId: "u1" }, "u1")).toBe(true);
  });
});
