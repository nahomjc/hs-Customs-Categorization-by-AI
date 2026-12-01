import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  importCaseTaxInputs,
  importTaxExceptions,
  importTaxPolicies,
  vddProductMatches,
  vddReferenceRecords,
} from "@/db/schema";
import { ETHIOPIA_TAX_DEFAULTS } from "./defaults";
import { asNumber } from "./money";
import { isSchemaMissing, todayInAddis } from "./schema-missing";
import type {
  CaseValuationInput,
  MoneyMode,
  SurtaxMode,
  TaxExceptionInput,
  TaxPolicyInput,
  TaxScopeType,
} from "./types";

export class TaxStorageMissingError extends Error {
  constructor() {
    super("Import tax tables are not in the database yet.");
    this.name = "TaxStorageMissingError";
  }
}

export type StoredPolicy = {
  source: "saved" | "standard";
  effectiveFrom: string | null;
  policy: TaxPolicyInput;
  exceptions: TaxExceptionInput[];
};

export type TaxSettingsSnapshot = {
  storageAvailable: boolean;
  suggestedEffectiveFrom: string;
  form: StoredPolicy;
  applied: StoredPolicy;
};

const EMPTY_VALUATION: CaseValuationInput = {
  freightMode: null,
  freightValue: null,
  insuranceMode: null,
  insuranceValue: null,
  exchangeRateEtb: null,
};

export async function loadTaxSettings(tenantId: string): Promise<TaxSettingsSnapshot> {
  const suggestedEffectiveFrom = todayInAddis();
  const standard: StoredPolicy = {
    source: "standard",
    effectiveFrom: null,
    policy: { ...ETHIOPIA_TAX_DEFAULTS },
    exceptions: [],
  };
  try {
    const policies = await db
      .select()
      .from(importTaxPolicies)
      .where(eq(importTaxPolicies.tenantId, tenantId))
      .orderBy(desc(importTaxPolicies.createdAt));
    if (policies.length === 0) {
      return {
        storageAvailable: true,
        suggestedEffectiveFrom,
        form: standard,
        applied: standard,
      };
    }
    const today = suggestedEffectiveFrom;
    const applicable = policies.filter((row) => dateOnly(row.effectiveFrom) <= today);
    const appliedRow = applicable.sort(byEffectiveThenCreated)[0] ?? null;
    const formRow = policies[0]!;
    const ids = [...new Set([formRow.id, appliedRow?.id].filter((id): id is string => Boolean(id)))];
    const exceptionRows = await db
      .select()
      .from(importTaxExceptions)
      .where(inArray(importTaxExceptions.policyId, ids));
    const forPolicy = (policyId: string | undefined, asOf: string) =>
      exceptionRows
        .filter((row) => row.policyId === policyId && dateOnly(row.effectiveFrom) <= asOf)
        .map(toException);
    return {
      storageAvailable: true,
      suggestedEffectiveFrom,
      form: toStored(formRow, forPolicy(formRow.id, "9999-12-31")),
      applied: appliedRow
        ? toStored(appliedRow, forPolicy(appliedRow.id, today))
        : standard,
    };
  } catch (error) {
    if (isSchemaMissing(error)) {
      return {
        storageAvailable: false,
        suggestedEffectiveFrom,
        form: standard,
        applied: standard,
      };
    }
    throw error;
  }
}

