"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { Button, Input, Label } from "@/components/ui";

export default function PublicLeadFormPage() {
  const { token } = useParams<{ token: string }>();
  const [orgName, setOrgName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", company: "", title: "", estimatedValue: "0" });

  useEffect(() => {
    apiFetch<{ organizationName: string }>(`/api/public/forms/${encodeURIComponent(token)}`)
      .then((r) => setOrgName(r.organizationName))
      .catch((e) => setError(e instanceof ApiError ? e.message : "Form unavailable."))
      .finally(() => setLoading(false));
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/api/public/forms/${encodeURIComponent(token)}`, {
        method: "POST",
        body: JSON.stringify(form),
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[var(--bg)] text-[var(--fg)] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-5">
        {loading ? (
          <p className="text-xs text-[var(--muted-fg)] text-center py-6">Loading form...</p>
        ) : !orgName ? (
          <div className="text-center space-y-2 py-6">
            <h1 className="text-lg font-bold">Form Unavailable</h1>
            <p className="text-xs text-[var(--muted-fg)]">{error}</p>
          </div>
        ) : submitted ? (
          <div className="text-center space-y-3 py-6">
            <CheckCircle2 className="h-10 w-10 text-[var(--success)] mx-auto" />
            <h1 className="text-lg font-bold">Thank you!</h1>
            <p className="text-xs text-[var(--muted-fg)]">
              Your inquiry has been sent to <strong>{orgName}</strong>. Our team will reach out shortly.
            </p>
          </div>
        ) : (
          <>
            <div>
              <p className="text-xs font-semibold text-[var(--primary)]">{orgName}</p>
              <h1 className="text-xl font-bold tracking-tight mt-0.5">Get in touch</h1>
              <p className="text-xs text-[var(--muted-fg)] mt-1">Share a few details and our sales team will follow up.</p>
            </div>
            {error && (
              <div role="alert" className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
                {error}
              </div>
            )}
            <form onSubmit={submit} className="space-y-3">
              <div>
                <Label htmlFor="pf-name">Full name *</Label>
                <Input id="pf-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="pf-email">Work email *</Label>
                <Input id="pf-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="pf-co">Company</Label>
                <Input id="pf-co" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="pf-title">How can we help? *</Label>
                <Input id="pf-title" required minLength={2} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="CRM rollout for 15 sales reps" />
              </div>
              <div>
                <Label htmlFor="pf-budget">Estimated budget (optional)</Label>
                <Input id="pf-budget" value={form.estimatedValue} onChange={(e) => setForm({ ...form, estimatedValue: e.target.value })} />
              </div>
              <Button type="submit" className="w-full" loading={submitting}>Submit inquiry</Button>
            </form>
            <p className="text-[10px] text-center text-[var(--muted-fg)]">Powered by NEXORA CRM</p>
          </>
        )}
      </div>
    </main>
  );
}
