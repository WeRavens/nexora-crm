import { authedRoute, readJson } from "@/lib/api/route";
import { contactSchema } from "@/lib/validations";
import { deleteContact, getContactById, updateContact } from "@/features/contacts/service";

export const GET = authedRoute<{ id: string }>(async ({ db, ctx, params }) => getContactById(db, ctx, params.id));

export const PATCH = authedRoute<{ id: string }>(async ({ req, db, ctx, params }) => {
  const input = contactSchema.parse(await readJson(req));
  return updateContact(db, ctx, params.id, input);
});

export const DELETE = authedRoute<{ id: string }>(async ({ db, ctx, params }) => {
  await deleteContact(db, ctx, params.id);
  return { deleted: true };
});
