import { normalizeDutyRate } from "@/lib/import-cases/duty-format";
import { calculateTaxes, type TaxExceptionRates } from "./calculate";
import { taxOrderText } from "./calculate";
import { matchTaxException } from "./exceptions";
import { allocateAmount, asNumber, roundMoney, toEtb } from "./money";
import { unitsMatch } from "./units";
import {
  FREIGHT_INSURANCE_MISSING,
  type CaseValuationInput,
  type GroupTaxView,
  type PriceRiskView,
  type ProductTaxSource,
  type ProductTaxView,
  type TaxBasisView,
  type TaxEstimateView,
  type TaxExceptionInput,
  type TaxLineView,
  type TaxPolicyInput,
} from "./types";

export type BuildTaxEstimateInput = {
  policy: TaxPolicyInput;
  exceptions: readonly TaxExceptionInput[];
  valuation: CaseValuationInput;
  currencyCode: string | null;
  products: readonly ProductTaxSource[];
  storageAvailable?: boolean;
  policySource?: "saved" | "standard";
  effectiveFrom?: string | null;
};

const INVOICE_VALUE_MISSING =
  "Invoice value is missing, so freight and insurance cannot be split across the products.";

export function buildTaxEstimate(input: BuildTaxEstimateInput): TaxEstimateView {
  const currency = normalizeCurrency(input.currencyCode);
  const savedRate = positiveOrNull(input.valuation.exchangeRateEtb);
  const etbApplied = currency !== "ETB" && savedRate != null;
  const rate = etbApplied ? savedRate : null;
  const valuationReady = isValuationReady(input.valuation);
  const goods = input.products.map(invoiceGoodsValue);
  let goodsTotal = 0;
  for (const value of goods) goodsTotal += value ?? 0;
  const canAllocate = valuationReady && goodsTotal > 0;
  const missingMessage = !valuationReady
    ? FREIGHT_INSURANCE_MISSING
    : goodsTotal > 0
      ? null
      : INVOICE_VALUE_MISSING;

  const freightShares = canAllocate
    ? sharesFor(input.valuation.freightMode, input.valuation.freightValue, goods)
    : null;
  const insuranceShares = canAllocate
    ? sharesFor(input.valuation.insuranceMode, input.valuation.insuranceValue, goods)
    : null;

  const productViews: ProductTaxView[] = input.products.map((product, index) => {
    const invoiceGoods = goods[index] ?? null;
    const duty = readDuty(product.dutyRaw);
    const exception = matchTaxException(product.hsCode, input.exceptions);
    const rates = exception ? toRates(exception) : null;
    const noteParts: string[] = [];
    if (!valuationReady) noteParts.push(FREIGHT_INSURANCE_MISSING);
    else if (invoiceGoods == null) noteParts.push("Invoice value is missing for this product.");
    else if (!canAllocate) noteParts.push(INVOICE_VALUE_MISSING);
    if (duty.unclear) noteParts.push("The stored duty rate is unclear, so it was not used.");
    else if (duty.percent == null && product.dutyRaw == null) {
      noteParts.push("No duty rate is stored for this code.");
    }

    let invoice: TaxBasisView | null = null;
    let likely: TaxBasisView | null = null;
    if (canAllocate && invoiceGoods != null && freightShares && insuranceShares) {
      const freight = freightShares[index] ?? 0;
      const insurance = insuranceShares[index] ?? 0;
      invoice = calculateTaxes({
        cif: roundMoney(invoiceGoods + freight + insurance),
        dutyPercent: duty.percent,
        dutyUnclear: duty.unclear,
        policy: input.policy,
        exception: rates,
        exchangeRateEtb: rate,
      });

      const assessedGoods = assessedGoodsValue(product);
      if (assessedGoods != null) {
        const likelyFreight = additionForBasis(
          input.valuation.freightMode,
          input.valuation.freightValue,
          assessedGoods,
          freight,
        );
        const likelyInsurance = additionForBasis(
          input.valuation.insuranceMode,
          input.valuation.insuranceValue,
          assessedGoods,
          insurance,
        );
        likely = calculateTaxes({
          cif: roundMoney(assessedGoods + likelyFreight + likelyInsurance),
          dutyPercent: duty.percent,
          dutyUnclear: duty.unclear,
          policy: input.policy,
          exception: rates,
          exchangeRateEtb: rate,
        });
      }
    }

    const priceRisk = assessProductRisk({
      product,
      thresholdPercent: input.policy.priceRiskThresholdPercent,
      invoiceTotal: invoice?.total ?? null,
      likelyTotal: likely?.total ?? null,
      exchangeRateEtb: rate,
    });

    return {
      productId: product.productId,
      sequence: product.sequence,
      description: product.description,
      invoice,
      likely,
      priceRisk,
      note: noteParts.length > 0 ? noteParts.join(" ") : null,
    };
  });

  const groups = groupViews(input.products, productViews, rate);
  const caseProductCount = productViews.length;
  const caseInvoice = sumBases(
    productViews.map((p) => p.invoice),
    rate,
    true,
  );
  const likelyParts = productViews.map((p) => p.likely);
  const caseLikelyProductCount = likelyParts.filter((p) => p != null).length;
  const caseLikely =
    caseLikelyProductCount > 0
      ? sumBases(likelyParts.filter((p): p is TaxBasisView => p != null), rate, true)
      : null;

  return {
    storageAvailable: input.storageAvailable ?? true,
    policySource: input.policySource ?? "standard",
    effectiveFrom: input.effectiveFrom ?? null,
    currencyCode: currency,
    exchangeRateEtb: savedRate,
    etbConversionApplied: etbApplied,
    freightMode: input.valuation.freightMode,
    freightValue: input.valuation.freightValue,
    insuranceMode: input.valuation.insuranceMode,
    insuranceValue: input.valuation.insuranceValue,
    missingMessage,
    orderText: taxOrderText(input.policy),
    priceRiskThresholdPercent: input.policy.priceRiskThresholdPercent,
    priceRiskCount: productViews.filter((p) => p.priceRisk != null).length,
    groups,
    caseInvoice,
    caseLikely,
    caseLikelyProductCount,
    caseProductCount,
  };
}

