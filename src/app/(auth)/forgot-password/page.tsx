"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Copy, Check } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { Button, Input, Label } from "@/components/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ message: string; resetUrl: string | null } | null>(null);
  const [copied, setCopied] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      setResult(await apiFetch("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Request failed.");
    } finally {
      setLoading(false);
    }
  };

  const copy = async () => {
    if (!result?.resetUrl) return;
    await navigator.clipboard.writeText(result.resetUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div>
      <h1 className="text-xl font-bold tracking-tight">Reset password</h1>
      <p className="text-xs text-[var(--muted-fg)] mt-1 mb-6">Enter your email address to generate a password reset link.</p>

      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {result ? (
        <div className="space-y-4">
          <p className="text-xs text-[var(--fg)] bg-[var(--warning-soft)] border border-[var(--warning)]/30 rounded-lg p-3">
            {result.message}
          </p>
          {result.resetUrl && (
            <div className="space-y-2">
              <div className="flex gap-2">
                <Input readOnly value={result.resetUrl} className="font-mono text-xs" />
                <Button type="button" variant="outline" onClick={copy} aria-label="Copy reset link">
                  {copied ? <Check className="h-4 w-4 text-[var(--success)]" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
              <Link href={result.resetUrl} className="block text-center text-xs font-semibold text-[var(--primary)] hover:underline">
                Open reset link now
              </Link>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" loading={loading}>
            Generate reset link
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
