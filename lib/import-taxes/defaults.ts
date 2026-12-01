import type { TaxPolicyInput } from "./types";

/**
 * Starting rates from public guides for Ethiopia.
 * Confirm with Customs before filing. Surtax guides disagree on whether it
 * applies to every import or only when the duty rate is high, so the
 * threshold defaults to 25% and the mode defaults to every import (the
 * published worked example).
 */
export const ETHIOPIA_TAX_DEFAULTS: TaxPolicyInput = {
  vatPercent: 15,
  surtaxPercent: 10,
  surtaxMode: "all_imports",
  surtaxDutyThresholdPercent: 25,
  welfareLevyPercent: 3,
  withholdingPercent: 3,
  priceRiskThresholdPercent: 70,
};

export function calculationOrderText(policy: TaxPolicyInput): string {
  const vat = trimRate(policy.vatPercent);
  const surtax = trimRate(policy.surtaxPercent);
  const levy = trimRate(policy.welfareLevyPercent);
  const withholding = trimRate(policy.withholdingPercent);
  const surtaxWhen =
    policy.surtaxMode === "all_imports"
      ? "and it applies to every import"
      : `and it applies only when the duty rate is at least ${trimRate(policy.surtaxDutyThresholdPercent)}%`;
  return `Customs duty is the tariff rate times the CIF value. Excise, when a rate is set for the code, is charged on CIF plus duty. VAT is ${vat}% of CIF plus duty plus excise. Surtax is ${surtax}% of CIF plus duty plus excise plus VAT, ${surtaxWhen}. The social welfare levy is ${levy}% of the CIF value. Withholding is ${withholding}% of the CIF value.`;
}

export function trimRate(n: number): string {
  if (!Number.isFinite(n)) return "";
  return String(Number.parseFloat(n.toFixed(4)));
}
