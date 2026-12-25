import { describe, expect, it } from "vitest";
import { createTestD1 } from "../helpers/d1-adapter";
import {
  acceptInvitation,
  authenticate,
  createOrganization,
  registerUser,
  requestPasswordReset,
  resetPassword,
} from "@/features/auth/service";
import { createSession, resolveSession, revokeSessionByToken } from "@/lib/auth/session";
import { createInvitation } from "@/features/team/service";

describe("auth, onboarding & invitation integration", () => {
  it("registers, authenticates, creates org idempotently, and handles sessions", async () => {
    const db = createTestD1();
    const userId = await registerUser(db, { fullName: "Ada Lovelace", email: "ada@nexora.test", password: "Password123" });
    expect(await authenticate(db, "ada@nexora.test", "Password123")).toBe(userId);
    await expect(authenticate(db, "ada@nexora.test", "WrongPass99")).rejects.toThrow(/Incorrect/);

    const org1 = await createOrganization(db, userId, { name: "Analytical Engines", industry: "SaaS", website: null });
    const org2 = await createOrganization(db, userId, { name: "Analytical Engines", industry: "SaaS", website: null });
    expect(org1.created).toBe(true);
    expect(org2.created).toBe(false);
    expect(org2.organizationId).toBe(org1.organizationId);

    const { token } = await createSession(db, userId, org1.organizationId);
    const state = await resolveSession(db, token);
    expect(state?.ctx?.role).toBe("owner");

    await revokeSessionByToken(db, token);
    expect(await resolveSession(db, token)).toBeNull();
  });

  it("resets passwords and revokes all existing sessions", async () => {
    const db = createTestD1();
    const userId = await registerUser(db, { fullName: "Grace Hopper", email: "grace@nexora.test", password: "Password123" });
    const { token: sessionToken } = await createSession(db, userId, null);
    const reset = await requestPasswordReset(db, "grace@nexora.test");
    expect(reset?.token).toBeTruthy();

    await resetPassword(db, reset!.token, "NewPassword456");
    expect(await resolveSession(db, sessionToken)).toBeNull();
    expect(await authenticate(db, "grace@nexora.test", "NewPassword456")).toBe(userId);
    await expect(resetPassword(db, reset!.token, "ThirdPass789")).rejects.toThrow(/invalid or has expired/);
  });

  it("accepts hashed invitations only for the matching email and rejects reuse", async () => {
    const db = createTestD1();
    const ownerId = await registerUser(db, { fullName: "Owner", email: "owner@acme.test", password: "Password123" });
    const { organizationId } = await createOrganization(db, ownerId, { name: "Acme", industry: null, website: null });
    const ownerCtx = { userId: ownerId, email: "owner@acme.test", fullName: "Owner", sessionId: "s1", organizationId, organizationName: "Acme", role: "owner" as const, defaultCurrency: "USD", repVisibility: "all" as const };

    const inv = await createInvitation(db, ownerCtx, { email: "rep@acme.test", role: "sales_rep" });
    const repId = await registerUser(db, { fullName: "Rep", email: "rep@acme.test", password: "Password123" });
    const wrongId = await registerUser(db, { fullName: "Wrong", email: "wrong@acme.test", password: "Password123" });

    await expect(acceptInvitation(db, { userId: wrongId, email: "wrong@acme.test", fullName: "Wrong", sessionId: "s2" }, inv.token)).rejects.toThrow(/sent to rep@acme.test/);
    await acceptInvitation(db, { userId: repId, email: "rep@acme.test", fullName: "Rep", sessionId: "s3" }, inv.token);
    await expect(acceptInvitation(db, { userId: repId, email: "rep@acme.test", fullName: "Rep", sessionId: "s3" }, inv.token)).rejects.toThrow(/already been used/);
  });
});
