"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Users, Plus, Search, Pencil, Trash2, Upload } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { apiFetch, ApiError } from "@/lib/api/client";
import { Button, ConfirmDialog, EmptyState, FieldError, Input, Label, Modal, PageHeader, Select, Textarea } from "@/components/ui";
import { DataTable } from "@/components/shared/data-table";
import { CsvImportModal } from "@/components/shared/csv-import-modal";
import { useToast } from "@/components/ui/toast";

interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  source: string | null;
  notes: string | null;
  companyId: string | null;
  companyName: string | null;
  ownerId: string | null;
  ownerName: string | null;
}

const emptyForm = { firstName: "", lastName: "", email: "", phone: "", jobTitle: "", source: "website", companyId: "", ownerId: "", notes: "" };

export default function ContactsPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<Contact[]>([]);
  const [companies, setCompanies] = useState<Array<{ id: string; name: string }>>([]);
  const [members, setMembers] = useState<Array<{ userId: string; fullName: string }>>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");
  const [sort, setSort] = useState("createdAt");
  const [dir, setDir] = useState<"asc" | "desc">("desc");
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [delTarget, setDelTarget] = useState<Contact | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "15", sort, dir });
      if (q.trim()) qs.set("q", q.trim());
      if (companyFilter) qs.set("companyId", companyFilter);
      if (ownerFilter) qs.set("ownerId", ownerFilter);
      const res = await apiFetch<{ items: Contact[]; total: number }>(`/api/contacts?${qs}`);
      setItems(res.items);
      setTotal(res.total);
    } catch (e: any) {
      toast(e.message || "Failed to load contacts", "error");
    } finally {
      setLoading(false);
    }
  }, [page, q, companyFilter, ownerFilter, sort, dir, toast]);

  useEffect(() => {
    apiFetch<{ items: Array<{ id: string; name: string }> }>("/api/companies?pageSize=100")
      .then((r) => setCompanies(r.items))
      .catch(() => {});
    apiFetch<Array<{ userId: string; fullName: string }>>("/api/organizations/members")
      .then(setMembers)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFields({});
    setModalOpen(true);
  };

  const openEdit = (c: Contact) => {
    setEditing(c);
    setForm({
      firstName: c.firstName,
      lastName: c.lastName,
      email: c.email ?? "",
      phone: c.phone ?? "",
      jobTitle: c.jobTitle ?? "",
      source: c.source ?? "",
      companyId: c.companyId ?? "",
      ownerId: c.ownerId ?? "",
      notes: c.notes ?? "",
    });
    setFields({});
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFields({});
    try {
      const payload = { ...form, companyId: form.companyId || null, ownerId: form.ownerId || null, email: form.email || null };
      if (editing) {
        await apiFetch(`/api/contacts/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        toast("Contact updated", "success");
      } else {
        await apiFetch("/api/contacts", { method: "POST", body: JSON.stringify(payload) });
        toast("Contact created", "success");
      }
      setModalOpen(false);
      load();
    } catch (err) {
      if (err instanceof ApiError) {
        setFields(err.fields ?? {});
        toast(err.message, "error");
      }
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!delTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/contacts/${delTarget.id}`, { method: "DELETE" });
      toast("Contact deleted", "success");
      setDelTarget(null);
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not delete contact", "error");
    } finally {
      setDeleting(false);
    }
  };

  const columns: ColumnDef<Contact>[] = [
    {
      header: "Name",
      meta: { sortKey: "name" },
      cell: ({ row }) => (
        <Link href={`/contacts/${row.original.id}`} className="font-semibold text-[var(--primary)] hover:underline">
          {row.original.firstName} {row.original.lastName}
        </Link>
      ),
    },
    { header: "Email", meta: { sortKey: "email" }, cell: ({ row }) => row.original.email || "—" },
    { header: "Job Title", cell: ({ row }) => row.original.jobTitle || "—" },
    {
      header: "Company",
      meta: { sortKey: "company" },
      cell: ({ row }) =>
        row.original.companyId ? (
          <Link href={`/companies/${row.original.companyId}`} className="hover:underline">
            {row.original.companyName}
          </Link>
        ) : (
          "—"
        ),
    },
    { header: "Owner", cell: ({ row }) => row.original.ownerName || "Unassigned" },
    {
      header: "",
      id: "actions",
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="icon" aria-label={`Edit ${row.original.firstName}`} onClick={() => openEdit(row.original)}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" aria-label={`Delete ${row.original.firstName}`} onClick={() => setDelTarget(row.original)}>
            <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Contacts"
        description="People directory with duplicate email protection per organization."
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Import CSV
            </Button>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              New contact
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-fg)]" aria-hidden />
          <Input
            placeholder="Search contacts..."
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            className="pl-8"
          />
        </div>
        <Select
          value={companyFilter}
          onChange={(e) => {
            setPage(1);
            setCompanyFilter(e.target.value);
          }}
          className="w-48"
          aria-label="Filter by company"
        >
          <option value="">All companies</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
        <Select
          value={ownerFilter}
          onChange={(e) => {
            setPage(1);
            setOwnerFilter(e.target.value);
          }}
          className="w-44"
          aria-label="Filter by owner"
        >
          <option value="">All owners</option>
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>{m.fullName}</option>
          ))}
        </Select>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={loading}
        page={page}
        pageSize={15}
        total={total}
        onPageChange={setPage}
        sort={sort}
        dir={dir}
        onSortChange={(f) => {
          if (sort === f) setDir((d) => (d === "asc" ? "desc" : "asc"));
          else {
            setSort(f);
            setDir("asc");
          }
        }}
        emptyState={
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No contacts found"
            description="Add a contact or adjust your search filters."
            action={<Button onClick={openCreate}><Plus className="h-4 w-4" />New contact</Button>}
          />
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit contact" : "New contact"}>
        <form onSubmit={save} className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ct-first">First name *</Label>
              <Input id="ct-first" required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
              <FieldError message={fields.firstName} />
            </div>
            <div>
              <Label htmlFor="ct-last">Last name *</Label>
              <Input id="ct-last" required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
              <FieldError message={fields.lastName} />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ct-email">Email</Label>
              <Input id="ct-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <FieldError message={fields.email} />
            </div>
            <div>
              <Label htmlFor="ct-phone">Phone</Label>
              <Input id="ct-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ct-title">Job title</Label>
              <Input id="ct-title" value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="ct-company">Company</Label>
              <Select id="ct-company" value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}>
                <option value="">No company</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="ct-owner">Owner</Label>
            <Select id="ct-owner" value={form.ownerId} onChange={(e) => setForm({ ...form, ownerId: e.target.value })}>
              <option value="">Default (me)</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>{m.fullName}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="ct-notes">Notes</Label>
            <Textarea id="ct-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>{editing ? "Save changes" : "Create contact"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!delTarget}
        onClose={() => setDelTarget(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Delete contact"
        description={`Delete "${delTarget?.firstName} ${delTarget?.lastName}"? Contacts linked to deals or leads cannot be deleted.`}
      />
      <CsvImportModal open={importOpen} onClose={() => setImportOpen(false)} entity="contacts" onImported={load} />
    </div>
  );
}
