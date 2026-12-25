import { describe, expect, it } from "vitest";
import { createTestD1 } from "../helpers/d1-adapter";
import { createOrganization, registerUser } from "@/features/auth/service";
import { createCompany, getCompanyById } from "@/features/companies/service";
import { createContact } from "@/features/contacts/service";
import { createDeal } from "@/features/deals/service";
import { listPipelinesWithStages } from "@/features/pipelines/service";
import { changeMemberRole, removeMember } from "@/features/team/service";
import type { AuthContext } from "@/types";

async function seedOrg(db: D1Database, email: string, orgName: string): Promise<AuthContext> {
  const userId = await registerUser(db, { fullName: "Owner", email, password: "Password123" });
  const { organizationId } = await createOrganization(db, userId, { name: orgName, industry: null, website: null });
  return { userId, email, fullName: "Owner", sessionId: "s-" + userId, organizationId, organizationName: orgName, role: "owner", defaultCurrency: "USD", repVisibility: "all" };
}

describe("multi-tenant isolation & security integration", () => {
  it("prevents Org A from reading or linking Org B records", async () => {
    const db = createTestD1();
    const orgA = await seedOrg(db, "a@iso.test", "Org A");
    const orgB = await seedOrg(db, "b@iso.test", "Org B");

    const coB = await createCompany(db, orgB, { name: "Secret Co B" });
    const [pipeA] = await listPipelinesWithStages(db, orgA);
    const [pipeB] = await listPipelinesWithStages(db, orgB);

    await expect(getCompanyById(db, orgA, coB.id)).rejects.toThrow(/not found/i);
    await expect(createContact(db, orgA, { firstName: "X", lastName: "Y", companyId: coB.id })).rejects.toThrow(/does not belong/);
    // Cross-pipeline stage rejection
    await expect(
      createDeal(db, orgA, {
        title: "Hack",
        amount: 50000,
        currency: "USD",
        pipelineId: pipeA.id,
        stageId: pipeB.stages[0].id,
      }),
    ).rejects.toThrow(/does not belong/);
  });

  it("prevents removing or demoting the last organization owner", async () => {
    const db = createTestD1();
    const owner = await seedOrg(db, "solo@iso.test", "Solo Org");
    await expect(changeMemberRole(db, owner, owner.userId, "sales_rep")).rejects.toThrow(/cannot change your own role/);
    await expect(removeMember(db, owner, owner.userId)).rejects.toThrow(/last owner/);
  });

  it("enforces append-only audit_logs via database triggers", async () => {
    const db = createTestD1();
    const org = await seedOrg(db, "audit@iso.test", "Audit Org");
    const row = await db.prepare("SELECT id FROM audit_logs WHERE organization_id = ? LIMIT 1").bind(org.organizationId).first<{ id: string }>();
    expect(row?.id).toBeTruthy();

    await expect(db.prepare("UPDATE audit_logs SET action = 'tampered' WHERE id = ?").bind(row!.id).run()).rejects.toThrow(/append-only/);
    await expect(db.prepare("DELETE FROM audit_logs WHERE id = ?").bind(row!.id).run()).rejects.toThrow(/append-only/);
  });
});
