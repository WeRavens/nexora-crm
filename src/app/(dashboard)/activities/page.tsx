"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Circle, Pencil, Plus, Search, Trash2, CheckSquare } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { ACTIVITY_PRIORITIES, ACTIVITY_STATUSES, ACTIVITY_TYPES } from "@/types";
import { cn } from "@/lib/utils";
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Label, Modal, PageHeader, Pagination, Select, Skeleton, Textarea, statusTone } from "@/components/ui";
import { useToast } from "@/components/ui/toast";

interface Activity {
  id: string;
  type: string;
  subject: string;
  description: string | null;
  dueAt: string | null;
  status: string;
  priority: string;
  contactId: string | null;
  contactName: string | null;
  companyId: string | null;
  companyName: string | null;
  leadId: string | null;
  leadTitle: string | null;
  dealId: string | null;
  dealTitle: string | null;
  assignedTo: string | null;
  assigneeName: string | null;
}

const TABS = [
  { key: "all", label: "All" },
  { key: "upcoming", label: "Upcoming" },
  { key: "overdue", label: "Overdue" },
  { key: "mine", label: "My Activities" },
  { key: "completed", label: "Completed" },
];

const emptyForm = {
  type: "task",
  subject: "",
  description: "",
  dueAt: "",
  priority: "medium",
  status: "open",
  assignedTo: "",
  companyId: "",
  contactId: "",
  leadId: "",
  dealId: "",
};

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function ActivitiesPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState("all");
  const [typeFilter, setTypeFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Activity[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [members, setMembers] = useState<Array<{ userId: string; fullName: string }>>([]);
  const [companies, setCompanies] = useState<Array<{ id: string; name: string }>>([]);
  const [contacts, setContacts] = useState<Array<{ id: string; firstName: string; lastName: string }>>([]);
  const [leads, setLeads] = useState<Array<{ id: string; title: string }>>([]);
  const [deals, setDeals] = useState<Array<{ id: string; title: string }>>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [delTarget, setDelTarget] = useState<Activity | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ tab, page: String(page), pageSize: "20" });
      if (typeFilter) qs.set("type", typeFilter);
      if (priorityFilter) qs.set("priority", priorityFilter);
      if (q.trim()) qs.set("q", q.trim());
      const res = await apiFetch<{ items: Activity[]; total: number }>(`/api/activities?${qs}`);
      setItems(res.items);
      setTotal(res.total);
    } catch (e: any) {
      toast(e.message || "Failed to load activities", "error");
    } finally {
      setLoading(false);
    }
  }, [tab, typeFilter, priorityFilter, q, page, toast]);

  useEffect(() => {
    Promise.all([
      apiFetch<Array<{ userId: string; fullName: string }>>("/api/organizations/members"),
      apiFetch<{ items: Array<{ id: string; name: string }> }>("/api/companies?pageSize=100"),
      apiFetch<{ items: Array<{ id: string; firstName: string; lastName: string }> }>("/api/contacts?pageSize=100"),
      apiFetch<{ items: Array<{ id: string; title: string }> }>("/api/leads?pageSize=100"),
      apiFetch<{ items: Array<{ id: string; title: string }> }>("/api/deals?pageSize=100"),
    ])
      .then(([m, co, ct, ld, dl]) => {
        setMembers(m);
        setCompanies(co.items);
        setContacts(ct.items);
        setLeads(ld.items);
        setDeals(dl.items);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (a: Activity) => {
    setEditing(a);
    setForm({
      type: a.type,
      subject: a.subject,
      description: a.description ?? "",
      dueAt: toLocalInput(a.dueAt),
      priority: a.priority,
      status: a.status,
      assignedTo: a.assignedTo ?? "",
      companyId: a.companyId ?? "",
      contactId: a.contactId ?? "",
      leadId: a.leadId ?? "",
      dealId: a.dealId ?? "",
    });
    setModalOpen(true);
  };

  const toggleComplete = async (a: Activity) => {
    const nextStatus = a.status === "completed" ? "open" : "completed";
    try {
      await apiFetch(`/api/activities/${a.id}`, { method: "PATCH", body: JSON.stringify({ status: nextStatus }) });
      toast(nextStatus === "completed" ? "Marked completed" : "Reopened activity", "success");
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Update failed", "error");
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : null,
        assignedTo: form.assignedTo || null,
        companyId: form.companyId || null,
        contactId: form.contactId || null,
        leadId: form.leadId || null,
        dealId: form.dealId || null,
      };
      if (editing) {
        await apiFetch(`/api/activities/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        toast("Activity updated", "success");
      } else {
        await apiFetch("/api/activities", { method: "POST", body: JSON.stringify(payload) });
        toast("Activity created", "success");
      }
      setModalOpen(false);
      setForm(emptyForm);
      setEditing(null);
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to save activity", "error");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!delTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/activities/${delTarget.id}`, { method: "DELETE" });
      toast("Activity deleted", "success");
      setDelTarget(null);
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not delete activity", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Activities & Tasks"
        description="Track calls, meetings, emails, notes, and follow-up tasks linked to CRM records."
        actions={<Button onClick={openCreate}><Plus className="h-4 w-4" />New activity</Button>}
      />

      <div className="flex flex-wrap gap-1 border-b border-[var(--border)]">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => { setPage(1); setTab(t.key); }}
            className={cn(
              "px-3.5 py-2 text-xs font-medium border-b-2 transition-colors",
              tab === t.key
                ? "border-[var(--primary)] text-[var(--primary)]"
                : "border-transparent text-[var(--muted-fg)] hover:text-[var(--fg)]",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-fg)]" aria-hidden />
          <Input placeholder="Search activities..." value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} className="pl-8" />
        </div>
        <Select value={typeFilter} onChange={(e) => { setPage(1); setTypeFilter(e.target.value); }} className="w-36" aria-label="Filter by type">
          <option value="">All types</option>
          {ACTIVITY_TYPES.map((t) => <option key={t} value={t} className="capitalize">{t}</option>)}
        </Select>
        <Select value={priorityFilter} onChange={(e) => { setPage(1); setPriorityFilter(e.target.value); }} className="w-36" aria-label="Filter by priority">
          <option value="">All priorities</option>
          {ACTIVITY_PRIORITIES.map((p) => <option key={p} value={p} className="capitalize">{p}</option>)}
        </Select>
      </div>

      {loading ? (
        <Card className="p-4 space-y-2.5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</Card>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-5 w-5" />}
          title="No activities here"
          description="Log a call, email, meeting, or create a new task."
          action={<Button onClick={openCreate}><Plus className="h-4 w-4" />New activity</Button>}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y divide-[var(--border)]">
            {items.map((a) => {
              const isOverdue = a.status === "open" && a.dueAt && new Date(a.dueAt).getTime() < Date.now();
              return (
                <div key={a.id} className="px-4 py-3 flex items-start justify-between gap-3 hover:bg-[var(--surface-2)]/40 transition-colors">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleComplete(a)}
                      aria-label={a.status === "completed" ? `Reopen ${a.subject}` : `Complete ${a.subject}`}
                      className="mt-0.5 text-[var(--muted-fg)] hover:text-[var(--success)]"
                    >
                      {a.status === "completed" ? (
                        <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                      ) : (
                        <Circle className="h-4 w-4" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <p className={cn("text-sm font-medium", a.status === "completed" && "line-through text-[var(--muted-fg)]")}>
                        {a.subject}
                      </p>
                      <p className="text-[11px] text-[var(--muted-fg)] mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span className="capitalize">{a.type}</span>
                        {a.dealTitle && <span>· {a.dealTitle}</span>}
                        {a.leadTitle && <span>· {a.leadTitle}</span>}
                        {a.companyName && <span>· {a.companyName}</span>}
                        {a.contactName && <span>· {a.contactName}</span>}
                        {a.assigneeName && <span>· {a.assigneeName}</span>}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Badge tone={statusTone(a.priority)}>{a.priority}</Badge>
                    {a.dueAt && (
                      <span className={cn("text-[11px] tabular-nums", isOverdue ? "text-[var(--danger)] font-semibold" : "text-[var(--muted-fg)]")}>
                        {new Date(a.dueAt).toLocaleDateString()}
                      </span>
                    )}
                    <Button variant="ghost" size="icon" aria-label={`Edit ${a.subject}`} onClick={() => openEdit(a)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Delete ${a.subject}`} onClick={() => setDelTarget(a)}>
                      <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
          <Pagination page={page} pageSize={20} total={total} onPageChange={setPage} />
        </Card>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit activity" : "New activity"}>
        <form onSubmit={save} className="space-y-3">
          <div>
            <Label htmlFor="ac-subj">Subject *</Label>
            <Input id="ac-subj" required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Follow up on proposal..." />
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <Label htmlFor="ac-type">Type</Label>
              <Select id="ac-type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                {ACTIVITY_TYPES.map((t) => <option key={t} value={t} className="capitalize">{t}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="ac-prio">Priority</Label>
              <Select id="ac-prio" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                {ACTIVITY_PRIORITIES.map((p) => <option key={p} value={p} className="capitalize">{p}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="ac-status">Status</Label>
              <Select id="ac-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {ACTIVITY_STATUSES.map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}
              </Select>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ac-due">Due date &amp; time</Label>
              <Input id="ac-due" type="datetime-local" value={form.dueAt} onChange={(e) => setForm({ ...form, dueAt: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="ac-assignee">Assigned to</Label>
              <Select id="ac-assignee" value={form.assignedTo} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}>
                <option value="">Default (me)</option>
                {members.map((m) => <option key={m.userId} value={m.userId}>{m.fullName}</option>)}
              </Select>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ac-company">Company</Label>
              <Select id="ac-company" value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}>
                <option value="">None</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="ac-contact">Contact</Label>
              <Select id="ac-contact" value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value })}>
                <option value="">None</option>
                {contacts.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
              </Select>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ac-lead">Lead</Label>
              <Select id="ac-lead" value={form.leadId} onChange={(e) => setForm({ ...form, leadId: e.target.value })}>
                <option value="">None</option>
                {leads.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="ac-deal">Deal</Label>
              <Select id="ac-deal" value={form.dealId} onChange={(e) => setForm({ ...form, dealId: e.target.value })}>
                <option value="">None</option>
                {deals.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="ac-desc">Description</Label>
            <Textarea id="ac-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>{editing ? "Save changes" : "Create activity"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!delTarget}
        onClose={() => setDelTarget(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Delete activity"
        description={`Delete "${delTarget?.subject}"?`}
      />
    </div>
  );
}
