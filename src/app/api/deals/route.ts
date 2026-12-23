import { authedRoute, readJson } from "@/lib/api/route";
import { dealSchema } from "@/lib/validations";
import { createDeal, getBoardData, listDeals } from "@/features/deals/service";
import { parsePaging } from "@/lib/utils";
import { ok } from "@/lib/errors/app-error";

export const GET = authedRoute(async ({ url, db, ctx }) => {
  if (url.searchParams.get("view") === "board") {
    return getBoardData(db, ctx, {
      pipelineId: url.searchParams.get("pipelineId") || undefined,
      ownerId: url.searchParams.get("ownerId") || undefined,
      q: url.searchParams.get("q") || undefined,
      closeFrom: url.searchParams.get("closeFrom") || undefined,
      closeTo: url.searchParams.get("closeTo") || undefined,
    });
  }
  const { page, pageSize } = parsePaging(url.searchParams);
  return listDeals(db, ctx, {
    q: url.searchParams.get("q") || undefined,
    status: url.searchParams.get("status") || undefined,
    pipelineId: url.searchParams.get("pipelineId") || undefined,
    stageId: url.searchParams.get("stageId") || undefined,
    ownerId: url.searchParams.get("ownerId") || undefined,
    sort: url.searchParams.get("sort") || undefined,
    dir: url.searchParams.get("dir") || undefined,
    page,
    pageSize,
  });
});

export const POST = authedRoute(async ({ req, db, ctx }) => {
  const input = dealSchema.parse(await readJson(req));
  return ok(await createDeal(db, ctx, input), 201);
});
