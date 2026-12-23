import { authedRoute, readJson } from "@/lib/api/route";
import { companySchema } from "@/lib/validations";
import { createCompany, listCompanies } from "@/features/companies/service";
import { parsePaging } from "@/lib/utils";
import { ok } from "@/lib/errors/app-error";

export const GET = authedRoute(async ({ url, db, ctx }) => {
  const { page, pageSize } = parsePaging(url.searchParams);
  return listCompanies(db, ctx, {
    q: url.searchParams.get("q") || undefined,
    industry: url.searchParams.get("industry") || undefined,
    country: url.searchParams.get("country") || undefined,
    sort: url.searchParams.get("sort") || undefined,
    dir: url.searchParams.get("dir") || undefined,
    page,
    pageSize,
  });
});

export const POST = authedRoute(async ({ req, db, ctx }) => {
  const input = companySchema.parse(await readJson(req));
  return ok(await createCompany(db, ctx, input), 201);
});
