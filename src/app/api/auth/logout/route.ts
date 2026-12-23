import { cookies } from "next/headers";
import { publicRoute, cookieOptions } from "@/lib/api/route";
import { revokeSessionByToken, SESSION_COOKIE } from "@/lib/auth/session";

export const POST = publicRoute(async ({ req, db }) => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await revokeSessionByToken(db, token);
  jar.set(SESSION_COOKIE, "", { ...cookieOptions(req), maxAge: 0 });
  return { signedOut: true };
});
