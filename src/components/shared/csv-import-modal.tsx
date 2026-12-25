"use client";

import React, { useState } from "react";
import { Upload } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { parseCsv } from "@/lib/utils/csv";
import { Button, Modal, Select } from "@/components/ui";
import { useToast } from "@/components/ui/toast";

interface FieldDef {
  key: string;
  label: string;
  required?: boolean;
  aliases: string[];
}

const ENTITY_FIELDS: Record<"companies" | "contacts" | "leads", FieldDef[]> = {
  companies: [
    { key: "name", label: "Company Name", required: true, aliases: ["name", "company", "company_name"] },
    { key: "industry", label: "Industry", aliases: ["industry", "sector"] },
    { key: "website", label: "Website", aliases: ["website", "url", "domain"] },
    { key: "phone", label: "Phone", aliases: ["phone", "tel"] },
    { key: "city", label: "City", aliases: ["city"] },
    { key: "country", label: "Country", aliases: ["country"] },
    { key: "tags", label: "Tags", aliases: ["tags", "tag"] },
  ],
  contacts: [
    { key: "firstName", label: "First Name", required: true, aliases: ["firstname", "first_name", "first name"] },
    { key: "lastName", label: "Last Name", required: true, aliases: ["lastname", "last_name", "last name"] },
    { key: "email", label: "Email", aliases: ["email", "email_address"] },
    { key: "phone", label: "Phone", aliases: ["phone", "mobile"] },
    { key: "jobTitle", label: "Job Title", aliases: ["jobtitle", "job_title", "title", "role"] },
    { key: "tags", label: "Tags", aliases: ["tags", "tag"] },
  ],
  leads: [
    { key: "title", label: "Lead Title", required: true, aliases: ["title", "lead", "name"] },
    { key: "contactName", label: "Contact Name", aliases: ["contactname", "contact_name", "contact"] },
    { key: "contactEmail", label: "Contact Email", aliases: ["contactemail", "contact_email", "email"] },
    { key: "companyName", label: "Company Name", aliases: ["companyname", "company_name", "company"] },
    { key: "source", label: "Source", aliases: ["source", "lead_source"] },
    { key: "status", label: "Status", aliases: ["status"] },
    { key: "estimatedValue", label: "Estimated Value", aliases: ["estimatedvalue", "value", "amount"] },
    { key: "tags", label: "Tags", aliases: ["tags", "tag"] },
  ],
};

export function CsvImportModal({
  open,
  onClose,
  entity,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  entity: "companies" | "contacts" | "leads";
  onImported: () => void;
}) {
  const { toast } = useToast();
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<{ imported: number; skipped: number; errors: Array<{ row: number; message: string }> } | null>(null);

  const fields = ENTITY_FIELDS[entity];

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSummary(null);
    const text = await file.text();
    const parsed = parseCsv(text);
    if (parsed.length < 2) {
      toast("CSV must include a header row and at least one data row.", "error");
      return;
    }
    const hdr = parsed[0];
    setHeaders(hdr);
    setRows(parsed.slice(1, 501));
    const auto: Record<string, number> = {};
    for (const f of fields) {
      const idx = hdr.findIndex((h) => f.aliases.includes(h.toLowerCase().trim()));
      if (idx >= 0) auto[f.key] = idx;
    }
    setMapping(auto);
  };

  const runImport = async () => {
    setImporting(true);
    try {
      const mapped = rows.map((r) => {
        const obj: Record<string, string> = {};
        for (const f of fields) {
          const idx = mapping[f.key];
          if (idx !== undefined && idx >= 0 && r[idx] !== undefined) obj[f.key] = r[idx];
        }
        return obj;
      });
      const res = await apiFetch<{ imported: number; skipped: number; errors: Array<{ row: number; message: string }> }>("/api/import", {
        method: "POST",
        body: JSON.stringify({ entity, rows: mapped }),
      });
      setSummary(res);
      toast(`Imported ${res.imported} record(s)`, "success");
      onImported();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Import failed", "error");
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Import ${entity} CSV`} description="Upload a CSV file (up to 500 rows) and map columns to NEXORA fields.">
      <div className="space-y-4">
        <label className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-[var(--border)] p-5 cursor-pointer hover:border-[var(--primary)]/50 transition-colors">
          <Upload className="h-5 w-5 text-[var(--muted-fg)] mb-1.5" />
          <span className="text-xs font-medium">{rows.length > 0 ? `${rows.length} rows ready (click to replace)` : "Click to choose a .csv file"}</span>
          <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
        </label>

        {headers.length > 0 && !summary && (
          <div className="space-y-2">
            <p className="text-xs font-semibold">Column Mapping</p>
            {fields.map((f) => (
              <div key={f.key} className="flex items-center justify-between gap-3 text-xs">
                <span>
                  {f.label} {f.required && <span className="text-[var(--danger)]">*</span>}
                </span>
                <Select
                  value={mapping[f.key] ?? -1}
                  onChange={(e) => setMapping((prev) => ({ ...prev, [f.key]: Number(e.target.value) }))}
                  className="w-48 h-8 text-xs"
                >
                  <option value={-1}>Skip</option>
                  {headers.map((h, i) => (
                    <option key={i} value={i}>{h}</option>
                  ))}
                </Select>
              </div>
            ))}
          </div>
        )}

        {summary && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-3 text-xs space-y-1">
            <p className="font-semibold text-[var(--success)]">Imported: {summary.imported}</p>
            <p className="text-[var(--muted-fg)]">Skipped (duplicates): {summary.skipped}</p>
            {summary.errors.length > 0 && (
              <div className="text-[var(--danger)] pt-1">
                <p className="font-semibold">Errors ({summary.errors.length}):</p>
                {summary.errors.slice(0, 5).map((e) => (
                  <p key={e.row}>Row {e.row}: {e.message}</p>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
          {!summary && (
            <Button type="button" disabled={rows.length === 0} loading={importing} onClick={runImport}>
              Import {rows.length > 0 ? `${rows.length} rows` : ""}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
