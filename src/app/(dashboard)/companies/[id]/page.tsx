"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Globe, MapPin, Phone } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { formatCurrency } from "@/lib/utils/currency";
import { Badge, Card, PageHeader, Skeleton, statusTone } from "@/components/ui";
import { QuickActivityCard } from "@/components/shared/quick-activity-card";

export default function CompanyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    apiFetch(`/api/companies/${id}`)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Failed to load company."));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (error) {
    return (
      <div className="space-y-4">
        <Link href="/companies" className="inline-flex items-center gap-1 text-xs text-[var(--primary)] hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to companies
        </Link>
        <Card className="p-6 text-sm text-[var(--danger)]">{error}</Card>
      </div>
    );
  }
  if (!data) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-48 w-full" /></div>;

  const { company, contacts, deals, activities } = data;
  return (
    <div className="space-y-5">
      <Link href="/companies" className="inline-flex items-center gap-1 text-xs text-[var(--muted-fg)] hover:text-[var(--fg)]">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to companies
      </Link>
      <PageHeader title={company.name} description={company.industry || "Account details"} />

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">Company Profile</h2>
          {company.website && (
            <div className="flex items-center gap-2 text-[var(--primary)]">
              <Globe className="h-3.5 w-3.5 shrink-0" />
              <a href={company.website} target="_blank" rel="noreferrer" className="hover:underline truncate">{company.website}</a>
            </div>
          )}
          {company.phone && (
            <div className="flex items-center gap-2 text-[var(--muted-fg)]">
              <Phone className="h-3.5 w-3.5 shrink-0" /> {company.phone}
            </div>
          )}
          {(company.city || company.country) && (
            <div className="flex items-center gap-2 text-[var(--muted-fg)]">
              <MapPin className="h-3.5 w-3.5 shrink-0" /> {[company.city, company.country].filter(Boolean).join(", ")}
            </div>
          )}
          {company.description && <p className="text-[var(--muted-fg)] pt-2 border-t border-[var(--border)]">{company.description}</p>}
        </Card>

        <div className="lg:col-span-2 space-y-4">
          <QuickActivityCard companyId={id} onAdded={load} />
          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-3">Deals ({deals.length})</h2>
            {deals.length === 0 ? (
              <p className="text-xs text-[var(--muted-fg)]">No deals associated with this company.</p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {deals.map((d: any) => (
                  <div key={d.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <Link href={`/deals/${d.id}`} className="font-semibold text-[var(--primary)] hover:underline">{d.title}</Link>
                      <p className="text-[var(--muted-fg)]">{d.stageName} · {d.ownerName || "Unassigned"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                      <span className="font-semibold tabular-nums">{formatCurrency(d.amountCents, d.currency)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-3">Contacts ({contacts.length})</h2>
            {contacts.length === 0 ? (
              <p className="text-xs text-[var(--muted-fg)]">No contacts linked yet.</p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {contacts.map((c: any) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <Link href={`/contacts/${c.id}`} className="font-semibold text-[var(--primary)] hover:underline">
                        {c.firstName} {c.lastName}
                      </Link>
                      <p className="text-[var(--muted-fg)]">{c.jobTitle || "—"}</p>
                    </div>
                    <span className="text-[var(--muted-fg)]">{c.email || "—"}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-3">Activity History ({activities.length})</h2>
            {activities.length === 0 ? (
              <p className="text-xs text-[var(--muted-fg)]">No activities logged yet.</p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {activities.map((a: any) => (
                  <div key={a.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-medium">{a.subject}</p>
                      <p className="text-[var(--muted-fg)] capitalize">{a.type} · {a.assigneeName || "Unassigned"}</p>
                    </div>
                    <Badge tone={statusTone(a.status)}>{a.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
