"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  DashButton,
  DashCard,
  DashCardHeader,
  dashDateInputClass,
} from "@/components/dashboard/ui";
import type { SurtaxMode, TaxScopeType } from "@/lib/import-taxes/types";

const fieldClass =
  "w-full min-h-10 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-[#007bff] focus:outline-none focus:ring-[3px] focus:ring-[#007bff]/12";

type ExceptionDraft = {
  scopeType: TaxScopeType;
  scopeCode: string;
  excisePercent: string;
  vatExempt: boolean;
  surtaxExempt: boolean;
  levyExempt: boolean;
  withholdingExempt: boolean;
  effectiveFrom: string;
};

type TaxSettingsResponse = {
  storageAvailable: boolean;
  suggestedEffectiveFrom: string;
  policySource: "saved" | "standard";
  effectiveFrom: string | null;
  vatPercent: number;
  surtaxPercent: number;
  surtaxMode: SurtaxMode;
  surtaxDutyThresholdPercent: number;
  welfareLevyPercent: number;
  withholdingPercent: number;
  priceRiskThresholdPercent: number;
  exceptions: Array<{
    scopeType: TaxScopeType;
    scopeCode: string;
    excisePercent: number | null;
    vatExempt: boolean;
    surtaxExempt: boolean;
    levyExempt: boolean;
    withholdingExempt: boolean;
    effectiveFrom: string;
  }>;
  appliedSource: "saved" | "standard";
  appliedEffectiveFrom: string | null;
  customsUrl: string;
  error?: string;
};

