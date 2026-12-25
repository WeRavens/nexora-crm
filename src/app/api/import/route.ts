import { z } from "zod";
import { authedRoute, readJson } from "@/lib/api/route";
import { importRecords } from "@/features/import-bulk/service";

const importBodySchema = z.object({
  entity: z.enum(["companies", "contacts", "leads"]),
  rows: z.array(z.record(z.string(), z.string())).min(1).max(500),
});

export const POST = authedRoute(async ({ req, db, ctx }) => {
  const { entity, rows } = importBodySchema.parse(await readJson(req));
  return importRecords(db, ctx, entity, rows);
});