function groupViews(
  sources: readonly ProductTaxSource[],
  products: ProductTaxView[],
  rate: number | null,
): GroupTaxView[] {
  const order: string[] = [];
  const buckets = new Map<string, { source: ProductTaxSource; products: ProductTaxView[] }>();
  sources.forEach((source, index) => {
    const bucket = buckets.get(source.groupId);
    const view = products[index]!;
    if (bucket) bucket.products.push(view);
    else {
      order.push(source.groupId);
      buckets.set(source.groupId, { source, products: [view] });
    }
  });

  return order.map((id) => {
    const bucket = buckets.get(id)!;
    const rows = bucket.products;
    const likelyRows = rows.map((p) => p.likely).filter((p): p is TaxBasisView => p != null);
    const notes = rows.map((p) => p.note).filter((n): n is string => Boolean(n));
    return {
      groupId: id,
      groupCode: bucket.source.groupCode,
      hsCode: bucket.source.hsCode,
      invoice: sumBases(rows.map((p) => p.invoice), rate, true),
      likely: likelyRows.length > 0 ? sumBases(likelyRows, rate, true) : null,
      likelyProductCount: likelyRows.length,
      productCount: rows.length,
      priceRiskCount: rows.filter((p) => p.priceRisk != null).length,
      note: notes.length > 0 ? uniqueNotes(notes) : null,
      products: rows,
    };
  });
}

function uniqueNotes(notes: string[]): string {
  return [...new Set(notes)].join(" ");
}

export function sumBases(
  parts: Array<TaxBasisView | null>,
  rate: number | null,
  requireComplete: boolean,
): TaxBasisView | null {
  if (parts.length === 0) return null;
  if (requireComplete && parts.some((p) => p == null)) return null;
  const present = parts.filter((p): p is TaxBasisView => p != null);
  if (present.length === 0) return null;
  const keys = present[0]!.lines.map((line) => line.key);
  const lines: TaxLineView[] = keys.map((key) => {
    const rows = present.map((basis) => basis.lines.find((line) => line.key === key) ?? null);
    const amounts = rows.map((row) => row?.amount ?? null);
    const amount = amounts.every((n) => n != null)
      ? roundMoney(amounts.reduce<number>((sum, n) => sum + (n ?? 0), 0))
      : null;
    const rateLabels = [...new Set(rows.map((row) => row?.rateLabel ?? "—"))];
    return {
      key,
      label: rows.find((row) => row)?.label ?? key,
      rateLabel: rateLabels.length === 1 ? rateLabels[0]! : "Mixed",
      amount,
      amountEtb: toEtb(amount, rate),
      note: null,
    };
  });
  const cif = roundMoney(present.reduce((sum, basis) => sum + basis.cif, 0));
  const totals = present.map((basis) => basis.total);
  const total = totals.every((n) => n != null)
    ? roundMoney(totals.reduce<number>((sum, n) => sum + (n ?? 0), 0))
    : null;
  return {
    cif,
    cifEtb: toEtb(cif, rate),
    lines,
    total,
    totalEtb: toEtb(total, rate),
  };
}

function sharesFor(
  mode: CaseValuationInput["freightMode"],
  value: number | null,
  goods: Array<number | null>,
): number[] {
  if (mode === "percent" && value != null) {
    return goods.map((g) => (g == null ? 0 : roundMoney(g * (value / 100))));
  }
  if (mode === "amount" && value != null) {
    return allocateAmount(value, goods.map((g) => g ?? 0));
  }
  return goods.map(() => 0);
}

function additionForBasis(
  mode: CaseValuationInput["freightMode"],
  value: number | null,
  basisGoods: number,
  allocatedAmount: number,
): number {
  if (mode === "percent" && value != null) return roundMoney(basisGoods * (value / 100));
  return allocatedAmount;
}

