"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { DashButton, Skeleton } from "@/components/dashboard/ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  GroupTaxView,
  MoneyMode,
  PriceRiskView,
  TaxBasisView,
  TaxEstimateView,
} from "@/lib/import-taxes/types";
import { FREIGHT_INSURANCE_MISSING } from "@/lib/import-taxes/types";

const fieldClass =
  "w-full min-h-10 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-[#007bff] focus:outline-none focus:ring-[3px] focus:ring-[#007bff]/12";

type DeclarationTaxSectionProps = {
  estimate: TaxEstimateView | null;
  loading: boolean;
  loadError?: string | null;
};

/** Summary totals on the grouping step; freight/insurance entry is in {@link DutyAndTaxInputsDialog}. */
export function DeclarationTaxSection({
  estimate,
  loading,
  loadError,
}: DeclarationTaxSectionProps) {
  return (
    <section className="border-b border-slate-100 px-5 py-4">
      <h3 className="text-sm font-semibold text-slate-900">Estimated duty and tax</h3>
      <p className="mt-1 text-sm text-slate-600">
        CIF is invoice value plus freight and insurance. Use{" "}
        <span className="font-medium text-slate-800">Duty and tax</span> above to
        enter figures; nothing is assumed when a field is left blank.
      </p>
      {loading ? (
        <div className="mt-3 flex flex-wrap gap-2" aria-busy="true">
          <Skeleton className="h-7 w-44 rounded-full" />
          <Skeleton className="h-7 w-56 rounded-full" />
        </div>
      ) : null}
      {loadError ? <p className="mt-3 text-sm text-amber-800">{loadError}</p> : null}
      {estimate?.missingMessage ? (
        <p className="mt-3 text-sm font-medium text-amber-800" role="status">
          {estimate.missingMessage}
        </p>
      ) : null}
      {estimate && !loading ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <TotalPill
            label="Tax on the invoice price"
            basis={estimate.caseInvoice}
            currency={estimate.currencyCode}
            applied={estimate.etbConversionApplied}
          />
          <TotalPill
            label={
              estimate.caseLikelyProductCount > 0
                ? `Tax on the likely customs price (${estimate.caseLikelyProductCount} of ${estimate.caseProductCount} products)`
                : "Tax on the likely customs price"
            }
            basis={estimate.caseLikely}
            currency={estimate.currencyCode}
            applied={estimate.etbConversionApplied}
            empty="No past customs price for these products"
          />
        </div>
      ) : null}
    </section>
  );
}

type DutyAndTaxInputsDialogProps = {
  caseId: string;
  estimate: TaxEstimateView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEstimate: (estimate: TaxEstimateView) => void;
};

