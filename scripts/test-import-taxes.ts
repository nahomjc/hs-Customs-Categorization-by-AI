/**
 * Duty, tax and price-risk checks. No database and no network.
 *
 *   npm run test:import-taxes
 */
import "./stub-server-only";
import assert from "node:assert/strict";
import { normalizeDutyRate } from "../lib/import-cases/duty-format";
import { formatDutyRateFromSnapshot } from "../lib/import-cases/duty-rate-display";
import { parseDutyRate } from "../lib/import-cases/tariff-lookup";
import { calculateTaxes } from "../lib/import-taxes/calculate";
import { ETHIOPIA_TAX_DEFAULTS } from "../lib/import-taxes/defaults";
import {
  buildTaxEstimate,
  classifyPriceRisk,
  readDuty,
} from "../lib/import-taxes/estimate";
import { FREIGHT_INSURANCE_MISSING } from "../lib/import-taxes/types";
import type { ProductTaxSource, TaxPolicyInput } from "../lib/import-taxes/types";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (error) {
    failed++;
    console.error(`FAIL ${name}`);
    console.error(error);
  }
}

function amount(result: ReturnType<typeof calculateTaxes>, key: "duty" | "excise" | "vat" | "surtax" | "levy" | "withholding") {
  return result.lines.find((line) => line.key === key)?.amount;
}

const policy: TaxPolicyInput = { ...ETHIOPIA_TAX_DEFAULTS, surtaxMode: "all_imports" };

test("public example: CIF 100,000 at 10% duty, surtax on all imports", () => {
  const result = calculateTaxes({
    cif: 100_000,
    dutyPercent: 10,
    dutyUnclear: false,
    policy,
    exception: null,
    exchangeRateEtb: null,
  });
  assert.equal(amount(result, "duty"), 10_000);
  assert.equal(amount(result, "excise"), 0);
  assert.equal(amount(result, "vat"), 16_500);
  assert.equal(amount(result, "surtax"), 12_650);
  assert.equal(amount(result, "levy"), 3_000);
  assert.equal(amount(result, "withholding"), 3_000);
  assert.equal(result.total, 45_150);
  assert.equal(result.totalEtb, null);
});

test("exemptions remove VAT, surtax, levy and withholding from the total", () => {
  const result = calculateTaxes({
    cif: 100_000,
    dutyPercent: 10,
    dutyUnclear: false,
    policy,
    exception: {
      excisePercent: null,
      vatExempt: true,
      surtaxExempt: true,
      levyExempt: true,
      withholdingExempt: true,
    },
    exchangeRateEtb: null,
  });
  assert.equal(amount(result, "duty"), 10_000);
  assert.equal(amount(result, "vat"), 0);
  assert.equal(amount(result, "surtax"), 0);
  assert.equal(amount(result, "levy"), 0);
  assert.equal(amount(result, "withholding"), 0);
  assert.equal(result.total, 10_000);
});

test("VAT exemption still lets surtax use CIF + duty when surtax is charged", () => {
  const result = calculateTaxes({
    cif: 100_000,
    dutyPercent: 10,
    dutyUnclear: false,
    policy,
    exception: {
      excisePercent: null,
      vatExempt: true,
      surtaxExempt: false,
      levyExempt: false,
      withholdingExempt: false,
    },
    exchangeRateEtb: null,
  });
  assert.equal(amount(result, "vat"), 0);
  assert.equal(amount(result, "surtax"), 11_000);
  assert.equal(result.total, 27_000);
});

test("surtax threshold mode skips surtax under 25% and charges it at 25%", () => {
  const threshold: TaxPolicyInput = { ...policy, surtaxMode: "duty_threshold" };
  const low = calculateTaxes({
    cif: 100_000,
    dutyPercent: 10,
    dutyUnclear: false,
    policy: threshold,
    exception: null,
    exchangeRateEtb: null,
  });
  assert.equal(amount(low, "surtax"), 0);
  assert.equal(low.total, 32_500);

  const at = calculateTaxes({
    cif: 100_000,
    dutyPercent: 25,
    dutyUnclear: false,
    policy: threshold,
    exception: null,
    exchangeRateEtb: null,
  });
  assert.equal(amount(at, "duty"), 25_000);
  assert.equal(amount(at, "vat"), 18_750);
  assert.equal(amount(at, "surtax"), 14_375);
  assert.equal(at.total, 64_125);
});

