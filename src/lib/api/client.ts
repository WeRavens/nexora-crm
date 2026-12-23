"use client";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export async function apiFetch<T = any>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(url, { ...init, headers, credentials: "same-origin" });
  const json = (await res.json().catch(() => null)) as { ok?: boolean; data?: T; error?: { code: string; message: string; fields?: Record<string, string> } } | null;
  if (!res.ok || !json?.ok) {
    const err = json?.error ?? { code: "INTERNAL", message: `Request failed (${res.status})` };
    throw new ApiError(res.status, err.code, err.message, err.fields);
  }
  return json.data as T;
}
