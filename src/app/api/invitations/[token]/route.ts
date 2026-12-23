import { publicRoute } from "@/lib/api/route";
import { getInvitation } from "@/features/auth/service";

export const GET = publicRoute<{ token: string }>(async ({ db, params }) => getInvitation(db, params.token));