export async function saveTaxPolicy(input: {
  tenantId: string;
  userId: string;
  effectiveFrom: string;
  policy: TaxPolicyInput;
  exceptions: TaxExceptionInput[];
}): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(importTaxPolicies)
        .values({
          tenantId: input.tenantId,
          effectiveFrom: input.effectiveFrom,
          vatRate: rateString(input.policy.vatPercent),
          surtaxRate: rateString(input.policy.surtaxPercent),
          surtaxMode: input.policy.surtaxMode,
          surtaxDutyThresholdPercent: rateString(input.policy.surtaxDutyThresholdPercent),
          welfareLevyRate: rateString(input.policy.welfareLevyPercent),
          withholdingRate: rateString(input.policy.withholdingPercent),
          priceRiskThresholdPercent: rateString(input.policy.priceRiskThresholdPercent),
          createdByUserId: input.userId,
        })
        .returning({ id: importTaxPolicies.id });
      if (!created) throw new Error("Could not save import tax rates.");
      if (input.exceptions.length > 0) {
        await tx.insert(importTaxExceptions).values(
          input.exceptions.map((row) => ({
            tenantId: input.tenantId,
            policyId: created.id,
            scopeType: row.scopeType,
            scopeCode: row.scopeCode.replace(/\D/g, ""),
            exciseRate: row.excisePercent == null ? null : rateString(row.excisePercent),
            vatExempt: row.vatExempt,
            surtaxExempt: row.surtaxExempt,
            levyExempt: row.levyExempt,
            withholdingExempt: row.withholdingExempt,
            effectiveFrom: row.effectiveFrom,
          })),
        );
      }
    });
  } catch (error) {
    if (isSchemaMissing(error)) throw new TaxStorageMissingError();
    throw error;
  }
}

export async function loadCaseValuation(caseId: string): Promise<{
  storageAvailable: boolean;
  valuation: CaseValuationInput;
}> {
  try {
    const [row] = await db
      .select()
      .from(importCaseTaxInputs)
      .where(eq(importCaseTaxInputs.importCaseId, caseId))
      .limit(1);
    if (!row) return { storageAvailable: true, valuation: { ...EMPTY_VALUATION } };
    return {
      storageAvailable: true,
      valuation: {
        freightMode: asMode(row.freightMode),
        freightValue: asNumber(row.freightValue),
        insuranceMode: asMode(row.insuranceMode),
        insuranceValue: asNumber(row.insuranceValue),
        exchangeRateEtb: asNumber(row.exchangeRateEtb),
      },
    };
  } catch (error) {
    if (isSchemaMissing(error)) {
      return { storageAvailable: false, valuation: { ...EMPTY_VALUATION } };
    }
    throw error;
  }
}

export async function saveCaseValuation(
  caseId: string,
  valuation: CaseValuationInput,
): Promise<void> {
  const values = {
    freightMode: valuation.freightMode,
    freightValue: valuation.freightValue == null ? null : String(valuation.freightValue),
    insuranceMode: valuation.insuranceMode,
    insuranceValue: valuation.insuranceValue == null ? null : String(valuation.insuranceValue),
    exchangeRateEtb:
      valuation.exchangeRateEtb == null ? null : String(valuation.exchangeRateEtb),
    updatedAt: new Date(),
  };
  try {
    await db
      .insert(importCaseTaxInputs)
      .values({ importCaseId: caseId, ...values })
      .onConflictDoUpdate({
        target: importCaseTaxInputs.importCaseId,
        set: values,
      });
  } catch (error) {
    if (isSchemaMissing(error)) throw new TaxStorageMissingError();
    throw error;
  }
}

export type MatchedAssessedPrice = {
  productId: string;
  assessedUnitPrice: number | null;
  unit: string | null;
  declarationNumber: string | null;
};

