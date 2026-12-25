import { describe, expect, it } from "vitest";
import { createTestD1 } from "../helpers/d1-adapter";
import { createOrganization, registerUser } from "@/features/auth/service";
import { createCompany, deleteCompany } from "@/features/companies/service";
import { createContact } from "@/features/contacts/service";
import { convertLead, createLead } from "@/features/leads/service";
import { createDeal, moveDealStage } from "@/features/deals/service";
import { listPipelinesWithStages } from "@/features/pipelines/service";
import { createActivity, updateActivity } from "@/features/activities/service";
import { getDashboardData } from "@/features/analytics/service";
import type { AuthContext } from "@/types";

async function seedOrg(db: D1Database, email: string, orgName: string): Promise<AuthContext> {
  const userId = await registerUser(db, { fullName: "Test User", email, password: "Password123" });
  const { organizationId } = await createOrganization(db, userId, { name: orgName, industry: "SaaS", website: null });
  return { userId, email, fullName: "Test User", sessionId: "s-" + userId, organizationId, organizationName: orgName, role: "owner", defaultCurrency: "USD", repVisibility: "all" };
}

describe("CRM core workflows integration", () => {
  it("protects companies with dependencies from deletion and prevents duplicate contact emails", async () => {
    const db = createTestD1();
    const ctx = await seedOrg(db, "a@test.io", "Org A");
    const co = await createCompany(db, ctx, { name: "Northwind" });
    await createContact(db, ctx, { firstName: "Jane", lastName: "Doe", email: "jane@northwind.test", companyId: co.id });

    await expect(createContact(db, ctx, { firstName: "Dup", lastName: "Doe", email: "JANE@northwind.test" })).rejects.toThrow(/already exists/);
    await expect(deleteCompany(db, ctx, co.id)).rejects.toThrow(/Cannot delete/);
  });

  it("converts a qualified lead idempotently into company, contact, and deal", async () => {
    const db = createTestD1();
    const ctx = await seedOrg(db, "b@test.io", "Org B");
    const lead = await createLead(db, ctx, {
      title: "Enterprise Expansion",
      contactName: "Claire Bennett",
      contactEmail: "claire@beta.test",
      companyName: "Beta Corp",
      source: "website",
      status: "qualified",
      score: 88,
      estimatedValue: 4500000,
      currency: "USD",
    });

    const first = await convertLead(db, ctx, lead.id, { createCompany: true });
    expect(first.alreadyConverted).toBe(false);
    expect(first.companyId).toBeTruthy();
    expect(first.contactId).toBeTruthy();
    expect(first.dealId).toBeTruthy();

    const second = await convertLead(db, ctx, lead.id, { createCompany: true });
    expect(second.alreadyConverted).toBe(true);
    expect(second.dealId).toBe(first.dealId);
  });

  it("syncs deal status & closed_at on stage move and updates dashboard KPIs accurately", async () => {
    const db = createTestD1();
    const ctx = await seedOrg(db, "c@test.io", "Org C");
    const [pipe] = await listPipelinesWithStages(db, ctx);
    const newStage = pipe.stages.find((s) => s.name === "New")!;
    const wonStage = pipe.stages.find((s) => s.stageType === "won")!;

    const deal = await createDeal(db, ctx, {
      title: "Open Opportunity",
      amount: 1000000,
      currency: "USD",
      pipelineId: pipe.id,
      stageId: newStage.id,
    });

    let dash = await getDashboardData(db, ctx, "all");
    expect(dash.kpis.totalRevenueCents).toBe(0); // open deal MUST NOT count as revenue
    expect(dash.kpis.weightedPipelineCents).toBe(100000); // 10% of $10,000

    const moved = await moveDealStage(db, ctx, deal.id, wonStage.id);
    expect(moved.status).toBe("won");
    expect(moved.closedAt).toBeTruthy();

    dash = await getDashboardData(db, ctx, "all");
    expect(dash.kpis.totalRevenueCents).toBe(1000000);
    expect(dash.kpis.weightedPipelineCents).toBe(0);
    expect(dash.kpis.wonDeals).toBe(1);
  });

  it("creates and completes activities", async () => {
    const db = createTestD1();
    const ctx = await seedOrg(db, "d@test.io", "Org D");
    const act = await createActivity(db, ctx, { type: "task", subject: "Send contract", status: "open", priority: "high" });
    const updated = await updateActivity(db, ctx, act.id, { status: "completed" });
    expect(updated.status).toBe("completed");
    expect(updated.completedAt).toBeTruthy();
  });
});
