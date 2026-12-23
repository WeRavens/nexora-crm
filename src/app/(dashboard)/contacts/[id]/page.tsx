"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Mail, Phone, Building2, Plus } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { formatCurrency } from "@/lib/utils/currency";
import { Badge, Button, Card, Input, PageHeader, Skeleton, statusTone } from "@/components/ui";
import { useToast } from "@/components/ui/toast";

export default function ContactDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [noteSubject, setNoteSubject] = useState("");
  const [addingNote, setAddingNote] = useState(false);

  const load = useCallback(() => {
    apiFetch(`/api/contacts/${id}`)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Failed to load contact."));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteSubject.trim()) return;
    setAddingNote(true);
    try {
      await apiFetch("/api/activities", {
        method: "POST",
        body: JSON.stringify({ type: "note", subject: noteSubject.trim(), status: "completed", priority: "low", contactId: id }),
      });
      setNoteSubject("");
      toast("Note added", "success");
      load();
    } catch (err: any) {
      toast(err.message || "Failed to add note", "error");
    } finally {
      setAddingNote(false);
    }
  };

  if (error) return <Card className="p-6 text-sm text-[var(--danger)]">{error}</Card>;
  if (!data) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-48 w-full" /></div>;

  const { contact, deals, leads, activities } = data;
  return (
    <div className="space-y-5">
      <Link href="/contacts" className="inline-flex items-center gap-1 text-xs text-[var(--muted-fg)] hover:text-[var(--fg)]">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to contacts
      </Link>
      <PageHeader title={`${contact.firstName} ${contact.lastName}`} description={contact.jobTitle || "Contact profile"} />

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">Contact Info</h2>
          {contact.email && <div className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-[var(--muted-fg)]" /> {contact.email}</div>}
          {contact.phone && <div className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-[var(--muted-fg)]" /> {contact.phone}</div>}
          {contact.companyId && (
            <div className="flex items-center gap-2">
              <Building2 className="h-3.5 w-3.5 text-[var(--muted-fg)]" />
              <Link href={`/companies/${contact.companyId}`} className="text-[var(--primary)] hover:underline">{contact.companyName}</Link>
            </div>
          )}
          <div className="pt-2 border-t border-[var(--border)] text-[var(--muted-fg)]">
            Owner: <span className="text-[var(--fg)] font-medium">{contact.ownerName || "Unassigned"}</span>
          </div>
          {contact.notes && <p className="text-[var(--muted-fg)] pt-2 border-t border-[var(--border)]">{contact.notes}</p>}
        </Card>

        <div className="lg:col-span-2 space-y-4">
          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-3">Quick Note</h2>
            <form onSubmit={addNote} className="flex gap-2">
              <Input placeholder="Log a quick note or call summary..." value={noteSubject} onChange={(e) => setNoteSubject(e.target.value)} />
              <Button type="submit" loading={addingNote}><Plus className="h-4 w-4" />Add</Button>
            </form>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-3">Deals ({deals.length})</h2>
            {deals.length === 0 ? <p className="text-xs text-[var(--muted-fg)]">No deals linked.</p> : (
              <div className="divide-y divide-[var(--border)]">
                {deals.map((d: any) => (
                  <div key={d.id} className="py-2 flex items-center justify-between text-xs">
                    <Link href={`/deals/${d.id}`} className="font-semibold text-[var(--primary)] hover:underline">{d.title}</Link>
                    <div className="flex items-center gap-2">
                      <Badge tone={statusTone(d.status)}>{d.stageName}</Badge>
                      <span className="tabular-nums font-semibold">{formatCurrency(d.amountCents, d.currency)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-3">Related Leads ({leads.length})</h2>
            {leads.length === 0 ? <p className="text-xs text-[var(--muted-fg)]">No related leads.</p> : (
              <div className="divide-y divide-[var(--border)]">
                {leads.map((l: any) => (
                  <div key={l.id} className="py-2 flex items-center justify-between text-xs">
                    <Link href={`/leads/${l.id}`} className="font-semibold text-[var(--primary)] hover:underline">{l.title}</Link>
                    <Badge tone={statusTone(l.status)}>{l.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-3">Activity Timeline ({activities.length})</h2>
            {activities.length === 0 ? <p className="text-xs text-[var(--muted-fg)]">No activities logged.</p> : (
              <div className="divide-y divide-[var(--border)]">
                {activities.map((a: any) => (
                  <div key={a.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-medium">{a.subject}</p>
                      <p className="text-[var(--muted-fg)] capitalize">{a.type} · {new Date(a.createdAt).toLocaleDateString()}</p>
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
