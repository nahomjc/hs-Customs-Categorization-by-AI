/**
 * Pick a VDD / customs parser from the uploaded file type (Excel, CSV, or an
 * ASYCUDA declaration PDF). Preview and import both go through here, so nothing
 * is saved until the admin reviews the rows and confirms.
 */
import { normalizeVddHsCode, parseOptionalNumber, normalizeTextField, normalizeCurrencyCode, normalizeOriginCode } from "./normalize";
import { parseVddWorkbookBuffer, type ParseVddWorkbookOptions, type VddParseResult, type VddParsedRecord, type VddInvalidRow } from "./import-vdd-xlsx";
import { parseCustomsDeclarationPdf, type VisionPageFn, type RenderPagesFn } from "./customs-pdf";
import type { VddFieldKey } from "./column-map";

export type VddSourceKind = "xlsx" | "csv" | "pdf";

export function detectVddSourceKind(fileName: string): VddSourceKind | null {
  const name = fileName.toLowerCase();
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) return "xlsx";
  if (name.endsWith(".csv")) return "csv";
  if (name.endsWith(".pdf")) return "pdf";
  return null;
}

export function vddFileAcceptMessage(): string {
  return "Please upload an Excel, CSV or customs declaration PDF file.";
}

export async function parseVddSource(
  buffer: Buffer,
  fileName: string,
  options: ParseVddWorkbookOptions & {
    vision?: VisionPageFn;
    renderPages?: RenderPagesFn;
  } = {},
): Promise<VddParseResult & { sourceKind: VddSourceKind; parseMethod?: string }> {
  const kind = detectVddSourceKind(fileName);
  if (!kind) {
    return {
      sourceKind: "xlsx",
      sheetNames: [],
      sheetName: "",
      headers: [],
      detectedMappings: {},
      effectiveMappings: {},
      customFieldMappings: {},
      extraHeaders: [],
      totalDataRows: 0,
      validRows: [],
      invalidRows: [{ sourceRowNumber: 0, reasons: [vddFileAcceptMessage()], rawRow: {} }],
      previewRows: [],
    };
  }
  if (kind === "pdf") {
    const parsed = await parseCustomsDeclarationPdf(buffer, {
      vision: options.vision,
      renderPages: options.renderPages,
      sourceFileName: fileName,
    });
    const previewLimit = options.previewLimit ?? 100;
    const previewRows = [...parsed.validRows, ...parsed.invalidRows.map((r) => ({
      sourceRowNumber: r.sourceRowNumber,
      valid: false as const,
      reasons: r.reasons,
      record: null as VddParsedRecord | null,
      raw: r,
    }))].sort((a, b) => a.sourceRowNumber - b.sourceRowNumber).slice(0, previewLimit);

    return {
      sourceKind: "pdf",
      parseMethod: parsed.method,
      sheetNames: [fileName],
      sheetName: fileName,
      headers: [
        "declaration_number",
        "item_number",
        "hs_code",
        "commercial_description",
        "declared_unit_price",
        "assessed_unit_price",
        "origin_code",
        "currency_code",
      ],
      detectedMappings: {},
      effectiveMappings: {},
      customFieldMappings: {},
      extraHeaders: [],
      totalDataRows: parsed.validRows.length + parsed.invalidRows.length,
      validRows: parsed.validRows,
      invalidRows: parsed.invalidRows,
      previewRows: previewRows.map((row) => {
        if ("valid" in row && row.valid === false) {
          return {
            sourceRowNumber: row.sourceRowNumber,
            valid: false,
            reasons: row.reasons,
            data: {},
            extraAttributes: {},
            dataQualityFlags: [],
          };
        }
        const valid = parsed.validRows.find((r) => r.sourceRowNumber === row.sourceRowNumber)!;
        return {
          sourceRowNumber: valid.sourceRowNumber,
          valid: true,
          reasons: [],
          data: {
            hs_code: valid.hsCode,
            declaration_number: valid.declarationNumber,
            item_number: valid.itemNumber,
            common_name: valid.commonName,
            commercial_description: valid.commercialDescription,
            origin_code: valid.originCode,
            declared_unit_price: valid.declaredUnitPrice != null ? String(valid.declaredUnitPrice) : null,
            assessed_unit_price: valid.assessedUnitPrice != null ? String(valid.assessedUnitPrice) : null,
            currency_code: valid.currencyCode,
            unit_of_quantity: valid.unitOfQuantity,
          },
          extraAttributes: valid.extraAttributes,
          dataQualityFlags: valid.dataQualityFlags,
        };
      }),
    };
  }
  const workbook = parseVddWorkbookBuffer(buffer, options);
  return { ...workbook, sourceKind: kind };
}

/** Build importable rows from the preview table the admin has reviewed or edited. */
export function recordsFromReviewedRows(
  rows: unknown[],
): { validRows: VddParsedRecord[]; invalidRows: VddInvalidRow[] } {
  const validRows: VddParsedRecord[] = [];
  const invalidRows: VddInvalidRow[] = [];
  rows.forEach((raw, i) => {
    const sourceRowNumber =
      raw && typeof raw === "object" && "sourceRowNumber" in raw
        ? Number((raw as { sourceRowNumber?: unknown }).sourceRowNumber) || i + 1
        : i + 1;
    const data =
      raw && typeof raw === "object"
        ? ((raw as { data?: Record<string, unknown> }).data ??
          (raw as Record<string, unknown>))
        : {};
    const get = (k: string) => {
      const v = (data as Record<string, unknown>)[k];
      return v == null ? "" : String(v);
    };
    const hsCode = normalizeVddHsCode(get("hs_code") || get("hsCode"));
    const desc =
      normalizeTextField("commercial_description", get("commercial_description") || get("common_name") || get("description")) ??
      null;
    if (!hsCode || !desc) {
      invalidRows.push({
        sourceRowNumber,
        reasons: [!hsCode ? "No valid HS code" : "No description"],
        rawRow: { hsCode: get("hs_code"), description: desc ?? "" },
      });
      return;
    }
    validRows.push({
      sourceRowNumber,
      importerName: normalizeTextField("importer_name", get("importer_name")),
      declarationNumber: normalizeTextField("declaration_number", get("declaration_number")),
      itemNumber: normalizeTextField("item_number", get("item_number")),
      hsCode,
      unitOfQuantity: normalizeTextField("unit_of_quantity", get("unit_of_quantity")),
      originCode: normalizeOriginCode(get("origin_code")),
      countryName: normalizeTextField("country_name", get("country_name")),
      brandOrMake: normalizeTextField("brand_or_make", get("brand_or_make")),
      model: normalizeTextField("model", get("model")),
      commonName: desc,
      condition: null,
      commercialDescription: desc,
      appearance: null,
      material: null,
      size: null,
      productType: null,
      diameter: null,
      width: null,
      length: null,
      declaredUnitPrice: parseOptionalNumber(get("declared_unit_price")),
      assessedUnitPrice: parseOptionalNumber(get("assessed_unit_price")),
      netMass: parseOptionalNumber(get("net_mass")),
      grossMass: null,
      currencyCode: normalizeCurrencyCode(get("currency_code")),
      normalizedText: `${desc} ${hsCode}`.toLowerCase(),
      normalizedData: { reviewed: true },
      rawRow: data as Record<string, string>,
      extraAttributes: {},
      dataQualityFlags: [],
    });
  });
  return { validRows, invalidRows };
}

export type { VddFieldKey };
