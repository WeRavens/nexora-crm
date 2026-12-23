import { env } from "cloudflare:workers";

/** The only place that touches the Workers runtime binding. Services receive `db` as a parameter so they stay testable. */
export function getDb(): D1Database {
  return env.DB;
}
