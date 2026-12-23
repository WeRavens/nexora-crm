import { sessionRoute } from "@/lib/api/route";
import { acceptInvitation } from "@/features/auth/service";

export const POST = sessionRoute<{ token: string }>(async ({ db, params, state }) => {
  const organizationId = await acceptInvitation(db, state.identity, params.token);
  return { organizationId };
});