export function ImportTaxesSettingsPanel({ readOnly = false }: { readOnly?: boolean }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [data, setData] = useState<TaxSettingsResponse | null>(null);
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [vatPercent, setVatPercent] = useState("15");
  const [surtaxPercent, setSurtaxPercent] = useState("10");
  const [surtaxMode, setSurtaxMode] = useState<SurtaxMode>("all_imports");
  const [threshold, setThreshold] = useState("25");
  const [levyPercent, setLevyPercent] = useState("3");
  const [withholdingPercent, setWithholdingPercent] = useState("3");
  const [priceRiskPercent, setPriceRiskPercent] = useState("70");
  const [exceptions, setExceptions] = useState<ExceptionDraft[]>([]);

  function apply(json: TaxSettingsResponse) {
    setData(json);
    setEffectiveFrom(json.effectiveFrom ?? json.suggestedEffectiveFrom);
    setVatPercent(String(json.vatPercent));
    setSurtaxPercent(String(json.surtaxPercent));
    setSurtaxMode(json.surtaxMode);
    setThreshold(String(json.surtaxDutyThresholdPercent));
    setLevyPercent(String(json.welfareLevyPercent));
    setWithholdingPercent(String(json.withholdingPercent));
    setPriceRiskPercent(String(json.priceRiskThresholdPercent));
    setExceptions(
      json.exceptions.map((row) => ({
        scopeType: row.scopeType,
        scopeCode: row.scopeCode,
        excisePercent: row.excisePercent == null ? "" : String(row.excisePercent),
        vatExempt: row.vatExempt,
        surtaxExempt: row.surtaxExempt,
        levyExempt: row.levyExempt,
        withholdingExempt: row.withholdingExempt,
        effectiveFrom: row.effectiveFrom,
      })),
    );
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch("/api/dashboard/import-taxes");
        const json = (await res.json()) as TaxSettingsResponse;
        if (!res.ok) throw new Error(json.error ?? "Could not load import taxes");
        if (!cancelled) apply(json);
      } catch (error) {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "Could not load import taxes");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function save() {
    if (readOnly) return;
    const vat = Number(vatPercent);
    const surtax = Number(surtaxPercent);
    const dutyThreshold = Number(threshold);
    const levy = Number(levyPercent);
    const withholding = Number(withholdingPercent);
    const risk = Number(priceRiskPercent);
    if ([vat, surtax, dutyThreshold, levy, withholding, risk].some((n) => !Number.isFinite(n))) {
      toast.error("Enter each rate as a number.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/dashboard/import-taxes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          effectiveFrom,
          vatPercent: vat,
          surtaxPercent: surtax,
          surtaxMode,
          surtaxDutyThresholdPercent: dutyThreshold,
          welfareLevyPercent: levy,
          withholdingPercent: withholding,
          priceRiskThresholdPercent: risk,
          exceptions: exceptions.map((row) => ({
            scopeType: row.scopeType,
            scopeCode: row.scopeCode,
            excisePercent: row.excisePercent.trim() === "" ? null : Number(row.excisePercent),
            vatExempt: row.vatExempt,
            surtaxExempt: row.surtaxExempt,
            levyExempt: row.levyExempt,
            withholdingExempt: row.withholdingExempt,
            effectiveFrom: row.effectiveFrom || effectiveFrom,
          })),
        }),
      });
      const json = (await res.json()) as TaxSettingsResponse;
      if (!res.ok) throw new Error(json.error ?? "Could not save");
      apply(json);
      toast.success("Import tax rates saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Loading import taxes…</p>;
  }
  if (!data) {
    return <p className="text-sm text-slate-500">Import tax rates could not be loaded.</p>;
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">
        These starting rates come from public guides. Confirm them with Customs
        before you rely on a declaration.{" "}
        <a
          href={data.customsUrl}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-[#007bff] hover:text-[#0069d9]"
        >
          Ethiopian Customs Commission
        </a>
      </p>
      {data.policySource === "saved" ? (
        <p className="text-sm text-slate-700">
          Saved rates apply from {data.effectiveFrom}.
          {data.appliedSource === "standard"
            ? " Declarations still use the standard rates until that date."
            : data.appliedEffectiveFrom && data.appliedEffectiveFrom !== data.effectiveFrom
              ? ` Declarations today use the rates from ${data.appliedEffectiveFrom}.`
              : ""}
        </p>
      ) : (
        <p className="text-sm text-slate-700">
          {data.storageAvailable
            ? "These are the standard rates. Save them after you confirm the figures."
            : "The tax tables are not in the database yet, so these standard rates are shown and cannot be saved."}
        </p>
      )}

      <DashCard>
        <DashCardHeader title="Standard rates" />
        <div className="space-y-4 px-5 py-5">
          <label className="block max-w-xs">
            <span className="mb-1.5 block text-xs font-medium text-slate-600">Effective from</span>
            <input
              type="date"
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              className={dashDateInputClass}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <RateField label="VAT %" hint="Charged on CIF + duty + excise" value={vatPercent} onChange={setVatPercent} />
            <RateField label="Surtax %" hint="Charged on CIF + duty + excise + VAT" value={surtaxPercent} onChange={setSurtaxPercent} />
            <RateField label="Social welfare levy %" hint="Charged on the CIF value" value={levyPercent} onChange={setLevyPercent} />
            <RateField label="Withholding %" hint="Charged on the CIF value" value={withholdingPercent} onChange={setWithholdingPercent} />
            <RateField
              label="Price warning %"
              hint="Warn when the invoice unit price is below this share of a past assessed price"
              value={priceRiskPercent}
              onChange={setPriceRiskPercent}
            />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-slate-600">When surtax applies</legend>
            <label className="flex items-center gap-2 text-sm text-slate-800">
              <input
                type="radio"
                name="surtax-mode"
                checked={surtaxMode === "all_imports"}
                onChange={() => setSurtaxMode("all_imports")}
              />
              All imports
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-800">
              <input
                type="radio"
                name="surtax-mode"
                checked={surtaxMode === "duty_threshold"}
                onChange={() => setSurtaxMode("duty_threshold")}
              />
              Only when the duty rate is at least
              <input
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                className="w-24 rounded-xl border border-gray-200 px-3 py-1.5 text-sm focus:border-[#007bff] focus:outline-none focus:ring-[3px] focus:ring-[#007bff]/12"
                aria-label="Duty rate threshold percent"
              />
              %
            </label>
            <p className="text-xs text-slate-500">
              Public guides disagree on this. The threshold starts at 25%.
            </p>
          </fieldset>
          <p className="text-xs text-slate-500">
            Customs duty uses the tariff rate on the approved HS code. Excise has
            no standard rate — set it on a code below when it applies.
          </p>
        </div>
      </DashCard>

      <DashCard>
        <DashCardHeader
          title="Rates by code"
          action={
            <DashButton
              variant="secondary"
              className="!px-3 !py-1.5 text-xs"
              onClick={() =>
                setExceptions((rows) => [
                  ...rows,
                  {
                    scopeType: "chapter",
                    scopeCode: "",
                    excisePercent: "",
                    vatExempt: false,
                    surtaxExempt: false,
                    levyExempt: false,
                    withholdingExempt: false,
                    effectiveFrom: effectiveFrom,
                  },
                ])
              }
            >
              Add a code
            </DashButton>
          }
        />
        {exceptions.length === 0 ? (
          <p className="px-5 py-5 text-sm text-slate-500">
            No code exceptions yet. Excise stays unset, and VAT, surtax, the levy
            and withholding use the rates above.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[52rem] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  <th className="px-4 py-3">Code</th>
                  <th className="px-3 py-3">Excise %</th>
                  <th className="px-3 py-3">Exempt</th>
                  <th className="px-3 py-3">From</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {exceptions.map((row, index) => (
                  <tr key={`${row.scopeType}-${index}`} className="border-b border-slate-100">
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <select
                          value={row.scopeType}
                          onChange={(e) =>
                            updateException(index, {
                              scopeType: e.target.value === "hs_code" ? "hs_code" : "chapter",
                            })
                          }
                          className="rounded-xl border border-gray-200 bg-white px-2 py-2 text-sm"
                          aria-label="Code type"
                        >
                          <option value="chapter">Chapter</option>
                          <option value="hs_code">HS code</option>
                        </select>
                        <input
                          value={row.scopeCode}
                          onChange={(e) => updateException(index, { scopeCode: e.target.value })}
                          className={fieldClass}
                          aria-label={row.scopeType === "chapter" ? "Chapter" : "HS code"}
                        />
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        value={row.excisePercent}
                        onChange={(e) => updateException(index, { excisePercent: e.target.value })}
                        className="w-24 rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-[#007bff] focus:outline-none focus:ring-[3px] focus:ring-[#007bff]/12"
                        aria-label="Excise percent"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-3 text-xs text-slate-700">
                        <ExemptToggle label="VAT" checked={row.vatExempt} onChange={(vatExempt) => updateException(index, { vatExempt })} />
                        <ExemptToggle label="Surtax" checked={row.surtaxExempt} onChange={(surtaxExempt) => updateException(index, { surtaxExempt })} />
                        <ExemptToggle label="Levy" checked={row.levyExempt} onChange={(levyExempt) => updateException(index, { levyExempt })} />
                        <ExemptToggle label="Withholding" checked={row.withholdingExempt} onChange={(withholdingExempt) => updateException(index, { withholdingExempt })} />
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="date"
                        value={row.effectiveFrom}
                        onChange={(e) => updateException(index, { effectiveFrom: e.target.value })}
                        className={dashDateInputClass}
                        aria-label="Exception effective from"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        className="text-xs font-semibold text-[#007bff] hover:text-[#0069d9]"
                        onClick={() => setExceptions((rows) => rows.filter((_, i) => i !== index))}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DashCard>

      <DashButton onClick={() => void save()} disabled={readOnly || saving || !data.storageAvailable}>
        {saving ? "Saving…" : "Save rates"}
      </DashButton>
    </div>
  );

  function updateException(index: number, patch: Partial<ExceptionDraft>) {
    setExceptions((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }
}

function RateField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-slate-600">{label}</span>
      <input
        type="number"
        min={0}
        max={100}
        step="0.01"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={fieldClass}
      />
      <span className="mt-1 block text-xs text-slate-500">{hint}</span>
    </label>
  );
}

function ExemptToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="inline-flex items-center gap-1.5">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}