export function invoiceGoodsValue(product: ProductTaxSource): number | null {
  if (product.lineTotal != null && product.lineTotal >= 0) return roundMoney(product.lineTotal);
  if (product.quantity != null && product.unitPrice != null && product.quantity >= 0 && product.unitPrice >= 0) {
    return roundMoney(product.quantity * product.unitPrice);
  }
  return null;
}

export function invoiceUnitPrice(product: ProductTaxSource): number | null {
  if (product.unitPrice != null && product.unitPrice >= 0) return product.unitPrice;
  if (
    product.lineTotal != null &&
    product.quantity != null &&
    product.quantity > 0 &&
    product.lineTotal >= 0
  ) {
    return product.lineTotal / product.quantity;
  }
  return null;
}

function assessedGoodsValue(product: ProductTaxSource): number | null {
  if (product.assessedUnitPrice == null || !(product.assessedUnitPrice >= 0)) return null;
  if (product.quantity == null || !(product.quantity >= 0)) return null;
  if (!unitsMatch(product.unit, product.assessedUnit)) return null;
  return roundMoney(product.quantity * product.assessedUnitPrice);
}

export function readDuty(raw: string | null): { percent: number | null; unclear: boolean } {
  if (raw == null || raw.trim() === "") return { percent: null, unclear: false };
  const parts = normalizeDutyRate(raw);
  if (parts.ambiguous) return { percent: null, unclear: true };
  return { percent: parts.percent, unclear: false };
}

export type PriceRiskStatus =
  | "warning"
  | "within_threshold"
  | "no_match"
  | "unit_mismatch"
  | "no_invoice_price";

/** Why a product does or does not get the customs price warning. */
export function classifyPriceRisk(args: {
  invoiceUnitPrice: number | null;
  assessedUnitPrice: number | null;
  invoiceUnit: string | null;
  assessedUnit: string | null;
  thresholdPercent: number;
}): PriceRiskStatus {
  if (args.assessedUnitPrice == null || !(args.assessedUnitPrice > 0)) return "no_match";
  if (!unitsMatch(args.invoiceUnit, args.assessedUnit)) return "unit_mismatch";
  if (args.invoiceUnitPrice == null) return "no_invoice_price";
  const floor = args.assessedUnitPrice * (args.thresholdPercent / 100);
  return args.invoiceUnitPrice < floor ? "warning" : "within_threshold";
}

function assessProductRisk(args: {
  product: ProductTaxSource;
  thresholdPercent: number;
  invoiceTotal: number | null;
  likelyTotal: number | null;
  exchangeRateEtb: number | null;
}): PriceRiskView | null {
  const invoice = invoiceUnitPrice(args.product);
  const status = classifyPriceRisk({
    invoiceUnitPrice: invoice,
    assessedUnitPrice: args.product.assessedUnitPrice,
    invoiceUnit: args.product.unit,
    assessedUnit: args.product.assessedUnit,
    thresholdPercent: args.thresholdPercent,
  });
  if (status !== "warning" || invoice == null || args.product.assessedUnitPrice == null) {
    return null;
  }
  const extra =
    args.invoiceTotal != null && args.likelyTotal != null
      ? roundMoney(args.likelyTotal - args.invoiceTotal)
      : null;
  return {
    invoiceUnitPrice: invoice,
    assessedUnitPrice: args.product.assessedUnitPrice,
    unit: (args.product.unit ?? args.product.assessedUnit ?? "").trim(),
    declarationNumber: args.product.declarationNumber,
    extraTax: extra,
    extraTaxEtb: toEtb(extra, args.exchangeRateEtb),
  };
}

function toRates(row: TaxExceptionInput): TaxExceptionRates {
  return {
    excisePercent: row.excisePercent,
    vatExempt: row.vatExempt,
    surtaxExempt: row.surtaxExempt,
    levyExempt: row.levyExempt,
    withholdingExempt: row.withholdingExempt,
  };
}

export function isValuationReady(valuation: CaseValuationInput): boolean {
  return moneyEntered(valuation.freightMode, valuation.freightValue) &&
    moneyEntered(valuation.insuranceMode, valuation.insuranceValue);
}

function moneyEntered(mode: CaseValuationInput["freightMode"], value: number | null): boolean {
  return (mode === "amount" || mode === "percent") && value != null && value >= 0 && Number.isFinite(value);
}

function positiveOrNull(value: number | null): number | null {
  if (value == null || !Number.isFinite(value) || !(value > 0)) return null;
  return value;
}

function normalizeCurrency(code: string | null): string | null {
  const text = (code ?? "").trim().toUpperCase();
  return text.length > 0 ? text : null;
}

export function lineAmount(basis: TaxBasisView | null, key: TaxLineView["key"]): number | null {
  return basis?.lines.find((line) => line.key === key)?.amount ?? null;
}

export { asNumber };
