"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  DashButton,
  DashCard,
  DashCardHeader,
  DashTableSkeleton,
  Skeleton,
} from "@/components/dashboard/ui";
import type { DocumentRuleInput, DocumentScope } from "@/lib/required-documents/defaults";

const fieldClass =
  "w-full min-h-10 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-[#007bff] focus:outline-none focus:ring-[3px] focus:ring-[#007bff]/12";

const SCOPES: Array<{ id: Exclude<DocumentScope, "base">; label: string; hint: string }> = [
  { id: "chapter", label: "Chapter", hint: "2 digits" },
  { id: "heading", label: "Heading", hint: "4 digits" },
  { id: "code", label: "Exact code", hint: "6–10 digits" },
];

type SettingsResponse = {
  storageAvailable: boolean;
  rules: DocumentRuleInput[];
  error?: string;
};

type DraftRule = DocumentRuleInput & { localId: string };

function draftFrom(rule: DocumentRuleInput): DraftRule {
  return { ...rule, localId: crypto.randomUUID() };
}

export function RequiredDocumentsSettingsPanel({
  readOnly = false,
}: {
  readOnly?: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [rules, setRules] = useState<DraftRule[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/dashboard/required-documents");
        const json = (await res.json()) as SettingsResponse;
        if (!res.ok) throw new Error(json.error ?? "Could not load required documents.");
        if (!cancelled) {
          setStorageAvailable(json.storageAvailable);
          setRules(json.rules.map(draftFrom));
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "Could not load required documents.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const base = rules.filter((rule) => rule.scope === "base");
  const extra = rules.filter((rule) => rule.scope !== "base");

  function update(localId: string, patch: Partial<DocumentRuleInput>) {
    setRules((current) =>
      current.map((rule) => (rule.localId === localId ? { ...rule, ...patch } : rule)),
    );
  }

  function remove(localId: string) {
    setRules((current) => current.filter((rule) => rule.localId !== localId));
  }

  async function save() {
    if (readOnly) return;
    setSaving(true);
    try {
      const res = await fetch("/api/dashboard/required-documents", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rules: rules.map(({ scope, hsKey, documentName, issuingAuthority, note }) => ({
            scope,
            hsKey,
            documentName,
            issuingAuthority,
            note,
          })),
        }),
      });
      const json = (await res.json()) as SettingsResponse;
      if (!res.ok) throw new Error(json.error ?? "Could not save required documents.");
      setRules(json.rules.map(draftFrom));
      setStorageAvailable(json.storageAvailable);
      toast.success("Required documents saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save required documents.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6" role="status" aria-busy="true" aria-label="Loading required documents">
        <Skeleton className="h-4 w-full max-w-xl" />
        <div className="rounded-3xl border border-slate-200/70 bg-white overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <Skeleton className="h-4 w-32" />
          </div>
          <div className="p-5">
            <DashTableSkeleton columns={4} rows={4} className="border-0" />
          </div>
        </div>
        <Skeleton className="h-10 w-32 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {!storageAvailable ? (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Required document tables are not in the database yet. You can review this screen, but
          saving will wait until the tables exist.
        </p>
      ) : null}

      <DashCard>
        <DashCardHeader
          title="Every shipment"
          action={
            <DashButton
              variant="secondary"
              className="!px-3 !py-1.5 text-xs"
              onClick={() =>
                setRules((current) => [
                  ...current,
                  draftFrom({
                    scope: "base",
                    hsKey: "",
                    documentName: "",
                    issuingAuthority: "",
                    note: "",
                  }),
                ])
              }
            >
              Add document
            </DashButton>
          }
        />
        <div className="space-y-4 px-5 py-5">
          <p className="text-sm text-slate-500">
            These are asked for on every shipment. The list starts with a commercial invoice,
            packing list, bill of lading or airway bill, and bank permit.
          </p>
          {base.length === 0 ? (
            <p className="text-sm text-slate-500">No base documents yet.</p>
          ) : (
            base.map((rule) => (
                <RuleFields
                  key={rule.localId}
                  rule={rule}
                  onChange={(patch) => update(rule.localId, patch)}
                  onRemove={() => remove(rule.localId)}
                />
              ))
          )}
        </div>
      </DashCard>

      <DashCard>
        <DashCardHeader
          title="For a chapter or code"
          action={
            <DashButton
              variant="secondary"
              className="!px-3 !py-1.5 text-xs"
              onClick={() =>
                setRules((current) => [
                  ...current,
                  draftFrom({
                    scope: "chapter",
                    hsKey: "",
                    documentName: "",
                    issuingAuthority: "",
                    note: "",
                  }),
                ])
              }
            >
              Add rule
            </DashButton>
          }
        />
        <div className="space-y-4 px-5 py-5">
          <p className="text-sm text-slate-500">
            Nothing is filled in here until you add it. A rule can apply to a chapter (2 digits), a
            heading (4 digits), or one exact code.
          </p>
          {extra.length === 0 ? (
            <p className="text-sm text-slate-500">No extra documents for specific codes yet.</p>
          ) : (
            extra.map((rule) => (
                <RuleFields
                  key={rule.localId}
                  rule={rule}
                  showScope
                  onChange={(patch) => update(rule.localId, patch)}
                  onRemove={() => remove(rule.localId)}
                />
              ))
          )}
        </div>
      </DashCard>

      <div className="flex justify-end">
        <DashButton onClick={() => void save()} disabled={readOnly || saving || !storageAvailable}>
          {saving ? "Saving…" : "Save documents"}
        </DashButton>
      </div>
    </div>
  );
}

function RuleFields({
  rule,
  showScope = false,
  onChange,
  onRemove,
}: {
  rule: DocumentRuleInput;
  showScope?: boolean;
  onChange: (patch: Partial<DocumentRuleInput>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-slate-200/70 p-4">
      {showScope ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-slate-600">
            Applies to
            <select
              value={rule.scope}
              onChange={(event) => onChange({ scope: event.target.value as DocumentScope })}
              className={`${fieldClass} mt-1`}
            >
              {SCOPES.map((scope) => (
                <option key={scope.id} value={scope.id}>
                  {scope.label} ({scope.hint})
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Code digits
            <input
              value={rule.hsKey}
              onChange={(event) => onChange({ hsKey: event.target.value })}
              inputMode="numeric"
              className={`${fieldClass} mt-1`}
              placeholder={rule.scope === "chapter" ? "30" : rule.scope === "heading" ? "3004" : "30049011"}
            />
          </label>
        </div>
      ) : null}
      <label className="block text-xs font-medium text-slate-600">
        Document name
        <input
          value={rule.documentName}
          onChange={(event) => onChange({ documentName: event.target.value })}
          className={`${fieldClass} mt-1`}
        />
      </label>
      <label className="block text-xs font-medium text-slate-600">
        Issuing authority
        <input
          value={rule.issuingAuthority}
          onChange={(event) => onChange({ issuingAuthority: event.target.value })}
          className={`${fieldClass} mt-1`}
          placeholder="Optional"
        />
      </label>
      <label className="block text-xs font-medium text-slate-600">
        Note
        <textarea
          value={rule.note}
          onChange={(event) => onChange({ note: event.target.value })}
          rows={2}
          className={`${fieldClass} mt-1`}
          placeholder="Optional"
        />
      </label>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onRemove}
          className="text-xs font-semibold text-slate-500 hover:text-slate-800"
        >
          Remove
        </button>
      </div>
    </div>
  );
}
