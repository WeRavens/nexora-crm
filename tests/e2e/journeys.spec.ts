import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const DEMO_PASS = "NexoraDemo!2026";
const OWNER_EMAIL = "alex.morgan@nexora-demo.test";
const SALES_REP_EMAIL = "elena.rossi@nexora-demo.test";
const MERIDIAN_COMPANY_ID = "40000002-0000-4000-8000-000000000001";
const MERIDIAN_DEAL_ID = "70000002-0000-4000-8000-000000000001";

async function gotoReady(page: Page, path: string) {
  await page.goto(path, { waitUntil: "networkidle" });
  await page.waitForTimeout(250);
}

async function login(page: Page, email: string, password: string) {
  await gotoReady(page, "/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/(dashboard|onboarding)/, { timeout: 25000 });
}

test.describe("NEXORA CRM — 7 E2E Journeys", () => {
  test.setTimeout(60000);

  test("Journey 1: Authentication & onboarding", async ({ page }) => {
    const suffix = Date.now();
    const email = `e2e-${suffix}@nexora-e2e.test`;
    const orgName = `E2E Workspace ${suffix}`;

    await gotoReady(page, "/register");
    await page.getByLabel("Full name").fill("E2E Founder");
    await page.getByLabel("Work email").fill(email);
    await page.getByLabel("Password").fill("SecurePass123");
    await page.getByRole("button", { name: "Create account" }).click();

    await page.waitForURL(/\/onboarding/, { timeout: 25000 });
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Organization name").fill(orgName);
    await page.getByLabel("Industry (optional)").fill("Software");
    await page.getByRole("button", { name: "Launch workspace" }).click();

    await page.waitForURL(/\/dashboard/, { timeout: 25000 });
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);
    await expect(page.getByText(orgName).first()).toBeVisible();

    // Sign out and sign back in
    await page.getByRole("button", { name: "User menu" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL(/\/login/, { timeout: 25000 });

    await login(page, email, "SecurePass123");
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText(orgName).first()).toBeVisible();
  });

  test("Journey 2: CRM workflow (company, contact, lead conversion)", async ({ page }) => {
    const suffix = Date.now();
    const email = `crm-${suffix}@nexora-e2e.test`;
    await gotoReady(page, "/register");
    await page.getByLabel("Full name").fill("CRM Tester");
    await page.getByLabel("Work email").fill(email);
    await page.getByLabel("Password").fill("SecurePass123");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/onboarding/, { timeout: 25000 });
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Organization name").fill(`CRM Org ${suffix}`);
    await page.getByRole("button", { name: "Launch workspace" }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 25000 });

    // Create company
    await gotoReady(page, "/companies");
    await page.getByRole("button", { name: "New company" }).first().click();
    await page.getByLabel("Company name *").fill("Stellar Systems");
    await page.getByRole("button", { name: "Create company" }).click();
    await expect(page.getByRole("link", { name: "Stellar Systems" })).toBeVisible();

    // Create contact linked to company
    await gotoReady(page, "/contacts");
    await page.getByRole("button", { name: "New contact" }).first().click();
    await page.getByLabel("First name *").fill("Nora");
    await page.getByLabel("Last name *").fill("Vance");
    await page.getByLabel("Email").fill("nora@stellar.test");
    await page.getByLabel("Company", { exact: true }).selectOption({ label: "Stellar Systems" });
    await page.getByRole("button", { name: "Create contact" }).click();
    await expect(page.getByRole("link", { name: "Nora Vance" })).toBeVisible();

    // Create qualified lead & convert
    await gotoReady(page, "/leads");
    await page.getByRole("button", { name: "New lead" }).first().click();
    await page.getByLabel("Lead title *").fill("Stellar Platform Upgrade");
    await page.getByLabel("Contact name").fill("Nora Vance");
    await page.getByLabel("Contact email").fill("nora@stellar.test");
    await page.getByLabel("Company name").fill("Stellar Systems");
    await page.getByLabel("Status", { exact: true }).selectOption("qualified");
    await page.getByLabel("Estimated value (USD)").fill("25000");
    await page.getByRole("button", { name: "Create lead" }).click();
    await expect(page.getByRole("link", { name: "Stellar Platform Upgrade" })).toBeVisible();

    await page.getByRole("button", { name: "Convert" }).first().click();
    await page.getByRole("button", { name: "Convert lead" }).click();
    await expect(page.getByRole("table").getByText("converted", { exact: true })).toBeVisible();

    await gotoReady(page, "/deals");
    await expect(page.getByRole("link", { name: "Stellar Platform Upgrade" })).toBeVisible();
  });

  test("Journey 3: Sales workflow (pipeline stage persistence & revenue KPI)", async ({ page }) => {
    const suffix = Date.now();
    const email = `sales-${suffix}@nexora-e2e.test`;
    await gotoReady(page, "/register");
    await page.getByLabel("Full name").fill("Sales Tester");
    await page.getByLabel("Work email").fill(email);
    await page.getByLabel("Password").fill("SecurePass123");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/onboarding/, { timeout: 25000 });
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Organization name").fill(`Sales Org ${suffix}`);
    await page.getByRole("button", { name: "Launch workspace" }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 25000 });

    await gotoReady(page, "/deals");
    await page.getByRole("button", { name: "New deal" }).first().click();
    await page.getByLabel("Deal title *").fill("Aurora Annual Contract");
    await page.getByLabel("Amount (USD) *").fill("15000");
    await page.getByRole("button", { name: "Create deal" }).click();
    await expect(page.getByRole("link", { name: "Aurora Annual Contract" })).toBeVisible();

    await gotoReady(page, "/pipeline");
    const moveSelect = page.getByLabel("Move Aurora Annual Contract to stage");
    await expect(moveSelect).toBeVisible();
    await moveSelect.selectOption({ label: "Move: Proposal" });
    await expect(page.getByText(/Moved "Aurora Annual Contract" to Proposal/)).toBeVisible();

    // Reload to verify persistence in D1
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByLabel("Move Aurora Annual Contract to stage").locator("option:checked")).toHaveText("Move: Proposal");

    // Mark won and verify dashboard revenue updates
    await page.getByLabel("Move Aurora Annual Contract to stage").selectOption({ label: "Move: Won" });
    await expect(page.getByText(/Moved "Aurora Annual Contract" to Won/)).toBeVisible();

    await gotoReady(page, "/dashboard");
    await expect(page.getByText("$15K").first()).toBeVisible();
  });

  test("Journey 4: Activities (create & complete task)", async ({ page }) => {
    const suffix = Date.now();
    const email = `act-${suffix}@nexora-e2e.test`;
    await gotoReady(page, "/register");
    await page.getByLabel("Full name").fill("Activity Tester");
    await page.getByLabel("Work email").fill(email);
    await page.getByLabel("Password").fill("SecurePass123");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/onboarding/, { timeout: 25000 });
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Organization name").fill(`Act Org ${suffix}`);
    await page.getByRole("button", { name: "Launch workspace" }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 25000 });

    await gotoReady(page, "/activities");
    await page.getByRole("button", { name: "New activity" }).first().click();
    await page.getByLabel("Subject *").fill("Send E2E MSA draft");
    await page.getByRole("button", { name: "Create activity" }).click();
    await expect(page.getByText("Send E2E MSA draft")).toBeVisible();

    await page.getByRole("button", { name: "Complete Send E2E MSA draft" }).click();
    await expect(page.getByText("Marked completed")).toBeVisible();

    await page.getByRole("button", { name: "Completed" }).click();
    await expect(page.getByText("Send E2E MSA draft")).toBeVisible();
  });

  test("Journey 5: Organization security (multi-tenant isolation)", async ({ page }) => {
    await login(page, OWNER_EMAIL, DEMO_PASS);

    const coRes = await page.request.get(`/api/companies/${MERIDIAN_COMPANY_ID}`);
    expect(coRes.status()).toBe(404);

    const dealRes = await page.request.get(`/api/deals/${MERIDIAN_DEAL_ID}`);
    expect(dealRes.status()).toBe(404);

    const patchRes = await page.request.patch(`/api/deals/${MERIDIAN_DEAL_ID}/stage`, {
      data: { stageId: "31000001-0000-4000-8000-000000000001" },
    });
    expect(patchRes.status()).toBe(404);
  });

  test("Journey 6: Permissions (RBAC)", async ({ page }) => {
    await login(page, SALES_REP_EMAIL, DEMO_PASS);

    // Restricted nav items should be hidden for sales_rep
    await expect(page.getByRole("link", { name: "Team Members" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Reports & Analytics" })).toHaveCount(0);

    // Restricted API endpoints must return 403
    expect((await page.request.get("/api/team")).status()).toBe(403);
    expect((await page.request.get("/api/analytics/reports")).status()).toBe(403);
    expect((await page.request.get("/api/audit-logs")).status()).toBe(403);

    // Owner has full access
    await page.getByRole("button", { name: "User menu" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL(/\/login/);

    await login(page, OWNER_EMAIL, DEMO_PASS);
    expect((await page.request.get("/api/team")).status()).toBe(200);
    expect((await page.request.get("/api/analytics/reports")).status()).toBe(200);
    expect((await page.request.get("/api/audit-logs")).status()).toBe(200);
  });

  test("Journey 7: Responsive experience & screenshots", async ({ page }) => {
    const outDir = resolve("public/screenshots");
    mkdirSync(outDir, { recursive: true });

    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, OWNER_EMAIL, DEMO_PASS);
    await page.waitForSelector("text=Total Revenue (Won)");
    await page.waitForTimeout(500);
    await page.screenshot({ path: resolve(outDir, "dashboard.png"), fullPage: true });

    await page.goto("/pipeline");
    await page.waitForSelector("text=Open Pipeline Value");
    await page.waitForTimeout(400);
    await page.screenshot({ path: resolve(outDir, "pipeline.png") });

    await page.goto("/analytics");
    await page.waitForSelector("text=KPI Calculation Methodology");
    await page.waitForTimeout(400);
    await page.screenshot({ path: resolve(outDir, "analytics.png"), fullPage: true });

    await page.goto("/dashboard");
    await page.waitForSelector("text=Total Revenue (Won)");
    await page.getByRole("button", { name: "Switch to dark theme" }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: resolve(outDir, "dark-mode.png"), fullPage: true });
    await page.getByRole("button", { name: "Switch to light theme" }).click();

    // Tablet check (768x1024)
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(300);
    const tabletOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(tabletOverflow).toBeLessThanOrEqual(2);

    // Mobile check (375x812)
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(300);
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(mobileOverflow).toBeLessThanOrEqual(2);
    await expect(page.getByRole("button", { name: "Open navigation menu" })).toBeVisible();
    await page.screenshot({ path: resolve(outDir, "mobile-dashboard.png") });
  });
});
