import { AppError } from "@/lib/errors/app-error";

/** Fixed-window counter persisted in D1 so limits hold across Worker isolates. */
export async function rateLimit(db: D1Database, key: string, limit: number, windowSec: number): Promise<void> {
  const windowStart = Math.floor(Date.now() / 1000 / windowSec) * windowSec;
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?,?,1)
       ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1
       RETURNING count`,
    )
    .bind(key, windowStart)
    .first<{ count: number }>();
  // Opportunistic cleanup of old windows.
  if (Math.random() < 0.02) {
    await db.prepare("DELETE FROM rate_limits WHERE window_start < ?").bind(windowStart - 86400).run();
  }
  if ((row?.count ?? 0) > limit) {
    throw new AppError("RATE_LIMITED", "Too many attempts. Please wait a few minutes and try again.");
  }
}

/** Same-origin check for state-changing requests (defence in depth on top of SameSite=Lax cookies). */
export function assertSameOrigin(req: Request): void {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origin = req.headers.get("origin");
  const host = new URL(req.url).host;
  if (origin) {
    let originHost = "";
    try {
      originHost = new URL(origin).host;
    } catch {
      /* invalid origin */
    }
    if (originHost !== host) throw new AppError("FORBIDDEN", "Cross-origin request blocked.");
    return;
  }
  if (req.headers.get("sec-fetch-site") === "cross-site") {
    throw new AppError("FORBIDDEN", "Cross-origin request blocked.");
  }
}

export function clientIp(req: Request): string {
  return req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