export function DutyAndTaxInputsDialog({
  caseId,
  estimate,
  open,
  onOpenChange,
  onEstimate,
}: DutyAndTaxInputsDialogProps) {
  const [saving, setSaving] = useState(false);
  const [freightMode, setFreightMode] = useState<MoneyMode>("amount");
  const [freightValue, setFreightValue] = useState("");
  const [insuranceMode, setInsuranceMode] = useState<MoneyMode>("amount");
  const [insuranceValue, setInsuranceValue] = useState("");
  const [exchangeRate, setExchangeRate] = useState("");

  useEffect(() => {
    if (!open || !estimate) return;
    setFreightMode(estimate.freightMode ?? "amount");
    setFreightValue(
      estimate.freightValue == null ? "" : String(estimate.freightValue),
    );
    setInsuranceMode(estimate.insuranceMode ?? "amount");
    setInsuranceValue(
      estimate.insuranceValue == null ? "" : String(estimate.insuranceValue),
    );
    setExchangeRate(
      estimate.exchangeRateEtb == null ? "" : String(estimate.exchangeRateEtb),
    );
  }, [open, caseId, estimate]);

  async function save() {
    const freight = freightValue.trim() === "" ? null : Number(freightValue);
    const insurance = insuranceValue.trim() === "" ? null : Number(insuranceValue);
    const rate = exchangeRate.trim() === "" ? null : Number(exchangeRate);
    if (
      (freight != null && !Number.isFinite(freight)) ||
      (insurance != null && !Number.isFinite(insurance)) ||
      (rate != null && !Number.isFinite(rate))
    ) {
      toast.error("Enter freight, insurance and the exchange rate as numbers.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/import-cases/${caseId}/tax-inputs`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          freightMode: freight == null ? null : freightMode,
          freightValue: freight,
          insuranceMode: insurance == null ? null : insuranceMode,
          insuranceValue: insurance,
          exchangeRateEtb: rate,
        }),
      });
      const json = (await res.json()) as TaxEstimateView & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not save");
      onEstimate(json);
      toast.success("Freight and insurance saved");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  const currency = estimate?.currencyCode;
  const showEtbField = currency !== "ETB";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[min(85dvh,44rem)] overflow-y-auto shadow-none! sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Duty and tax</DialogTitle>
          <DialogDescription>
            Enter freight and insurance for this shipment. CIF drives duty and tax
            estimates on each declaration group.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-1">
          <MoneyEntry
            label="Freight"
            mode={freightMode}
            onMode={setFreightMode}
            value={freightValue}
            onValue={setFreightValue}
            currency={currency}
          />
          <MoneyEntry
            label="Insurance"
            mode={insuranceMode}
            onMode={setInsuranceMode}
            value={insuranceValue}
            onValue={setInsuranceValue}
            currency={currency}
          />
          {showEtbField ? (
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Exchange rate to ETB
              </span>
              <input
                type="number"
                min={0}
                step="0.0001"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
                className={fieldClass}
                aria-label="Exchange rate to ETB"
              />
              <span className="mt-1 block text-xs text-slate-500">
                Optional. 1 {currency ?? "currency unit"} in birr. Leave blank to
                keep totals in the invoice currency.
              </span>
            </label>
          ) : (
            <p className="text-xs text-slate-500">
              Amounts are already in birr, so no exchange rate is applied.
            </p>
          )}
        </div>
        {estimate?.storageAvailable === false ? (
          <p className="text-xs text-amber-800">
            Freight and insurance cannot be saved until the tax tables are added.
          </p>
        ) : null}
        {estimate?.missingMessage ? (
          <p className="text-sm font-medium text-amber-800" role="status">
            {estimate.missingMessage}
          </p>
        ) : null}
        <DialogFooter className="gap-2 sm:gap-0">
          <DashButton
            type="button"
            variant="secondary"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </DashButton>
          <DashButton
            type="button"
            onClick={() => void save()}
            disabled={saving || estimate?.storageAvailable === false}
          >
            {saving ? "Saving…" : "Save"}
          </DashButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PriceRiskBadge({ risk }: { risk: PriceRiskView }) {
  return (
    <span className="inline-flex max-w-full flex-col items-start gap-0.5 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900">
      <span>Price may be raised by customs</span>
      <span className="font-medium text-amber-800">
        Invoice {formatPlain(risk.invoiceUnitPrice)} · past assessed {formatPlain(risk.assessedUnitPrice)}{" "}
        {risk.unit}
        {risk.declarationNumber ? ` · declaration ${risk.declarationNumber}` : " · declaration number not recorded"}
        {risk.extraTax != null ? ` · extra tax about ${formatPlain(risk.extraTax)}` : ""}
      </span>
    </span>
  );
}

