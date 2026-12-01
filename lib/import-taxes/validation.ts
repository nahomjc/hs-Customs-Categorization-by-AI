import { z } from "zod";
import { isIsoDate } from "./schema-missing";
import type { TaxExceptionInput, TaxPolicyInput } from "./types";

const rate = z.number().finite().min(0).max(100);
const moneyMode = z.enum(["amount", "percent"]);

export const saveTaxPolicySchema = z.object({
  effectiveFrom: z.string().trim(),
  vatPercent: rate,
  surtaxPercent: rate,
  surtaxMode: z.enum(["all_imports", "duty_threshold"]),
  surtaxDutyThresholdPercent: rate,
  welfareLevyPercent: rate,
  withholdingPercent: rate,
  priceRiskThresholdPercent: z.number().finite().gt(0).max(100),
  exceptions: z
    .array(
      z.object({
        scopeType: z.enum(["hs_code", "chapter"]),
        scopeCode: z.string().trim().min(1).max(20),
        excisePercent: z.number().finite().min(0).max(100).nullable(),
        vatExempt: z.boolean(),
        surtaxExempt: z.boolean(),
        levyExempt: z.boolean(),
        withholdingExempt: z.boolean(),
        effectiveFrom: z.string().trim(),
      }),
    )
    .max(500),
});

export const saveCaseValuationSchema = z.object({
  freightMode: moneyMode.nullable(),
  freightValue: z.number().finite().min(0).nullable(),
  insuranceMode: moneyMode.nullable(),
  insuranceValue: z.number().finite().min(0).nullable(),
  exchangeRateEtb: z.number().finite().positive().nullable(),
});

export type SaveTaxPolicyBody = z.infer<typeof saveTaxPolicySchema>;

export function policyFromBody(body: SaveTaxPolicyBody):
  | { ok: true; policy: TaxPolicyInput; exceptions: TaxExceptionInput[] }
  | { ok: false; error: string } {
  if (!isIsoDate(body.effectiveFrom)) {
    return { ok: false, error: "Enter the date these rates start to apply." };
  }
  const seen = new Set<string>();
  const exceptions: TaxExceptionInput[] = [];
  for (const row of body.exceptions) {
    if (!isIsoDate(row.effectiveFrom)) {
      return { ok: false, error: "Each code needs a start date." };
    }
    const digits = row.scopeCode.replace(/\D/g, "");
    if (row.scopeType === "chapter" && digits.length !== 2) {
      return { ok: false, error: "A chapter is the first two digits of the HS code." };
    }
    if (row.scopeType === "hs_code" && digits.length < 4) {
      return { ok: false, error: "Enter at least four digits for an HS code." };
    }
    const key = `${row.scopeType}:${digits}`;
    if (seen.has(key)) {
      return { ok: false, error: "Each code is listed once." };
    }
    seen.add(key);
    exceptions.push({ ...row, scopeCode: digits });
  }
  return {
    ok: true,
    policy: {
      vatPercent: body.vatPercent,
      surtaxPercent: body.surtaxPercent,
      surtaxMode: body.surtaxMode,
      surtaxDutyThresholdPercent: body.surtaxDutyThresholdPercent,
      welfareLevyPercent: body.welfareLevyPercent,
      withholdingPercent: body.withholdingPercent,
      priceRiskThresholdPercent: body.priceRiskThresholdPercent,
    },
    exceptions,
  };
}

export function valuationError(body: z.infer<typeof saveCaseValuationSchema>): string | null {
  const freight = pairError("Freight", body.freightMode, body.freightValue);
  if (freight) return freight;
  const insurance = pairError("Insurance", body.insuranceMode, body.insuranceValue);
  if (insurance) return insurance;
  if (body.freightMode === "percent" && body.freightValue != null && body.freightValue > 100) {
    return "Enter freight percent as 100 or less.";
  }
  if (
    body.insuranceMode === "percent" &&
    body.insuranceValue != null &&
    body.insuranceValue > 100
  ) {
    return "Enter insurance percent as 100 or less.";
  }
  return null;
}

function pairError(
  label: string,
  mode: "amount" | "percent" | null,
  value: number | null,
): string | null {
  if (mode == null && value == null) return null;
  if (mode == null || value == null) {
    return `Enter both the ${label.toLowerCase()} type and the figure, or leave both empty.`;
  }
  return null;
}
