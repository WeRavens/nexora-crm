import { authedRoute } from "@/lib/api/route";
import { exportCsv } from "@/features/analytics/service";

export const GET = authedRoute(
  async ({ url, db, ctx }) => {
    const type = url.searchParams.get("type") || "deals";
    const range = url.searchParams.get("range");
    const { filename, csv } = await exportCsv(db, ctx, type, range);
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
  { permission: "reports:view" },
);
