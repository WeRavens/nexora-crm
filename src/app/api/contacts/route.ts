import { authedRoute, readJson } from "@/lib/api/route";
import { contactSchema } from "@/lib/validations";
import { createContact, listContacts } from "@/features/contacts/service";
import { parsePaging } from "@/lib/utils";
import { ok } from "@/lib/errors/app-error";

export const GET = authedRoute(async ({ url, db, ctx }) => {
  const { page, pageSize } = parsePaging(url.searchParams);
  return listContacts(db, ctx, {
    q: url.searchParams.get("q") || undefined,
    companyId: url.searchParams.get("companyId") || undefined,
    ownerId: url.searchParams.get("ownerId") || undefined,
    source: url.searchParams.get("source") || undefined,
    sort: url.searchParams.get("sort") || undefined,
    dir: url.searchParams.get("dir") || undefined,
    page,
    pageSize,
  });
});

export const POST = authedRoute(async ({ req, db, ctx }) => {
  const input = contactSchema.parse(await readJson(req));
  return ok(await createContact(db, ctx, input), 201);
});
