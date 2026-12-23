import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Permission } from "@/lib/permissions/rbac";
import { requirePermission } from "@/lib/permissions/rbac";
import { getDb } from "@/lib/db/client";
import { resolveSession, SESSION_COOKIE, type SessionState } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/guards";
import { errorResponse, ok, unauthorized, forbidden } from "@/lib/errors/app-error";
import type { AuthContext } from "@/types";

export interface RouteArgs<P> {
  req: Request;
  url: URL;
  params: P;
  db: D1Database;
}
export interface AuthedArgs<P> extends RouteArgs<P> {
  ctx: AuthContext;
}

type NextCtx<P> = { params: Promise<P> };

async function readState(): Promise<SessionState | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return resolveSession(getDb(), token);
}

export async function getSessionState() {
  return readState();
}

/** Server component helper: redirects instead of throwing. */
export async function requirePageContext(): Promise<AuthContext> {
  const state = await readState();
  if (!state) redirect("/login");
  if (!state.ctx) redirect("/onboarding");
  return state.ctx;
}

export function cookieOptions(req: Request, expires?: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: new URL(req.url).protocol === "https:",
    path: "/",
    ...(expires ? { expires } : {}),
  };
}

function wrap<P>(
  fn: (args: RouteArgs<P>, state: SessionState | null) => Promise<unknown>,
  needsAuth: boolean,
) {
  return async (req: Request, next: NextCtx<P>): Promise<Response> => {
    try {
      assertSameOrigin(req);
      const state = needsAuth ? await readState() : null;
      const out = await fn({ req, url: new URL(req.url), params: (await next?.params) ?? ({} as P), db: getDb() }, state);
      return out instanceof Response ? out : ok(out);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** Public route (login, register, ...). */
export function publicRoute<P = Record<string, never>>(fn: (args: RouteArgs<P>) => Promise<unknown>) {
  return wrap<P>((a) => fn(a), false);
}

/** Authenticated + organization-scoped route with optional permission gate. */
export function authedRoute<P = Record<string, never>>(
  fn: (args: AuthedArgs<P>) => Promise<unknown>,
  opts: { permission?: Permission } = {},
) {
  return wrap<P>(async (a, state) => {
    if (!state) throw unauthorized();
    if (!state.ctx) throw forbidden("Create or join an organization first.");
    if (opts.permission) requirePermission(state.ctx, opts.permission);
    return fn({ ...a, ctx: state.ctx });
  }, true);
}

/** Authenticated route that does not need an organization (onboarding, me). */
export function sessionRoute<P = Record<string, never>>(
  fn: (args: RouteArgs<P> & { state: SessionState }) => Promise<unknown>,
) {
  return wrap<P>(async (a, state) => {
    if (!state) throw unauthorized();
    return fn({ ...a, state });
  }, true);
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return {};
  }
}
