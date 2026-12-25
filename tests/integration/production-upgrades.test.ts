import { describe, expect, it } from "vitest";
import { createTestD1 } from "../helpers/d1-adapter";
import { authenticate, changePassword, createOrganization, registerUser, updateOrganization } from "@/features/auth/service";
import { createSession, listUserSessions, resolveSession } from "@/lib/auth/session";
import { createContact, deleteContact, listContacts } from "@/features/contacts/service";
import { createDeal, listDeals, moveDealStage } from "@/features/deals/service";
import { listTrash, purgeTrashItem, restoreTrashItem } from "@/features/trash/service";
import { createStage, deleteStage, listPipelinesWithStages, reorderStages } from "@/features/pipelines/service";
import { importRecords, runBulkAction } from "@/features/import-bulk/service";
import { submitPublicLead } from "@/features/webhooks/service";
import { isSafeWebhookUrl } from "@/lib/webhooks/dispatcher";
import { getDashboardData } from "@/features/analytics/service";
import type { AuthContext } from "@/types";

async function seedOrg(db: D1Database, email: string, orgName: string): Promise<AuthContext> {
  const userId = await registerUser(db, { fullName: "Owner", email, password: "Password123" });
  const { organizationId } = await createOrganization(db, userId, { name: orgName, industry: null, website: null });
  return { userId, email, fullName: "Owner", sessionId: "s-" + userId, organizationId, organizationName: orgName, role: "owner", defaultCurrency: "USD", repVisibility: "all" };
}

