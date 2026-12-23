import { authedRoute } from "@/lib/api/route";
import { listTeam } from "@/features/team/service";

export const GET = authedRoute(
  async ({ db, ctx }) => listTeam(db, ctx),
  { permission: "team:view" },
);
