/** Shared shapes for the duty and tax calculator. Pure data, no database. */

export type SurtaxMode = "all_imports" | "duty_threshold";
export type MoneyMode = "amount" | "percent";
export type TaxScopeType = "hs_code" | "chapter";

export type TaxPolicyInput = {
  vatPercent: number;
  surtaxPercent: number;
  surtaxMode: SurtaxMode;
  surtaxDutyThresholdPercent: number;
  welfareLevyPercent: number;
  withholdingPercent: number;
  priceRiskThresholdPercent: number;
};

export type TaxExceptionInput = {
  scopeType: TaxScopeType;
  scopeCode: string;
  excisePercent: number | null;
  vatExempt: boolean;
  surtaxExempt: boolean;
  levyExempt: boolean;
  withholdingExempt: boolean;
  effectiveFrom: string;
};

export type CaseValuationInput = {
  freightMode: MoneyMode | null;
  freightValue: number | null;
  insuranceMode: MoneyMode | null;
  insuranceValue: number | null;
  exchangeRateEtb: number | null;
};

export type ProductTaxSource = {
  productId: string;
  sequence: number;
  description: string;
  groupId: string;
  groupCode: string;
  hsCode: string | null;
  quantity: number | null;
  unit: string | null;
  unitPrice: number | null;
  lineTotal: number | null;
  /** Tariff text used to read the duty rate. Null when nothing is stored. */
  dutyRaw: string | null;
  assessedUnitPrice: number | null;
  assessedUnit: string | null;
  declarationNumber: string | null;
};

export type TaxLineView = {
  key: "duty" | "excise" | "vat" | "surtax" | "levy" | "withholding";
  label: string;
  rateLabel: string;
  amount: number | null;
  amountEtb: number | null;
  note: string | null;
};

export type TaxBasisView = {
  cif: number;
  cifEtb: number | null;
  lines: TaxLineView[];
  total: number | null;
  totalEtb: number | null;
};

export type PriceRiskView = {
  invoiceUnitPrice: number;
  assessedUnitPrice: number;
  unit: string;
  declarationNumber: string | null;
  extraTax: number | null;
  extraTaxEtb: number | null;
};

export type ProductTaxView = {
  productId: string;
  sequence: number;
  description: string;
  invoice: TaxBasisView | null;
  likely: TaxBasisView | null;
  priceRisk: PriceRiskView | null;
  note: string | null;
};

export type GroupTaxView = {
  groupId: string;
  groupCode: string;
  hsCode: string | null;
  invoice: TaxBasisView | null;
  likely: TaxBasisView | null;
  likelyProductCount: number;
  productCount: number;
  priceRiskCount: number;
  note: string | null;
  products: ProductTaxView[];
};

export type TaxEstimateView = {
  storageAvailable: boolean;
  policySource: "saved" | "standard";
  effectiveFrom: string | null;
  currencyCode: string | null;
  /** Saved rate, even when it is not applied (for example when the invoice is already in ETB). */
  exchangeRateEtb: number | null;
  etbConversionApplied: boolean;
  freightMode: MoneyMode | null;
  freightValue: number | null;
  insuranceMode: MoneyMode | null;
  insuranceValue: number | null;
  missingMessage: string | null;
  orderText: string;
  priceRiskThresholdPercent: number;
  priceRiskCount: number;
  groups: GroupTaxView[];
  caseInvoice: TaxBasisView | null;
  caseLikely: TaxBasisView | null;
  caseLikelyProductCount: number;
  caseProductCount: number;
};

export const FREIGHT_INSURANCE_MISSING = "Freight/insurance not entered";

export const CUSTOMS_GUIDE_URL = "https://customs.erca.gov.et";
