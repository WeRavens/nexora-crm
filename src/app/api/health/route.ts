import { env } from "cloudflare:workers";

export async function GET() {
  const row = await env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
  return Response.json({ status: "ok", db: row?.ok === 1 });
}
