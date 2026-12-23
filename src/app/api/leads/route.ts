import { authedRoute, readJson } from "@/lib/api/route";
import { leadSchema } from "@/lib/validations";
import { createLead, listLeads } from "@/features/leads/service";
import { parsePaging } from "@/lib/utils";
import { ok } from "@/lib/errors/app-error";

export const GET = authedRoute(async ({ url, db, ctx }) => {
  const { page, pageSize } = parsePaging(url.searchParams);
  return listLeads(db, ctx, {
    q: url.searchParams.get("q") || undefined,
    status: url.searchParams.get("status") || undefined,
    source: url.searchParams.get("source") || undefined,
    ownerId: url.searchParams.get("ownerId") || undefined,
    sort: url.searchParams.get("sort") || undefined,
    dir: url.searchParams.get("dir") || undefined,
    page,
    pageSize,
  });
});

export const POST = authedRoute(async ({ req, db, ctx }) => {
  const input = leadSchema.parse(await readJson(req));
  return ok(await createLead(db, ctx, input), 201);
});
