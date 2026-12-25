/** Outbound webhook dispatcher with SSRF guards and HMAC-SHA256 signing. */

const enc = new TextEncoder();

export function isSafeWebhookUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "::1" ||
    host === "[::1]" ||
    host === "0.0.0.0" ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return false;
  }
  return true;
}

async function signPayload(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function deliverWebhook(
  db: D1Database,
  hook: { id: string; url: string; secret: string },
  event: string,
  payload: Record<string, unknown>,
): Promise<number | null> {
  if (!isSafeWebhookUrl(hook.url)) return null;
  const body = JSON.stringify({ event, timestamp: new Date().toISOString(), data: payload });
  const signature = await signPayload(hook.secret, body);
  let status: number;
  try {
    const res = await fetch(hook.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Nexora-Event": event,
        "X-Nexora-Signature": `sha256=${signature}`,
      },
      body,
      signal: AbortSignal.timeout(5000),
    });
    status = res.status;
  } catch {
    status = 0;
  }
  await db
    .prepare("UPDATE webhooks SET last_status = ?, last_triggered_at = ? WHERE id = ?")
    .bind(status, new Date().toISOString(), hook.id)
    .run();
  return status;
}

export async function dispatchWebhookEvent(
  db: D1Database,
  orgId: string,
  event: string,
  payload: Record<string, unknown>,
): Promise<void> {
  try {
    const { results } = await db
      .prepare("SELECT id, url, secret, events FROM webhooks WHERE organization_id = ? AND enabled = 1")
      .bind(orgId)
      .all<{ id: string; url: string; secret: string; events: string }>();
    const targets = results.filter((w) =>
      w.events
        .split(",")
        .map((s) => s.trim())
        .includes(event),
    );
    await Promise.allSettled(targets.map((hook) => deliverWebhook(db, hook, event, payload)));
  } catch {
    // Webhooks must never break core CRM mutations.
  }
}