export function TaxBreakdownDialog({
  group,
  estimate,
  open,
  onOpenChange,
}: {
  group: GroupTaxView | null;
  estimate: TaxEstimateView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[min(85dvh,44rem)] overflow-y-auto shadow-none! sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {group ? `Taxes for ${group.groupCode}` : "Taxes"}
          </DialogTitle>
          <DialogDescription>
            {group?.hsCode ? `HS ${group.hsCode}. ` : ""}
            Figures follow the saved rates. Confirm them with Customs before you file.
          </DialogDescription>
        </DialogHeader>
        {estimate?.orderText ? (
          <p className="text-sm leading-relaxed text-slate-700">{estimate.orderText}</p>
        ) : null}
        {estimate?.missingMessage === FREIGHT_INSURANCE_MISSING ? (
          <p className="text-sm font-medium text-amber-800">{FREIGHT_INSURANCE_MISSING}</p>
        ) : null}
        {group ? (
          <div className="space-y-4">
            <BasisBlock
              title="On the invoice price"
              basis={group.invoice}
              currency={estimate?.currencyCode ?? null}
              applied={estimate?.etbConversionApplied ?? false}
            />
            <BasisBlock
              title={
                group.likelyProductCount > 0
                  ? `On the likely customs price (${group.likelyProductCount} of ${group.productCount} products have a past price)`
                  : "On the likely customs price"
              }
              basis={group.likely}
              currency={estimate?.currencyCode ?? null}
              applied={estimate?.etbConversionApplied ?? false}
              empty="No past assessed price in the same unit."
            />
            <div className="space-y-2">
              {group.products.map((product) => (
                <div key={product.productId} className="rounded-xl border border-slate-200 px-3 py-2">
                  <p className="text-sm font-medium text-slate-900">
                    #{product.sequence} {product.description}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Invoice tax {moneyText(product.invoice?.total ?? null, estimate)}
                    {" · "}
                    Likely customs tax{" "}
                    {product.likely
                      ? moneyText(product.likely.total, estimate)
                      : "no past price"}
                  </p>
                  {product.priceRisk ? (
                    <div className="mt-2">
                      <PriceRiskBadge risk={product.priceRisk} />
                      {product.priceRisk.extraTax == null ? (
                        <p className="mt-1 text-xs text-amber-800">
                          Estimated extra tax is not available until the tax total can be finished.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  {product.note ? <p className="mt-1 text-xs text-slate-500">{product.note}</p> : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function BasisBlock({
  title,
  basis,
  currency,
  applied,
  empty = "Not calculated yet.",
}: {
  title: string;
  basis: TaxBasisView | null;
  currency: string | null;
  applied: boolean;
  empty?: string;
}) {
  return (
    <div>
      <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
      {basis == null ? (
        <p className="mt-1 text-sm text-slate-500">{empty}</p>
      ) : (
        <table className="mt-2 w-full text-sm">
          <tbody>
            <tr className="border-b border-slate-100">
              <td className="py-1.5 text-slate-600">CIF</td>
              <td className="py-1.5 text-right tabular-nums text-slate-900">
                {formatMoney(basis.cif, currency, applied ? basis.cifEtb : null)}
              </td>
            </tr>
            {basis.lines.map((line) => (
              <tr key={line.key} className="border-b border-slate-100">
                <td className="py-1.5 text-slate-700">
                  {line.label}
                  <span className="ml-2 text-xs text-slate-500">{line.rateLabel}</span>
                  {line.note ? <span className="mt-0.5 block text-xs text-slate-500">{line.note}</span> : null}
                </td>
                <td className="py-1.5 text-right align-top tabular-nums text-slate-900">
                  {line.amount == null
                    ? "—"
                    : formatMoney(line.amount, currency, applied ? line.amountEtb : null)}
                </td>
              </tr>
            ))}
            <tr>
              <td className="py-1.5 font-semibold text-slate-900">Total</td>
              <td className="py-1.5 text-right font-semibold tabular-nums text-slate-900">
                {basis.total == null
                  ? "—"
                  : formatMoney(basis.total, currency, applied ? basis.totalEtb : null)}
              </td>
            </tr>
          </tbody>
        </table>
      )}
    </div>
  );
}

function MoneyEntry({
  label,
  mode,
  onMode,
  value,
  onValue,
  currency,
}: {
  label: string;
  mode: MoneyMode;
  onMode: (mode: MoneyMode) => void;
  value: string;
  onValue: (value: string) => void;
  currency: string | null | undefined;
}) {
  return (
    <div>
      <span className="mb-1.5 block text-xs font-medium text-slate-600">{label}</span>
      <div className="flex gap-2">
        <select
          value={mode}
          onChange={(e) => onMode(e.target.value === "percent" ? "percent" : "amount")}
          className="rounded-xl border border-gray-200 bg-white px-2 py-2 text-sm"
          aria-label={`${label} type`}
        >
          <option value="amount">{currency ?? "Amount"}</option>
          <option value="percent">Percent</option>
        </select>
        <input
          type="number"
          min={0}
          step="0.01"
          value={value}
          onChange={(e) => onValue(e.target.value)}
          className={fieldClass}
          aria-label={label}
        />
      </div>
    </div>
  );
}

function TotalPill({
  label,
  basis,
  currency,
  applied,
  empty,
}: {
  label: string;
  basis: TaxBasisView | null;
  currency: string | null;
  applied: boolean;
  empty?: string;
}) {
  const value =
    basis?.total == null
      ? (empty ?? "Not calculated")
      : formatMoney(basis.total, currency, applied ? basis.totalEtb : null);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600">
      <span className="font-semibold text-slate-900 tabular-nums">{value}</span>
      <span>{label}</span>
    </span>
  );
}

function moneyText(amount: number | null, estimate: TaxEstimateView | null): string {
  if (!estimate) return "—";
  return formatMoney(amount, estimate.currencyCode, null);
}

function formatMoney(amount: number | null, currency: string | null, etb: number | null): string {
  if (amount == null) return "—";
  const main = `${currency ? `${currency} ` : ""}${formatPlain(amount)}`;
  if (etb == null) return main;
  return `${main} (${formatPlain(etb)} ETB)`;
}

function formatPlain(amount: number): string {
  return amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
