import { publicRoute, readJson } from "@/lib/api/route";
import { publicLeadSchema } from "@/lib/validations";
import { getPublicFormInfo, submitPublicLead } from "@/features/webhooks/service";
import { clientIp, rateLimit } from "@/lib/security/guards";
import { ok } from "@/lib/errors/app-error";

export const GET = publicRoute<{ token: string }>(async ({ db, params }) => getPublicFormInfo(db, params.token));

export const POST = publicRoute<{ token: string }>(async ({ req, db, params }) => {
  await rateLimit(db, `pubform:${params.token}:${clientIp(req)}`, 10, 300);
  const input = publicLeadSchema.parse(await readJson(req));
  return ok(await submitPublicLead(db, params.token, input), 201);
});