test("excise is charged on CIF plus duty when a code rate is set", () => {
  const result = calculateTaxes({
    cif: 100_000,
    dutyPercent: 10,
    dutyUnclear: false,
    policy,
    exception: {
      excisePercent: 5,
      vatExempt: false,
      surtaxExempt: false,
      levyExempt: false,
      withholdingExempt: false,
    },
    exchangeRateEtb: null,
  });
  assert.equal(amount(result, "excise"), 5_500);
  assert.equal(amount(result, "vat"), 17_325);
  assert.equal(amount(result, "surtax"), 13_282.5);
  assert.equal(result.total, 52_107.5);
});

test("exchange rate converts the total and is omitted when no rate is entered", () => {
  const converted = calculateTaxes({
    cif: 100_000,
    dutyPercent: 10,
    dutyUnclear: false,
    policy,
    exception: null,
    exchangeRateEtb: 50,
  });
  assert.equal(converted.totalEtb, 2_257_500);
  assert.equal(amount(converted, "duty"), 10_000);

  const plain = calculateTaxes({
    cif: 100_000,
    dutyPercent: 10,
    dutyUnclear: false,
    policy,
    exception: null,
    exchangeRateEtb: null,
  });
  assert.equal(plain.totalEtb, null);
  assert.equal(plain.cifEtb, null);
});

test("duty normalization keeps clear fractions and flags a bare 0.5", () => {
  assert.equal(normalizeDutyRate("0.35").display, "35%");
  assert.equal(normalizeDutyRate("0.35").percent, 35);
  assert.equal(normalizeDutyRate("0.35").ambiguous, false);
  assert.equal(normalizeDutyRate("0.15").display, "15%");
  assert.equal(normalizeDutyRate("20").percent, 20);
  assert.equal(normalizeDutyRate("30%").percent, 30);
  assert.equal(normalizeDutyRate("0.5%").percent, 0.5);
  assert.equal(normalizeDutyRate("0.5%").ambiguous, false);
  assert.equal(normalizeDutyRate("0.5").ambiguous, true);
  assert.equal(normalizeDutyRate("0.5").percent, null);
  assert.equal(normalizeDutyRate("0.50").ambiguous, true);
  assert.equal(normalizeDutyRate("0.5000").ambiguous, true);
  assert.equal(readDuty("0.5").unclear, true);
  assert.equal(parseDutyRate("0.5"), null);
  assert.equal(parseDutyRate("0.35"), "35.0000");
  assert.equal(
    formatDutyRateFromSnapshot({ customsDutyRate: null, otherCharges: { dutyRateDisplay: "0.5" } }),
    "Unclear",
  );
  assert.equal(formatDutyRateFromSnapshot({ customsDutyRate: "35.0000" }), "35%");
});

function product(overrides: Partial<ProductTaxSource> = {}): ProductTaxSource {
  return {
    productId: "p1",
    sequence: 1,
    description: "Wheat flour",
    groupId: "g1",
    groupCode: "GRP-001",
    hsCode: "11010000",
    quantity: 1,
    unit: "KG",
    unitPrice: 100_000,
    lineTotal: 100_000,
    dutyRaw: "10%",
    assessedUnitPrice: null,
    assessedUnit: null,
    declarationNumber: null,
    ...overrides,
  };
}

test("missing freight does not invent a CIF", () => {
  const estimate = buildTaxEstimate({
    policy,
    exceptions: [],
    valuation: {
      freightMode: null,
      freightValue: null,
      insuranceMode: "amount",
      insuranceValue: 0,
      exchangeRateEtb: null,
    },
    currencyCode: "USD",
    products: [product()],
  });
  assert.equal(estimate.missingMessage, FREIGHT_INSURANCE_MISSING);
  assert.equal(estimate.caseInvoice, null);
  assert.equal(estimate.groups[0]?.invoice, null);
  assert.equal(estimate.groups[0]?.products[0]?.invoice, null);
});

test("entered zero freight and insurance reproduce the public example", () => {
  const estimate = buildTaxEstimate({
    policy,
    exceptions: [],
    valuation: {
      freightMode: "amount",
      freightValue: 0,
      insuranceMode: "amount",
      insuranceValue: 0,
      exchangeRateEtb: null,
    },
    currencyCode: "USD",
    products: [product()],
  });
  assert.equal(estimate.missingMessage, null);
  assert.equal(estimate.caseInvoice?.total, 45_150);
  assert.equal(estimate.caseInvoice?.cif, 100_000);
});

test("percent freight and insurance are added only from the figures entered", () => {
  const estimate = buildTaxEstimate({
    policy,
    exceptions: [],
    valuation: {
      freightMode: "percent",
      freightValue: 10,
      insuranceMode: "percent",
      insuranceValue: 2,
      exchangeRateEtb: null,
    },
    currencyCode: "USD",
    products: [product({ unitPrice: 1000, lineTotal: 1000 })],
  });
  assert.equal(estimate.caseInvoice?.cif, 1_120);
});

