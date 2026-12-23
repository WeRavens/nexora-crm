import { authedRoute, readJson } from "@/lib/api/route";
import { activitySchema } from "@/lib/validations";
import { createActivity, listActivities } from "@/features/activities/service";
import { parsePaging } from "@/lib/utils";
import { ok } from "@/lib/errors/app-error";

export const GET = authedRoute(async ({ url, db, ctx }) => {
  const { page, pageSize } = parsePaging(url.searchParams);
  return listActivities(db, ctx, {
    tab: url.searchParams.get("tab") || undefined,
    type: url.searchParams.get("type") || undefined,
    priority: url.searchParams.get("priority") || undefined,
    q: url.searchParams.get("q") || undefined,
    contactId: url.searchParams.get("contactId") || undefined,
    companyId: url.searchParams.get("companyId") || undefined,
    leadId: url.searchParams.get("leadId") || undefined,
    dealId: url.searchParams.get("dealId") || undefined,
    page,
    pageSize,
  });
});

export const POST = authedRoute(async ({ req, db, ctx }) => {
  const input = activitySchema.parse(await readJson(req));
  return ok(await createActivity(db, ctx, input), 201);
});