export async function loadMatchedAssessedPrices(
  productIds: string[],
): Promise<Map<string, MatchedAssessedPrice>> {
  const found = new Map<string, MatchedAssessedPrice>();
  if (productIds.length === 0) return found;
  try {
    const rows = await db
      .select({
        productId: vddProductMatches.productId,
        similarityScore: vddProductMatches.similarityScore,
        isUsedAsEvidence: vddProductMatches.isUsedAsEvidence,
        assessedUnitPrice: vddReferenceRecords.assessedUnitPrice,
        unitOfQuantity: vddReferenceRecords.unitOfQuantity,
        declarationNumber: vddReferenceRecords.declarationNumber,
      })
      .from(vddProductMatches)
      .innerJoin(
        vddReferenceRecords,
        eq(vddReferenceRecords.id, vddProductMatches.vddReferenceRecordId),
      )
      .where(inArray(vddProductMatches.productId, productIds));

    const grouped = new Map<string, typeof rows>();
    for (const row of rows) {
      const list = grouped.get(row.productId) ?? [];
      list.push(row);
      grouped.set(row.productId, list);
    }
    for (const [productId, list] of grouped) {
      const primary = [...list].sort((a, b) => {
        if (a.isUsedAsEvidence !== b.isUsedAsEvidence) return a.isUsedAsEvidence ? -1 : 1;
        return (asNumber(b.similarityScore) ?? 0) - (asNumber(a.similarityScore) ?? 0);
      })[0];
      if (!primary) continue;
      found.set(productId, {
        productId,
        assessedUnitPrice: asNumber(primary.assessedUnitPrice),
        unit: primary.unitOfQuantity,
        declarationNumber: primary.declarationNumber,
      });
    }
    return found;
  } catch (error) {
    if (isSchemaMissing(error)) return found;
    throw error;
  }
}

function toStored(
  row: typeof importTaxPolicies.$inferSelect,
  exceptions: TaxExceptionInput[],
): StoredPolicy {
  return {
    source: "saved",
    effectiveFrom: dateOnly(row.effectiveFrom),
    policy: policyFromRow(row),
    exceptions,
  };
}

function policyFromRow(row: typeof importTaxPolicies.$inferSelect): TaxPolicyInput {
  return {
    vatPercent: asNumber(row.vatRate) ?? ETHIOPIA_TAX_DEFAULTS.vatPercent,
    surtaxPercent: asNumber(row.surtaxRate) ?? ETHIOPIA_TAX_DEFAULTS.surtaxPercent,
    surtaxMode: asSurtaxMode(row.surtaxMode),
    surtaxDutyThresholdPercent:
      asNumber(row.surtaxDutyThresholdPercent) ??
      ETHIOPIA_TAX_DEFAULTS.surtaxDutyThresholdPercent,
    welfareLevyPercent:
      asNumber(row.welfareLevyRate) ?? ETHIOPIA_TAX_DEFAULTS.welfareLevyPercent,
    withholdingPercent:
      asNumber(row.withholdingRate) ?? ETHIOPIA_TAX_DEFAULTS.withholdingPercent,
    priceRiskThresholdPercent:
      asNumber(row.priceRiskThresholdPercent) ??
      ETHIOPIA_TAX_DEFAULTS.priceRiskThresholdPercent,
  };
}

function toException(row: typeof importTaxExceptions.$inferSelect): TaxExceptionInput {
  const scopeType: TaxScopeType = row.scopeType === "chapter" ? "chapter" : "hs_code";
  return {
    scopeType,
    scopeCode: row.scopeCode,
    excisePercent: asNumber(row.exciseRate),
    vatExempt: row.vatExempt,
    surtaxExempt: row.surtaxExempt,
    levyExempt: row.levyExempt,
    withholdingExempt: row.withholdingExempt,
    effectiveFrom: dateOnly(row.effectiveFrom),
  };
}

function byEffectiveThenCreated(
  a: typeof importTaxPolicies.$inferSelect,
  b: typeof importTaxPolicies.$inferSelect,
): number {
  const from = dateOnly(b.effectiveFrom).localeCompare(dateOnly(a.effectiveFrom));
  if (from !== 0) return from;
  return b.createdAt.getTime() - a.createdAt.getTime();
}

function dateOnly(value: string | Date | null | undefined): string {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function asMode(value: string | null): MoneyMode | null {
  return value === "amount" || value === "percent" ? value : null;
}

function asSurtaxMode(value: string | null): SurtaxMode {
  return value === "duty_threshold" ? "duty_threshold" : "all_imports";
}

function rateString(value: number): string {
  return String(value);
}
