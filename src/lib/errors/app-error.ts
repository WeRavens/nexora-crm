import { ZodError } from "zod";

export type ErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL";

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
  get status() {
    return STATUS[this.code];
  }
}

export const badRequest = (m: string, fields?: Record<string, string>) => new AppError("BAD_REQUEST", m, fields);
export const unauthorized = (m = "Please sign in to continue.") => new AppError("UNAUTHORIZED", m);
export const forbidden = (m = "You do not have permission to do this.") => new AppError("FORBIDDEN", m);
export const notFound = (m = "Record not found.") => new AppError("NOT_FOUND", m);
export const conflict = (m: string, fields?: Record<string, string>) => new AppError("CONFLICT", m, fields);

export function zodFields(err: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

/** Shared response envelope: { ok: true, data } | { ok: false, error: { code, message, fields? } } */
export function ok<T>(data: T, status = 200, headers?: HeadersInit): Response {
  return Response.json({ ok: true, data }, { status, headers });
}

export function errorResponse(err: unknown): Response {
  if (err instanceof ZodError) {
    const fields = zodFields(err);
    return Response.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "Please correct the highlighted fields.", fields } },
      { status: 400 },
    );
  }
  if (err instanceof AppError) {
    return Response.json(
      { ok: false, error: { code: err.code, message: err.message, fields: err.fields } },
      { status: err.status },
    );
  }
  // Never leak internals (SQL, stack traces, secrets) to the client.
  console.error(JSON.stringify({ level: "error", message: err instanceof Error ? err.message : String(err) }));
  return Response.json(
    { ok: false, error: { code: "INTERNAL", message: "Something went wrong. Please try again." } },
    { status: 500 },
  );
}
