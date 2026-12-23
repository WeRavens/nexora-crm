"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api/client";
import { Button, Input, Label } from "@/components/ui";
import { useToast } from "@/components/ui/toast";

function ResetForm() {
  const params = useSearchParams();
  const { toast } = useToast();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password }) });
      setDone(true);
      toast("Password updated", "success");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reset password.");
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="text-center space-y-3">
        <h1 className="text-lg font-bold">Invalid reset link</h1>
        <p className="text-xs text-[var(--muted-fg)]">Request a new reset link to continue.</p>
        <Link href="/forgot-password" className="text-xs font-semibold text-[var(--primary)] hover:underline">
          Forgot password
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="text-center space-y-3">
        <h1 className="text-lg font-bold">Password reset</h1>
        <p className="text-xs text-[var(--muted-fg)]">All previous sessions have been revoked. Sign in with your new password.</p>
        <Link href="/login" className="inline-block rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-white">
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-xl font-bold tracking-tight">Choose a new password</h1>
      <p className="text-xs text-[var(--muted-fg)] mt-1 mb-6">Minimum 8 characters, including letters and numbers.</p>
      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <Label htmlFor="password">New password</Label>
          <Input id="password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <Button type="submit" className="w-full" loading={loading}>
          Update password
        </Button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<p className="text-xs text-[var(--muted-fg)]">Loading...</p>}>
      <ResetForm />
    </Suspense>
  );
}
