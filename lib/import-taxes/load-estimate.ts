import { findReferenceForHsCode } from "@/lib/hsReferenceCache";
import { loadHsReferenceCache } from "@/lib/hsReference";
import { getCaseGroupings } from "@/lib/import-cases/grouping-queries";
import { getImportCaseById } from "@/lib/import-cases/queries";
import { buildTaxEstimate } from "./estimate";
import { asNumber } from "./money";
import { loadCaseValuation, loadMatchedAssessedPrices, loadTaxSettings } from "./store";
import type { ProductTaxSource, TaxEstimateView } from "./types";

export async function loadCaseTaxEstimate(
  caseId: string,
  tenantId: string,
): Promise<TaxEstimateView | null> {
  const importCase = await getImportCaseById(caseId, tenantId);
  if (!importCase) return null;

  const [settings, valuationRow, groupings] = await Promise.all([
    loadTaxSettings(tenantId),
    loadCaseValuation(caseId),
    getCaseGroupings(caseId),
  ]);

  try {
    await loadHsReferenceCache();
  } catch (error) {
    console.warn(
      "[import taxes] tariff book unavailable:",
      error instanceof Error ? error.message : error,
    );
  }

  const productIds = groupings.flatMap((group) =>
    group.products.map((row) => row.product.id),
  );
  const matches = await loadMatchedAssessedPrices(productIds);
  const products: ProductTaxSource[] = [];

  for (const group of groupings) {
    for (const row of group.products) {
      const hsCode =
        row.classification?.hsCode ??
        group.grouping.hsCode ??
        row.tariffSnapshot?.hsCode ??
        null;
      const match = matches.get(row.product.id);
      products.push({
        productId: row.product.id,
        sequence: row.product.productSequence,
        description:
          row.product.normalizedDescription?.trim() ||
          row.product.productName?.trim() ||
          row.product.rawDescription?.trim() ||
          "Product",
        groupId: group.grouping.id,
        groupCode: group.grouping.groupCode,
        hsCode,
        quantity: asNumber(row.product.quantity),
        unit: row.product.unitOfMeasure,
        unitPrice: asNumber(row.product.unitPrice),
        lineTotal: asNumber(row.product.lineTotalAmount),
        dutyRaw: dutyRawFor(hsCode, row.tariffSnapshot),
        assessedUnitPrice: match?.assessedUnitPrice ?? null,
        assessedUnit: match?.unit ?? null,
        declarationNumber: match?.declarationNumber ?? null,
      });
    }
  }

  const currency =
    importCase.invoiceCurrencyCode ??
    groupings.flatMap((g) => g.products.map((p) => p.product.currencyCode)).find(Boolean) ??
    null;

  const applied = settings.applied;
  return buildTaxEstimate({
    policy: applied.policy,
    exceptions: applied.exceptions,
    valuation: valuationRow.valuation,
    currencyCode: currency,
    products,
    storageAvailable: settings.storageAvailable && valuationRow.storageAvailable,
    policySource: applied.source,
    effectiveFrom: applied.effectiveFrom,
  });
}

function dutyRawFor(
  hsCode: string | null,
  snapshot: { customsDutyRate: string | null; otherCharges: unknown } | null,
): string | null {
  if (hsCode) {
    const reference = findReferenceForHsCode(hsCode)?.dutyRate?.trim();
    if (reference) return reference;
  }
  const display = dutyDisplay(snapshot?.otherCharges);
  if (display) return display;
  const stored = snapshot?.customsDutyRate?.trim();
  return stored || null;
}

function dutyDisplay(other: unknown): string | null {
  if (!other || typeof other !== "object") return null;
  const value = (other as { dutyRateDisplay?: unknown }).dutyRateDisplay;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
