"use client";

import React, { useState } from "react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { Button, FieldError, Input, Label } from "@/components/ui";
import { useToast } from "@/components/ui/toast";

export default function OnboardingPage() {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFields({});
    setLoading(true);
    try {
      await apiFetch("/api/organizations", {
        method: "POST",
        body: JSON.stringify({ name, industry: industry || null, website: website || null }),
      });
      toast("Workspace ready!", "success");
      window.location.href = "/dashboard";
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFields(err.fields ?? {});
      } else {
        setError("Failed to create organization.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h1 className="text-xl font-bold tracking-tight">Set up your organization</h1>
      <p className="text-xs text-[var(--muted-fg)] mt-1 mb-6">
        We will create your isolated workspace and a default 6-stage sales pipeline automatically.
      </p>

      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <Label htmlFor="name">Organization name</Label>
          <Input id="name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Software Inc." />
          <FieldError message={fields.name} />
        </div>
        <div>
          <Label htmlFor="industry">Industry (optional)</Label>
          <Input id="industry" value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="B2B SaaS" />
          <FieldError message={fields.industry} />
        </div>
        <div>
          <Label htmlFor="website">Website (optional)</Label>
          <Input id="website" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://example.com" />
          <FieldError message={fields.website} />
        </div>
        <Button type="submit" className="w-full" loading={loading}>
          Launch workspace
        </Button>
      </form>
    </div>
  );
}
