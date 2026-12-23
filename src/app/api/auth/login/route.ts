import { cookies } from "next/headers";
import { publicRoute, readJson, cookieOptions } from "@/lib/api/route";
import { loginSchema } from "@/lib/validations";
import { authenticate } from "@/features/auth/service";
import { createSession, listMemberships, SESSION_COOKIE } from "@/lib/auth/session";
import { clientIp, rateLimit } from "@/lib/security/guards";

export const POST = publicRoute(async ({ req, db }) => {
  await rateLimit(db, `login:${clientIp(req)}`, 20, 300);
  const input = loginSchema.parse(await readJson(req));
  const userId = await authenticate(db, input.email, input.password);
  const memberships = await listMemberships(db, userId);
  const activeOrg = memberships[0]?.organizationId ?? null;
  const { token, expiresAt } = await createSession(db, userId, activeOrg);
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(req, expiresAt));
  return { userId, hasOrganization: activeOrg !== null };
});
