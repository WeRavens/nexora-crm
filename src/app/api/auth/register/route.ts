import { cookies } from "next/headers";
import { publicRoute, readJson, cookieOptions } from "@/lib/api/route";
import { registerSchema } from "@/lib/validations";
import { registerUser } from "@/features/auth/service";
import { createSession, SESSION_COOKIE } from "@/lib/auth/session";
import { clientIp, rateLimit } from "@/lib/security/guards";
import { ok } from "@/lib/errors/app-error";

export const POST = publicRoute(async ({ req, db }) => {
  await rateLimit(db, `register:${clientIp(req)}`, 15, 300);
  const input = registerSchema.parse(await readJson(req));
  const userId = await registerUser(db, input);
  const { token, expiresAt } = await createSession(db, userId, null);
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(req, expiresAt));
  return ok({ userId }, 201);
});
