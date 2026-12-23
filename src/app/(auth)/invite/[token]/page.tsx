"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api/client";
import { Badge, Button } from "@/components/ui";
import { useToast } from "@/components/ui/toast";

export default function AcceptInvitePage() {
  const { token } = useParams<{ token: string }>();
  const { toast } = useToast();
  const [info, setInfo] = useState<{ organizationName: string; email: string; role: string; valid: boolean; expired: boolean; acceptedAt: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    apiFetch(`/api/invitations/${encodeURIComponent(token)}`)
      .then(setInfo)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Invitation not found."))
      .finally(() => setLoading(false));
  }, [token]);

  const accept = async () => {
    setAccepting(true);
    setError(null);
    try {
      await apiFetch(`/api/invitations/${encodeURIComponent(token)}/accept`, { method: "POST" });
      toast("Welcome to the team!", "success");
      window.location.href = "/dashboard";
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        window.location.href = "/login";
        return;
      }
      setError(e instanceof ApiError ? e.message : "Failed to accept invitation.");
    } finally {
      setAccepting(false);
    }
  };

  if (loading) return <p className="text-xs text-[var(--muted-fg)] text-center py-6">Validating invitation...</p>;
  if (!info) {
    return (
      <div className="text-center space-y-3">
        <h1 className="text-lg font-bold">Invitation unavailable</h1>
        <p className="text-xs text-[var(--danger)]">{error}</p>
        <Link href="/login" className="text-xs font-semibold text-[var(--primary)] hover:underline">Go to sign in</Link>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-center">
      <h1 className="text-xl font-bold tracking-tight">Join {info.organizationName}</h1>
      <p className="text-xs text-[var(--muted-fg)]">
        You have been invited as <Badge tone="primary">{info.role.replace("_", " ")}</Badge> for <strong>{info.email}</strong>.
      </p>
      {error && (
        <div role="alert" className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}
      {info.valid ? (
        <div className="space-y-2 pt-2">
          <Button className="w-full" onClick={accept} loading={accepting}>
            Accept invitation
          </Button>
          <p className="text-[11px] text-[var(--muted-fg)]">
            Need an account? <Link href="/register" className="text-[var(--primary)] hover:underline">Register first</Link> using {info.email}.
          </p>
        </div>
      ) : (
        <p className="text-xs text-[var(--danger)]">
          {info.acceptedAt ? "This invitation has already been accepted." : "This invitation has expired."}
        </p>
      )}
    </div>
  );
}
