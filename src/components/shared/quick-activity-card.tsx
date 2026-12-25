"use client";

import React, { useState } from "react";
import { Plus } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { ACTIVITY_TYPES } from "@/types";
import { Button, Card, Input, Select } from "@/components/ui";
import { useToast } from "@/components/ui/toast";

export function QuickActivityCard({
  companyId,
  contactId,
  leadId,
  dealId,
  onAdded,
}: {
  companyId?: string;
  contactId?: string;
  leadId?: string;
  dealId?: string;
  onAdded: () => void;
}) {
  const { toast } = useToast();
  const [type, setType] = useState("note");
  const [subject, setSubject] = useState("");
  const [saving, setSaving] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    setSaving(true);
    try {
      await apiFetch("/api/activities", {
        method: "POST",
        body: JSON.stringify({
          type,
          subject: subject.trim(),
          status: type === "note" ? "completed" : "open",
          priority: "medium",
          companyId: companyId ?? null,
          contactId: contactId ?? null,
          leadId: leadId ?? null,
          dealId: dealId ?? null,
        }),
      });
      setSubject("");
      toast("Activity logged", "success");
      onAdded();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to log activity", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-4">
      <h2 className="text-xs font-semibold mb-2">Log Activity / Note</h2>
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <Select value={type} onChange={(e) => setType(e.target.value)} className="w-28 h-9 text-xs" aria-label="Activity type">
          {ACTIVITY_TYPES.map((t) => <option key={t} value={t} className="capitalize">{t}</option>)}
        </Select>
        <Input
          placeholder="Call summary, follow-up task, or note..."
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="flex-1 min-w-[180px]"
        />
        <Button type="submit" loading={saving}><Plus className="h-4 w-4" /> Log</Button>
      </form>
    </Card>
  );
}
