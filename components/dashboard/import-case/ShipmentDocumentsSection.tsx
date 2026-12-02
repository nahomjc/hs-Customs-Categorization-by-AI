"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { DashButton, DashCard, DashCardHeader } from "@/components/dashboard/ui";
import type { ChecklistItem, ChecklistStatus } from "@/lib/required-documents/match";

type ChecklistResponse = {
  storageAvailable: boolean;
  storageConfigured: boolean;
  items: ChecklistItem[];
  error?: string;
};

const STATUS_OPTIONS: Array<{ id: ChecklistStatus; label: string }> = [
  { id: "received", label: "Received" },
  { id: "not_needed", label: "Not needed" },
  { id: "missing", label: "Missing" },
];

export function ShipmentDocumentsSection({ caseId }: { caseId: string }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ChecklistResponse | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/import-cases/${caseId}/required-documents`);
        const json = (await res.json()) as ChecklistResponse;
        if (!res.ok) throw new Error(json.error ?? "Could not load documents.");
        if (!cancelled) setData(json);
      } catch (error) {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "Could not load documents.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [caseId]);

  async function setStatus(item: ChecklistItem, status: ChecklistStatus) {
    setBusyKey(item.documentKey);
    try {
      const res = await fetch(`/api/import-cases/${caseId}/required-documents`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentKey: item.documentKey, status }),
      });
      const json = (await res.json()) as ChecklistResponse;
      if (!res.ok) throw new Error(json.error ?? "Could not update the document.");
      setData(json);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the document.");
    } finally {
      setBusyKey(null);
    }
  }

  async function upload(item: ChecklistItem, file: File | undefined) {
    if (!file) return;
    setBusyKey(item.documentKey);
    try {
      const form = new FormData();
      form.set("documentKey", item.documentKey);
      form.set("file", file);
      const res = await fetch(`/api/import-cases/${caseId}/required-documents/file`, {
        method: "POST",
        body: form,
      });
      const json = (await res.json()) as ChecklistResponse;
      if (!res.ok) throw new Error(json.error ?? "Could not store the file.");
      setData(json);
      toast.success("File stored");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not store the file.");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <DashCard>
      <DashCardHeader title="Documents this shipment needs" />
      <div className="space-y-4 px-5 py-5">
        <p className="text-sm text-slate-500">
          Base documents for every shipment, plus anything a chapter or code asks for.
        </p>
        {loading ? <p className="text-sm text-slate-500">Loading documents…</p> : null}
        {!loading && data && !data.storageAvailable ? (
          <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Required document tables are not in the database yet.
          </p>
        ) : null}
        {!loading && data?.storageAvailable && !data.storageConfigured ? (
          <p className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
            File storage is not set up. You can still mark each document received, not needed, or
            missing.
          </p>
        ) : null}
        {!loading && data?.storageAvailable && data.items.length === 0 ? (
          <p className="text-sm text-slate-500">No documents are required for this shipment yet.</p>
        ) : null}
        {data?.items.map((item) => (
          <article key={item.documentKey} className="rounded-2xl border border-slate-200/70 p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 space-y-1">
                <h3 className="text-sm font-semibold text-slate-900">{item.documentName}</h3>
                {item.issuingAuthority ? (
                  <p className="text-xs text-slate-500">Issued by {item.issuingAuthority}</p>
                ) : null}
                {item.note ? <p className="text-xs text-slate-500">{item.note}</p> : null}
                {item.reasons.map((reason) => (
                  <p key={reason} className="text-xs text-slate-600">
                    {reason}
                  </p>
                ))}
                {item.triggers.length > 0 ? (
                  <p className="text-xs text-slate-500">
                    {item.triggers
                      .slice(0, 5)
                      .map((trigger) => trigger.label)
                      .join(", ")}
                    {item.triggers.length > 5 ? `, and ${item.triggers.length - 5} more` : ""}
                  </p>
                ) : null}
                {item.fileName ? (
                  <a
                    href={`/api/import-cases/${caseId}/required-documents/file?documentKey=${encodeURIComponent(item.documentKey)}`}
                    className="inline-block text-xs font-semibold text-[#007bff] hover:text-[#0069d9]"
                  >
                    {item.fileName}
                  </a>
                ) : null}
              </div>
              <div className="flex flex-col gap-2 sm:items-end">
                <div className="flex flex-wrap gap-1.5">
                  {STATUS_OPTIONS.map((option) => {
                    const active = item.status === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={busyKey === item.documentKey}
                        onClick={() => void setStatus(item, option.id)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          active
                            ? "bg-[#007bff] text-white"
                            : "border border-slate-200 bg-white text-slate-600 hover:border-[#007bff]"
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
                {data.storageConfigured ? (
                  <label className="text-xs font-semibold text-[#007bff]">
                    <span className="cursor-pointer">Upload file</span>
                    <input
                      type="file"
                      className="sr-only"
                      accept=".pdf,.docx,.xlsx,.xls,.csv,.png,.jpg,.jpeg"
                      disabled={busyKey === item.documentKey}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        void upload(item, file);
                      }}
                    />
                  </label>
                ) : null}
              </div>
            </div>
          </article>
        ))}
        {data?.storageAvailable ? (
          <div className="flex justify-end">
            <DashButton
              variant="ghost"
              onClick={() => {
                setLoading(true);
                void fetch(`/api/import-cases/${caseId}/required-documents`)
                  .then(async (res) => {
                    const json = (await res.json()) as ChecklistResponse;
                    if (!res.ok) throw new Error(json.error ?? "Could not load documents.");
                    setData(json);
                  })
                  .catch((error: unknown) => {
                    toast.error(error instanceof Error ? error.message : "Could not load documents.");
                  })
                  .finally(() => setLoading(false));
              }}
            >
              Refresh
            </DashButton>
          </div>
        ) : null}
      </div>
    </DashCard>
  );
}