describe("production upgrades (Rp 0 suite)", () => {
  it("supports soft delete, Trash restore, permanent purge, and email reuse", async () => {
    const db = createTestD1();
    const ctx = await seedOrg(db, "trash@test.io", "Trash Org");
    const c = await createContact(db, ctx, { firstName: "Ada", lastName: "L", email: "ada@co.test" });

    await deleteContact(db, ctx, c.id);
    expect((await listContacts(db, ctx, { page: 1, pageSize: 10 })).total).toBe(0);
    expect((await listTrash(db, ctx)).length).toBe(1);

    // Email can be reused while the original is soft-deleted
    const c2 = await createContact(db, ctx, { firstName: "Ada", lastName: "New", email: "ada@co.test" });
    await deleteContact(db, ctx, c2.id);

    await restoreTrashItem(db, ctx, "contacts", c.id);
    expect((await listContacts(db, ctx, { page: 1, pageSize: 10 })).total).toBe(1);

    await purgeTrashItem(db, ctx, "contacts", c2.id);
    expect((await listTrash(db, ctx)).length).toBe(0);
  });

  it("enforces sales_rep visibility policy ('own' vs 'all')", async () => {
    const db = createTestD1();
    const owner = await seedOrg(db, "vis-owner@test.io", "Vis Org");
    const repId = await registerUser(db, { fullName: "Rep", email: "vis-rep@test.io", password: "Password123" });
    await db.prepare("INSERT INTO memberships (id, organization_id, user_id, role) VALUES (?,?,?, 'sales_rep')").bind("m-rep", owner.organizationId, repId).run();

    const [pipe] = await listPipelinesWithStages(db, owner);
    await createDeal(db, owner, { title: "Owner Deal", amount: 50000, currency: "USD", pipelineId: pipe.id, stageId: pipe.stages[0].id });

    const repAll: AuthContext = { ...owner, userId: repId, email: "vis-rep@test.io", fullName: "Rep", role: "sales_rep", repVisibility: "all" };
    expect((await listDeals(db, repAll, { page: 1, pageSize: 10 })).total).toBe(1);

    const repOwn: AuthContext = { ...repAll, repVisibility: "own" };
    expect((await listDeals(db, repOwn, { page: 1, pageSize: 10 })).total).toBe(0);
  });

  it("changes password and revokes other active sessions", async () => {
    const db = createTestD1();
    const userId = await registerUser(db, { fullName: "Sec", email: "sec@test.io", password: "Password123" });
    const s1 = await createSession(db, userId, null);
    const s2 = await createSession(db, userId, null);
    const r1 = await resolveSession(db, s1.token);

    expect((await listUserSessions(db, userId, r1!.identity.sessionId)).length).toBe(2);
    await expect(changePassword(db, userId, r1!.identity.sessionId, "WrongPass1", "NewPass456")).rejects.toThrow(/incorrect/i);

    await changePassword(db, userId, r1!.identity.sessionId, "Password123", "NewPass456");
    expect(await authenticate(db, "sec@test.io", "NewPass456")).toBe(userId);
    expect(await resolveSession(db, s1.token)).not.toBeNull();
    expect(await resolveSession(db, s2.token)).toBeNull();
  });

  it("adds, reorders, and deletes pipeline stages while migrating deals", async () => {
    const db = createTestD1();
    const ctx = await seedOrg(db, "pipe@test.io", "Pipe Org");
    const [pipe] = await listPipelinesWithStages(db, ctx);

    const added = await createStage(db, ctx, pipe.id, { name: "Legal Review", probability: 80, stageType: "open" });
    const deal = await createDeal(db, ctx, { title: "Migrating Deal", amount: 200000, currency: "USD", pipelineId: pipe.id, stageId: added.id });

    const updatedPipe = (await listPipelinesWithStages(db, ctx))[0];
    const reordered = updatedPipe.stages.map((s) => s.id).reverse();
    await reorderStages(db, ctx, pipe.id, reordered);

    await expect(deleteStage(db, ctx, pipe.id, added.id, null)).rejects.toThrow(/deal\(s\)/);
    await deleteStage(db, ctx, pipe.id, added.id, pipe.stages[0].id);

    const after = await db.prepare("SELECT stage_id AS stageId FROM deals WHERE id = ?").bind(deal.id).first<{ stageId: string }>();
    expect(after?.stageId).toBe(pipe.stages[0].id);
  });

  it("imports CSV rows with duplicate skipping and runs bulk actions", async () => {
    const db = createTestD1();
    const ctx = await seedOrg(db, "imp@test.io", "Imp Org");
    const res = await importRecords(db, ctx, "contacts", [
      { firstName: "One", lastName: "User", email: "one@test.io" },
      { firstName: "Dup", lastName: "User", email: "ONE@test.io" },
      { firstName: "Two", lastName: "User", email: "two@test.io" },
    ]);
    expect(res.imported).toBe(2);
    expect(res.skipped).toBe(1);

    const list = await listContacts(db, ctx, { page: 1, pageSize: 10 });
    const ids = list.items.map((i) => String(i.id));
    await runBulkAction(db, ctx, { entity: "contacts", ids, action: "add_tag", value: "vip" });
    const tagged = await listContacts(db, ctx, { page: 1, pageSize: 10 });
    expect(tagged.items.every((i) => String(i.tags).includes("vip"))).toBe(true);

    await runBulkAction(db, ctx, { entity: "contacts", ids, action: "delete" });
    expect((await listContacts(db, ctx, { page: 1, pageSize: 10 })).total).toBe(0);
  });

  it("captures lost reasons in analytics, supports public lead capture, and blocks SSRF webhook URLs", async () => {
    const db = createTestD1();
    const ctx = await seedOrg(db, "int@test.io", "Int Org");
    const [pipe] = await listPipelinesWithStages(db, ctx);
    const lostStage = pipe.stages.find((s) => s.stageType === "lost")!;
    const deal = await createDeal(db, ctx, { title: "Lost Deal", amount: 120000, currency: "USD", pipelineId: pipe.id, stageId: pipe.stages[0].id });
    await moveDealStage(db, ctx, deal.id, lostStage.id, "Price too high");

    const dash = await getDashboardData(db, ctx, "all");
    expect(dash.lostReasons[0]?.reason).toBe("Price too high");

    const orgUpd = await updateOrganization(db, ctx, { leadCaptureEnabled: true, defaultCurrency: "IDR" });
    expect(orgUpd.leadCaptureToken).toBeTruthy();
    const captured = await submitPublicLead(db, orgUpd.leadCaptureToken!, {
      name: "Inbound Prospect",
      email: "lead@inbound.test",
      company: "Inbound Co",
      title: "Need CRM demo",
      estimatedValue: 5000000,
    });
    expect(captured.id).toBeTruthy();

    expect(isSafeWebhookUrl("https://hooks.example.com/nexora")).toBe(true);
    expect(isSafeWebhookUrl("http://hooks.example.com/nexora")).toBe(false);
    expect(isSafeWebhookUrl("https://localhost/hook")).toBe(false);
    expect(isSafeWebhookUrl("https://127.0.0.1/hook")).toBe(false);
    expect(isSafeWebhookUrl("https://169.254.169.254/latest/meta-data")).toBe(false);
  });
});
