"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { useOrgConfig } from "@/components/providers/org-config";
import { Badge, Button, Card, ConfirmDialog, EmptyState, PageHeader, Select, Skeleton } from "@/components/ui";
import { useToast } from "@/components/ui/toast";

interface TrashItem {
  entity: "companies" | "contacts" | "leads" | "deals" | "activities";
  id: string;
  label: string;
  deletedAt: string;
}

export default function TrashPage() {
  const { toast } = useToast();
  const { role } = useOrgConfig();
  const [entity, setEntity] = useState("");
  const [items, setItems] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [purgeTarget, setPurgeTarget] = useState<TrashItem | null>(null);
  const [purging, setPurging] = useState(false);

  const canPurge = role === "owner" || role === "admin";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = entity ? `?entity=${encodeURIComponent(entity)}` : "";
      setItems(await apiFetch<TrashItem[]>(`/api/trash${qs}`));
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to load trash", "error");
    } finally {
      setLoading(false);
    }
  }, [entity, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const restore = async (item: TrashItem) => {
    try {
      await apiFetch("/api/trash/restore", { method: "POST", body: JSON.stringify({ entity: item.entity, id: item.id }) });
      toast(`Restored "${item.label}"`, "success");
      load();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Restore failed", "error");
    }
  };

  const confirmPurge = async () => {
    if (!purgeTarget) return;
    setPurging(true);
    try {
      await apiFetch("/api/trash/purge", { method: "DELETE", body: JSON.stringify({ entity: purgeTarget.entity, id: purgeTarget.id }) });
      toast("Deleted permanently", "success");
      setPurgeTarget(null);
      load();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not purge item", "error");
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Trash & Recovery"
        description="Restore deleted CRM records or permanently remove them."
        actions={
          <Select value={entity} onChange={(e) => setEntity(e.target.value)} className="w-40" aria-label="Filter entity">
            <option value="">All entities</option>
            <option value="companies">Companies</option>
            <option value="contacts">Contacts</option>
            <option value="leads">Leads</option>
            <option value="deals">Deals</option>
            <option value="activities">Activities</option>
          </Select>
        }
      />

      {loading ? (
        <Card className="p-4 space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</Card>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Trash2 className="h-5 w-5" />}
          title="Trash is empty"
          description="Deleted companies, contacts, leads, deals, and activities will appear here for recovery."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y divide-[var(--border)]">
            {items.map((item) => (
              <div key={`${item.entity}-${item.id}`} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{item.label}</p>
                  <p className="text-[11px] text-[var(--muted-fg)] flex items-center gap-2 mt-0.5">
                    <Badge>{item.entity}</Badge>
                    <span>Deleted {new Date(item.deletedAt).toLocaleString()}</span>
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button variant="outline" size="sm" onClick={() => restore(item)}>
                    <RotateCcw className="h-3.5 w-3.5" /> Restore
                  </Button>
                  {canPurge && (
                    <Button variant="ghost" size="icon" aria-label={`Delete ${item.label} permanently`} onClick={() => setPurgeTarget(item)}>
                      <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={!!purgeTarget}
        onClose={() => setPurgeTarget(null)}
        onConfirm={confirmPurge}
        loading={purging}
        confirmLabel="Delete forever"
        title="Permanently delete item"
        description={`This will permanently erase "${purgeTarget?.label}" and cannot be undone.`}
      />
    </div>
  );
}
