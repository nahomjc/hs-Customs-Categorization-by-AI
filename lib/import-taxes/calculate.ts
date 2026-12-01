import { calculationOrderText, trimRate } from "./defaults";
import { roundMoney, toEtb } from "./money";
import type { TaxBasisView, TaxLineView, TaxPolicyInput } from "./types";

export type TaxExceptionRates = {
  excisePercent: number | null;
  vatExempt: boolean;
  surtaxExempt: boolean;
  levyExempt: boolean;
  withholdingExempt: boolean;
};

export type CalculateTaxInput = {
  cif: number;
  /** Percent, or null when the tariff row has no usable rate. */
  dutyPercent: number | null;
  dutyUnclear: boolean;
  policy: TaxPolicyInput;
  exception: TaxExceptionRates | null;
  exchangeRateEtb: number | null;
};

const LINE_LABELS = {
  duty: "Customs duty",
  excise: "Excise",
  vat: "VAT",
  surtax: "Surtax",
  levy: "Social welfare levy",
  withholding: "Withholding",
} as const;

/**
 * Ethiopia import taxes on one CIF value.
 *
 * Order: duty on CIF; excise on CIF + duty; VAT on CIF + duty + excise;
 * surtax on CIF + duty + excise + VAT; levy and withholding on CIF.
 */
export function calculateTaxes(input: CalculateTaxInput): TaxBasisView {
  const { cif, policy, exception } = input;
  const rate = input.exchangeRateEtb;
  const dutyKnown = input.dutyPercent != null && !input.dutyUnclear;
  const dutyAmount = dutyKnown
    ? roundMoney(cif * (input.dutyPercent! / 100))
    : null;

  const excisePercent = exception?.excisePercent ?? null;
  const exciseBase = dutyAmount == null ? null : roundMoney(cif + dutyAmount);
  let exciseAmount: number | null = null;
  let exciseNote: string | null = null;
  if (excisePercent == null) {
    exciseAmount = dutyAmount == null ? null : 0;
    exciseNote =
      dutyAmount == null
        ? null
        : "No excise rate is set for this code.";
  } else if (exciseBase == null) {
    exciseAmount = null;
  } else {
    exciseAmount = roundMoney(exciseBase * (excisePercent / 100));
  }

  const vatBase =
    dutyAmount == null || exciseAmount == null
      ? null
      : roundMoney(cif + dutyAmount + exciseAmount);
  const vatAmount = exception?.vatExempt
    ? 0
    : vatBase == null
      ? null
      : roundMoney(vatBase * (policy.vatPercent / 100));

  const surtaxApplies = surtaxAppliesTo(input.dutyPercent, input.dutyUnclear, policy);
  const surtaxBase =
    dutyAmount == null || exciseAmount == null || vatAmount == null
      ? null
      : roundMoney(cif + dutyAmount + exciseAmount + vatAmount);
  let surtaxAmount: number | null = null;
  let surtaxNote: string | null = null;
  if (exception?.surtaxExempt) {
    surtaxAmount = surtaxBase == null && !dutyKnown ? null : 0;
    surtaxNote = "Not charged for this code.";
  } else if (surtaxApplies === false) {
    surtaxAmount = 0;
    surtaxNote = `Not charged: the duty rate is under ${trimRate(policy.surtaxDutyThresholdPercent)}%.`;
  } else if (surtaxApplies === null || surtaxBase == null) {
    surtaxAmount = null;
    surtaxNote = input.dutyUnclear
      ? "The duty rate is unclear, so surtax was not calculated."
      : null;
  } else {
    surtaxAmount = roundMoney(surtaxBase * (policy.surtaxPercent / 100));
  }

  const levyAmount = exception?.levyExempt
    ? 0
    : roundMoney(cif * (policy.welfareLevyPercent / 100));
  const withholdingAmount = exception?.withholdingExempt
    ? 0
    : roundMoney(cif * (policy.withholdingPercent / 100));

  const dutyNote = input.dutyUnclear
    ? "The stored duty rate is unclear, so it was not used."
    : input.dutyPercent == null
      ? "No duty rate is stored for this code."
      : null;

  const lines: TaxLineView[] = [
    line("duty", dutyKnown ? `${trimRate(input.dutyPercent!)}%` : "—", dutyAmount, rate, dutyNote),
    line(
      "excise",
      excisePercent == null ? "—" : `${trimRate(excisePercent)}%`,
      exciseAmount,
      rate,
      exciseNote,
    ),
    line(
      "vat",
      exception?.vatExempt ? "Exempt" : `${trimRate(policy.vatPercent)}%`,
      vatAmount,
      rate,
      exception?.vatExempt ? "Not charged for this code." : null,
    ),
    line(
      "surtax",
      exception?.surtaxExempt ? "Exempt" : `${trimRate(policy.surtaxPercent)}%`,
      surtaxAmount,
      rate,
      surtaxNote,
    ),
    line(
      "levy",
      exception?.levyExempt ? "Exempt" : `${trimRate(policy.welfareLevyPercent)}%`,
      levyAmount,
      rate,
      exception?.levyExempt ? "Not charged for this code." : null,
    ),
    line(
      "withholding",
      exception?.withholdingExempt ? "Exempt" : `${trimRate(policy.withholdingPercent)}%`,
      withholdingAmount,
      rate,
      exception?.withholdingExempt ? "Not charged for this code." : null,
    ),
  ];

  const total = lines.every((row) => row.amount != null)
    ? roundMoney(lines.reduce((sum, row) => sum + (row.amount ?? 0), 0))
    : null;

  return {
    cif: roundMoney(cif),
    cifEtb: toEtb(roundMoney(cif), rate),
    lines,
    total,
    totalEtb: toEtb(total, rate),
  };
}

function line(
  key: TaxLineView["key"],
  rateLabel: string,
  amount: number | null,
  exchangeRateEtb: number | null,
  note: string | null,
): TaxLineView {
  return {
    key,
    label: LINE_LABELS[key],
    rateLabel,
    amount,
    amountEtb: toEtb(amount, exchangeRateEtb),
    note,
  };
}

/** true = charge, false = not charged, null = cannot tell yet. */
function surtaxAppliesTo(
  dutyPercent: number | null,
  dutyUnclear: boolean,
  policy: TaxPolicyInput,
): boolean | null {
  if (policy.surtaxMode === "all_imports") return true;
  if (dutyUnclear || dutyPercent == null) return null;
  return dutyPercent + 1e-9 >= policy.surtaxDutyThresholdPercent;
}

export function taxOrderText(policy: TaxPolicyInput): string {
  return calculationOrderText(policy);
}
