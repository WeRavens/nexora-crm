"use client";

import React, { useState } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { Button, Input, Label } from "@/components/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setMessage(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Request failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h1 className="text-xl font-bold tracking-tight">Reset password</h1>
      <p className="text-xs text-[var(--muted-fg)] mt-1 mb-6">
        Enter your email address and we will send a one-time password reset link.
      </p>

      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {message ? (
        <div className="rounded-lg border border-[var(--success)]/30 bg-[var(--success-soft)] p-4 text-xs text-[var(--fg)] space-y-2">
          <div className="flex items-center gap-2 font-semibold text-[var(--success)]">
            <MailCheck className="h-4 w-4 shrink-0" aria-hidden />
            Check your inbox
          </div>
          <p>{message}</p>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
          </div>
          <Button type="submit" className="w-full" loading={loading}>
            Send reset link
          </Button>
        </form>
      )}

      <div className="mt-5 pt-4 border-t border-[var(--border)] text-center text-xs">
        <Link href="/login" className="text-[var(--primary)] hover:underline">
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
