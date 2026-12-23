import { authedRoute, readJson } from "@/lib/api/route";
import { companySchema } from "@/lib/validations";
import { deleteCompany, getCompanyById, updateCompany } from "@/features/companies/service";

export const GET = authedRoute<{ id: string }>(async ({ db, ctx, params }) => getCompanyById(db, ctx, params.id));

export const PATCH = authedRoute<{ id: string }>(async ({ req, db, ctx, params }) => {
  const input = companySchema.parse(await readJson(req));
  return updateCompany(db, ctx, params.id, input);
});

export const DELETE = authedRoute<{ id: string }>(async ({ db, ctx, params }) => {
  await deleteCompany(db, ctx, params.id);
  return { deleted: true };
});
