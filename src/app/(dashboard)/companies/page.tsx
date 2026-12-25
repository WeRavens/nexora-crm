"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Building2, Plus, Search, Pencil, Trash2 } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { apiFetch, ApiError } from "@/lib/api/client";
import { formatCurrency } from "@/lib/utils/currency";
import { useOrgConfig } from "@/components/providers/org-config";
import { Button, ConfirmDialog, EmptyState, FieldError, Input, Label, Modal, PageHeader, Textarea } from "@/components/ui";
import { DataTable } from "@/components/shared/data-table";
import { CsvImportModal } from "@/components/shared/csv-import-modal";
import { useToast } from "@/components/ui/toast";
import { Upload } from "lucide-react";

interface Company {
  id: string;
  name: string;
  website: string | null;
  industry: string | null;
  phone: string | null;
  city: string | null;
  country: string | null;
  address: string | null;
  description: string | null;
  contactCount: number;
  dealCount: number;
  openValueCents: number;
}

const emptyForm = { name: "", website: "", industry: "", phone: "", city: "", country: "", address: "", description: "" };

export default function CompaniesPage() {
  const { toast } = useToast();
  const { defaultCurrency } = useOrgConfig();
  const [importOpen, setImportOpen] = useState(false);
  const [items, setItems] = useState<Company[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [industryFilter, setIndustryFilter] = useState("");
  const [countryFilter, setCountryFilter] = useState("");
  const [sort, setSort] = useState("name");
  const [dir, setDir] = useState<"asc" | "desc">("asc");
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [delTarget, setDelTarget] = useState<Company | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "15", sort, dir });
      if (q.trim()) qs.set("q", q.trim());
      if (industryFilter.trim()) qs.set("industry", industryFilter.trim());
      if (countryFilter.trim()) qs.set("country", countryFilter.trim());
      const res = await apiFetch<{ items: Company[]; total: number }>(`/api/companies?${qs}`);
      setItems(res.items);
      setTotal(res.total);
    } catch (e: any) {
      toast(e.message || "Failed to load companies", "error");
    } finally {
      setLoading(false);
    }
  }, [page, q, industryFilter, countryFilter, sort, dir, toast]);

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

  const openEdit = (c: Company) => {
    setEditing(c);
    setForm({
      name: c.name,
      website: c.website ?? "",
      industry: c.industry ?? "",
      phone: c.phone ?? "",
      city: c.city ?? "",
      country: c.country ?? "",
      address: c.address ?? "",
      description: c.description ?? "",
    });
    setFields({});
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFields({});
    try {
      if (editing) {
        await apiFetch(`/api/companies/${editing.id}`, { method: "PATCH", body: JSON.stringify(form) });
        toast("Company updated", "success");
      } else {
        await apiFetch("/api/companies", { method: "POST", body: JSON.stringify(form) });
        toast("Company created", "success");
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
      await apiFetch(`/api/companies/${delTarget.id}`, { method: "DELETE" });
      toast("Company deleted", "success");
      setDelTarget(null);
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not delete company", "error");
    } finally {
      setDeleting(false);
    }
  };

  const columns: ColumnDef<Company>[] = [
    {
      header: "Company",
      meta: { sortKey: "name" },
      cell: ({ row }) => (
        <Link href={`/companies/${row.original.id}`} className="font-semibold text-[var(--primary)] hover:underline">
          {row.original.name}
        </Link>
      ),
    },
    { header: "Industry", meta: { sortKey: "industry" }, cell: ({ row }) => row.original.industry || "—" },
    {
      header: "Location",
      meta: { sortKey: "country" },
      cell: ({ row }) => [row.original.city, row.original.country].filter(Boolean).join(", ") || "—",
    },
    { header: "Contacts", cell: ({ row }) => <span className="tabular-nums">{row.original.contactCount}</span> },
    { header: "Deals", cell: ({ row }) => <span className="tabular-nums">{row.original.dealCount}</span> },
    {
      header: "Open Pipeline",
      cell: ({ row }) => <span className="tabular-nums font-medium">{formatCurrency(row.original.openValueCents, defaultCurrency)}</span>,
    },
    {
      header: "",
      id: "actions",
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="icon" aria-label={`Edit ${row.original.name}`} onClick={() => openEdit(row.original)}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" aria-label={`Delete ${row.original.name}`} onClick={() => setDelTarget(row.original)}>
            <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Companies"
        description="Manage B2B accounts, contacts, and open pipeline value."
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Import CSV
            </Button>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              New company
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-fg)]" aria-hidden />
          <Input
            placeholder="Search companies..."
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            className="pl-8"
          />
        </div>
        <Input
          placeholder="Industry..."
          aria-label="Filter by industry"
          value={industryFilter}
          onChange={(e) => {
            setPage(1);
            setIndustryFilter(e.target.value);
          }}
          className="w-40"
        />
        <Input
          placeholder="Country..."
          aria-label="Filter by country"
          value={countryFilter}
          onChange={(e) => {
            setPage(1);
            setCountryFilter(e.target.value);
          }}
          className="w-36"
        />
        {(q || industryFilter || countryFilter) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setPage(1);
              setQ("");
              setIndustryFilter("");
              setCountryFilter("");
            }}
          >
            Clear
          </Button>
        )}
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
            icon={<Building2 className="h-5 w-5" />}
            title="No companies yet"
            description="Create your first company account to link contacts, leads, and deals."
            action={<Button onClick={openCreate}><Plus className="h-4 w-4" />New company</Button>}
          />
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit company" : "New company"}>
        <form onSubmit={save} className="space-y-3">
          <div>
            <Label htmlFor="co-name">Company name *</Label>
            <Input id="co-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <FieldError message={fields.name} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="co-industry">Industry</Label>
              <Input id="co-industry" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="co-phone">Phone</Label>
              <Input id="co-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div>
            <Label htmlFor="co-website">Website</Label>
            <Input id="co-website" placeholder="https://..." value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
            <FieldError message={fields.website} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="co-city">City</Label>
              <Input id="co-city" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="co-country">Country</Label>
              <Input id="co-country" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
            </div>
          </div>
          <div>
            <Label htmlFor="co-desc">Description</Label>
            <Textarea id="co-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>{editing ? "Save changes" : "Create company"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!delTarget}
        onClose={() => setDelTarget(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Delete company"
        description={`Delete "${delTarget?.name}"? Companies with linked contacts, deals, or leads are protected from deletion.`}
      />
      <CsvImportModal open={importOpen} onClose={() => setImportOpen(false)} entity="companies" onImported={load} />
    </div>
  );
}
