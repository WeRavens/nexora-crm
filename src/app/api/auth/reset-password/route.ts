import { publicRoute, readJson } from "@/lib/api/route";
import { resetSchema } from "@/lib/validations";
import { resetPassword } from "@/features/auth/service";
import { clientIp, rateLimit } from "@/lib/security/guards";

export const POST = publicRoute(async ({ req, db }) => {
  await rateLimit(db, `reset:${clientIp(req)}`, 10, 300);
  const input = resetSchema.parse(await readJson(req));
  await resetPassword(db, input.token, input.password);
  return { reset: true };
});
