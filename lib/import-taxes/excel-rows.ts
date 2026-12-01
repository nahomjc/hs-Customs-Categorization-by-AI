import { lineAmount } from "./estimate";
import type { GroupTaxView, ProductTaxView, TaxEstimateView } from "./types";

export type ExcelGroupTaxRow = {
  groupCode: string;
  duty: number | null;
  excise: number | null;
  vat: number | null;
  surtax: number | null;
  levy: number | null;
  withholding: number | null;
  invoiceCif: number | null;
  invoiceTotal: number | null;
  likelyCif: number | null;
  likelyTotal: number | null;
  priceRisk: string;
  note: string;
};

export type ExcelProductTaxRow = {
  groupCode: string;
  sequence: number;
  description: string;
  invoiceCif: number | null;
  duty: number | null;
  excise: number | null;
  vat: number | null;
  surtax: number | null;
  levy: number | null;
  withholding: number | null;
  invoiceTotal: number | null;
  likelyCif: number | null;
  likelyTotal: number | null;
  invoiceUnitPrice: number | null;
  assessedUnitPrice: number | null;
  unit: string;
  declarationNumber: string;
  priceRisk: string;
  extraTax: number | null;
  note: string;
};

export function excelGroupTaxRows(estimate: TaxEstimateView): ExcelGroupTaxRow[] {
  return estimate.groups.map((group) => ({
    groupCode: group.groupCode,
    duty: lineAmount(group.invoice, "duty"),
    excise: lineAmount(group.invoice, "excise"),
    vat: lineAmount(group.invoice, "vat"),
    surtax: lineAmount(group.invoice, "surtax"),
    levy: lineAmount(group.invoice, "levy"),
    withholding: lineAmount(group.invoice, "withholding"),
    invoiceCif: group.invoice?.cif ?? null,
    invoiceTotal: group.invoice?.total ?? null,
    likelyCif: group.likely?.cif ?? null,
    likelyTotal: group.likely?.total ?? null,
    priceRisk: group.priceRiskCount > 0 ? "Price may be raised by customs" : "",
    note: group.note ?? estimate.missingMessage ?? "",
  }));
}

export function excelProductTaxRows(estimate: TaxEstimateView): ExcelProductTaxRow[] {
  const rows: ExcelProductTaxRow[] = [];
  for (const group of estimate.groups) {
    for (const product of group.products) {
      rows.push(productExcelRow(group, product));
    }
  }
  return rows;
}

function productExcelRow(group: GroupTaxView, product: ProductTaxView): ExcelProductTaxRow {
  return {
    groupCode: group.groupCode,
    sequence: product.sequence,
    description: product.description,
    invoiceCif: product.invoice?.cif ?? null,
    duty: lineAmount(product.invoice, "duty"),
    excise: lineAmount(product.invoice, "excise"),
    vat: lineAmount(product.invoice, "vat"),
    surtax: lineAmount(product.invoice, "surtax"),
    levy: lineAmount(product.invoice, "levy"),
    withholding: lineAmount(product.invoice, "withholding"),
    invoiceTotal: product.invoice?.total ?? null,
    likelyCif: product.likely?.cif ?? null,
    likelyTotal: product.likely?.total ?? null,
    invoiceUnitPrice: product.priceRisk?.invoiceUnitPrice ?? null,
    assessedUnitPrice: product.priceRisk?.assessedUnitPrice ?? null,
    unit: product.priceRisk?.unit ?? "",
    declarationNumber: product.priceRisk?.declarationNumber ?? "",
    priceRisk: product.priceRisk ? "Price may be raised by customs" : "",
    extraTax: product.priceRisk?.extraTax ?? null,
    note: product.note ?? "",
  };
}