test("ETB conversion is applied only with a rate, and not when the invoice is already in ETB", () => {
  const converted = buildTaxEstimate({
    policy,
    exceptions: [],
    valuation: {
      freightMode: "amount",
      freightValue: 0,
      insuranceMode: "amount",
      insuranceValue: 0,
      exchangeRateEtb: 50,
    },
    currencyCode: "USD",
    products: [product()],
  });
  assert.equal(converted.etbConversionApplied, true);
  assert.equal(converted.caseInvoice?.totalEtb, 2_257_500);

  const birr = buildTaxEstimate({
    policy,
    exceptions: [],
    valuation: {
      freightMode: "amount",
      freightValue: 0,
      insuranceMode: "amount",
      insuranceValue: 0,
      exchangeRateEtb: 50,
    },
    currencyCode: "ETB",
    products: [product()],
  });
  assert.equal(birr.etbConversionApplied, false);
  assert.equal(birr.caseInvoice?.totalEtb, null);
  assert.equal(birr.caseInvoice?.total, 45_150);
});

test("likely customs price and extra tax use the past assessed unit price", () => {
  const estimate = buildTaxEstimate({
    policy,
    exceptions: [],
    valuation: {
      freightMode: "amount",
      freightValue: 0,
      insuranceMode: "amount",
      insuranceValue: 0,
      exchangeRateEtb: null,
    },
    currencyCode: "USD",
    products: [
      product({
        quantity: 1,
        unitPrice: 100_000,
        lineTotal: 100_000,
        unit: "KG",
        assessedUnitPrice: 150_000,
        assessedUnit: "kilograms",
        declarationNumber: "2026AAK412933",
      }),
    ],
  });
  const row = estimate.groups[0]?.products[0];
  assert.equal(row?.invoice?.total, 45_150);
  assert.equal(row?.likely?.cif, 150_000);
  assert.equal(row?.likely?.total, 67_725);
  assert.equal(row?.priceRisk?.extraTax, 22_575);
  assert.equal(row?.priceRisk?.declarationNumber, "2026AAK412933");
  assert.equal(estimate.priceRiskCount, 1);
  assert.equal(estimate.caseLikelyProductCount, 1);
});

test("price risk uses the threshold and stays silent when units differ or there is no match", () => {
  assert.equal(
    classifyPriceRisk({
      invoiceUnitPrice: 69,
      assessedUnitPrice: 100,
      invoiceUnit: "KG",
      assessedUnit: "kg",
      thresholdPercent: 70,
    }),
    "warning",
  );
  assert.equal(
    classifyPriceRisk({
      invoiceUnitPrice: 70,
      assessedUnitPrice: 100,
      invoiceUnit: "KG",
      assessedUnit: "kg",
      thresholdPercent: 70,
    }),
    "within_threshold",
  );
  assert.equal(
    classifyPriceRisk({
      invoiceUnitPrice: 10,
      assessedUnitPrice: 100,
      invoiceUnit: "KG",
      assessedUnit: "PCS",
      thresholdPercent: 70,
    }),
    "unit_mismatch",
  );
  assert.equal(
    classifyPriceRisk({
      invoiceUnitPrice: 10,
      assessedUnitPrice: null,
      invoiceUnit: "KG",
      assessedUnit: "KG",
      thresholdPercent: 70,
    }),
    "no_match",
  );

  const mismatched = buildTaxEstimate({
    policy,
    exceptions: [],
    valuation: {
      freightMode: "amount",
      freightValue: 0,
      insuranceMode: "amount",
      insuranceValue: 0,
      exchangeRateEtb: null,
    },
    currencyCode: "USD",
    products: [
      product({
        unit: "KG",
        assessedUnitPrice: 150_000,
        assessedUnit: "PCS",
        declarationNumber: "DEC-1",
      }),
    ],
  });
  assert.equal(mismatched.priceRiskCount, 0);
  assert.equal(mismatched.groups[0]?.products[0]?.likely, null);
  assert.equal(mismatched.caseLikely, null);
});

test("an unclear duty rate is not guessed inside the case total", () => {
  const estimate = buildTaxEstimate({
    policy,
    exceptions: [],
    valuation: {
      freightMode: "amount",
      freightValue: 0,
      insuranceMode: "amount",
      insuranceValue: 0,
      exchangeRateEtb: null,
    },
    currencyCode: "USD",
    products: [product({ dutyRaw: "0.5" })],
  });
  assert.equal(estimate.caseInvoice?.total, null);
  assert.equal(estimate.groups[0]?.products[0]?.invoice?.lines.find((l) => l.key === "duty")?.amount, null);
  assert.match(estimate.groups[0]?.products[0]?.note ?? "", /unclear/);
});

console.log(`${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
