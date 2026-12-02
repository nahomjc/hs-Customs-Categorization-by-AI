/**
 * Parse ASYCUDA "Item Detail Description" pages from a customs declaration PDF.
 *
 * 1. Try ordinary text extraction.
 * 2. If the PDF has no text layer (a scan), render pages to images when a
 *    renderer is available, then ask an OpenRouter vision model for strict JSON
 *    per page (lib/ai-json.ts). The model name is optional
 *    (HS_VISION_MODEL, default a cheap vision model).
 *
 * Each inner "Item Description" row becomes its own record (one product under
 * a bundled HS line). Nothing is saved here.
 */
import { requestJsonObject, type AiCallResult, type AiMessage } from "../ai-json";
import { fetchOpenRouter } from "../openrouterFetch";
import { normalizeVddHsCode, parseOptionalNumber } from "./normalize";
import type { VddInvalidRow, VddParsedRecord } from "./import-vdd-xlsx";

export const DEFAULT_VISION_MODEL = "openai/gpt-4o-mini";

export function getVisionModel(): string {
  const v = process.env.HS_VISION_MODEL?.trim();
  return v || DEFAULT_VISION_MODEL;
}

export type CustomsDescLine = {
  description: string;
  unitPriceDeclared?: string | null;
  unitPriceAssessed?: string | null;
  quantity?: string | null;
  totalAmount?: string | null;
  currency?: string | null;
};

export type CustomsItemBlock = {
  declarationNumber?: string | null;
  itemNumber?: string | null;
  hsCode?: string | null;
  commercialDescription?: string | null;
  origin?: string | null;
  declaredQuantity?: string | null;
  unit?: string | null;
  netMass?: string | null;
  itemTotalPrice?: string | null;
  currency?: string | null;
  lines: CustomsDescLine[];
};

export type CustomsPageExtract = {
  declarationNumber?: string | null;
  items: CustomsItemBlock[];
};

export type VisionPageInput = {
  page: number;
  /** data:image/png;base64,... when a page image could be rendered. */
  imageDataUrl?: string;
  /** Embedded text of the page, when any was found. */
  text?: string;
};

export type VisionPageFn = (input: VisionPageInput) => Promise<CustomsPageExtract>;

export type RenderPagesFn = (
  buffer: Buffer,
) => Promise<Array<{ page: number; imageDataUrl: string }>>;

export type CustomsPdfParseResult = {
  method: "text" | "vision" | "empty";
  pageCount: number;
  validRows: VddParsedRecord[];
  invalidRows: VddInvalidRow[];
  rawItems: CustomsItemBlock[];
};

function clean(value: string | null | undefined): string | null {
  const s = (value ?? "").replace(/\s+/g, " ").trim();
  return s || null;
}

function labelValue(text: string, labels: string[]): string | null {
  const joined = labels.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const re = new RegExp(
    `(?:${joined})\\s*[:.]\\s*([^\\n]+)`,
    "i",
  );
  const m = re.exec(text);
  return m ? clean(m[1]) : null;
}

/**
 * Build VDD rows from one or more item blocks. Inner description rows are
 * stored separately (a customs line may bundle several products under one code).
 */
export function recordsFromCustomsItems(
  items: CustomsItemBlock[],
  options?: { sourceFileName?: string },
): { validRows: VddParsedRecord[]; invalidRows: VddInvalidRow[]; rawItems: CustomsItemBlock[] } {
  const validRows: VddParsedRecord[] = [];
  const invalidRows: VddInvalidRow[] = [];
  let rowNumber = 1;
  for (const item of items) {
    const hsCode = normalizeVddHsCode(item.hsCode);
    const lines =
      item.lines.length > 0
        ? item.lines
        : item.commercialDescription
          ? [{ description: item.commercialDescription }]
          : [];
    if (!hsCode || lines.length === 0) {
      invalidRows.push({
        sourceRowNumber: rowNumber,
        reasons: [
          !hsCode ? "No valid HS code on this item" : "No item description rows",
        ],
        rawRow: {
          declarationNumber: item.declarationNumber ?? "",
          itemNumber: item.itemNumber ?? "",
          hsCode: item.hsCode ?? "",
        },
      });
      rowNumber++;
      continue;
    }
    for (const line of lines) {
      const desc = clean(line.description);
      if (!desc) {
        invalidRows.push({
          sourceRowNumber: rowNumber,
          reasons: ["Empty description row"],
          rawRow: {
            declarationNumber: item.declarationNumber ?? "",
            itemNumber: item.itemNumber ?? "",
            hsCode: hsCode,
          },
        });
        rowNumber++;
        continue;
      }
      const declared = parseOptionalNumber(line.unitPriceDeclared);
      const assessed = parseOptionalNumber(line.unitPriceAssessed);
      const currency = (line.currency || item.currency || "USD").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3) || "USD";
      const record: VddParsedRecord = {
        sourceRowNumber: rowNumber,
        importerName: null,
        declarationNumber: clean(item.declarationNumber),
        itemNumber: clean(item.itemNumber),
        hsCode,
        unitOfQuantity: clean(line.quantity ? item.unit : item.unit),
        originCode: clean(item.origin),
        countryName: null,
        brandOrMake: null,
        model: null,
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
        declaredUnitPrice: declared,
        assessedUnitPrice: assessed,
        netMass: parseOptionalNumber(item.netMass),
        grossMass: null,
        currencyCode: currency,
        normalizedText: `${desc} ${hsCode} ${item.declarationNumber ?? ""}`.toLowerCase(),
        normalizedData: {
          declarationNumber: item.declarationNumber ?? null,
          itemNumber: item.itemNumber ?? null,
          source: "customs_declaration",
          sourceFile: options?.sourceFileName ?? null,
        },
        rawRow: {
          description: desc,
          hsCode,
          declarationNumber: item.declarationNumber ?? "",
          itemNumber: item.itemNumber ?? "",
          unitPriceDeclared: line.unitPriceDeclared ?? "",
          unitPriceAssessed: line.unitPriceAssessed ?? "",
        },
        extraAttributes: {},
        dataQualityFlags: [],
      };
      validRows.push(record);
      rowNumber++;
    }
  }
  return { validRows, invalidRows, rawItems: items };
}

function parseTableLine(line: string): CustomsDescLine | null {
  const trimmed = line.replace(/\s+/g, " ").trim();
  if (!trimmed) return null;
  if (/^(desc(?:ription)?|unit price|qty|quantity|total|currency|item description)\b/i.test(trimmed)) {
    return null;
  }
  // Description, then 2–5 numeric columns (declared, assessed, qty, total)
  const m = trimmed.match(/^(.*?)(?:\s+)(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)(?:\s+(\d+(?:\.\d+)?))?(?:\s+(\d+(?:\.\d+)?))?(?:\s+([A-Z]{3}))?\s*$/);
  if (!m) {
    // A description-only leftover line (no prices yet)
    if (/[a-z]/i.test(trimmed) && trimmed.length >= 4 && !/declaration number|item number|hs code/i.test(trimmed)) {
      return { description: trimmed };
    }
    return null;
  }
  const description = clean(m[1]);
  if (!description) return null;
  return {
    description,
    unitPriceDeclared: m[2],
    unitPriceAssessed: m[3],
    quantity: m[4] ?? null,
    totalAmount: m[5] ?? null,
    currency: m[6] ?? null,
  };
}

/** Parse a text layer (or OCR dump) of one or more Item Detail Description pages. */
export function parseCustomsDeclarationText(text: string): CustomsItemBlock[] {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return [];

  // Some extractors already return the JSON we asked the vision model for.
  const asJson = tryParseExtractJson(trimmed);
  if (asJson) return flattenExtracts([asJson]);

  const chunks = trimmed.split(/(?=Declaration\s+Number\b)/i);
  const items: CustomsItemBlock[] = [];
  for (const chunk of chunks) {
    const declarationNumber = labelValue(chunk, ["Declaration Number", "Declaration No", "Decl No"]);
    const itemNumber = labelValue(chunk, ["Item Number", "Item No", "Item #"]);
    const hsCode = labelValue(chunk, ["HS Code", "H.S. Code", "HSCODE", "Tariff"]);
    const commercialDescription = labelValue(chunk, ["Commercial Description", "Goods Description"]);
    const origin = labelValue(chunk, ["Origin", "Country of Origin"]);
    const declaredQuantity = labelValue(chunk, ["Declared Quantity", "Quantity"]);
    const unit = labelValue(chunk, ["Unit", "Unit of Quantity"]);
    const netMass = labelValue(chunk, ["Net Mass", "Net Weight"]);
    const itemTotalPrice = labelValue(chunk, ["Item Total Price", "Total Price"]);
    const currency = labelValue(chunk, ["Currency"]);

    const tableStart = chunk.search(/Item\s+Description\b/i);
    const tableText = tableStart >= 0 ? chunk.slice(tableStart) : chunk;
    const lines: CustomsDescLine[] = [];
    for (const rawLine of tableText.split(/\r?\n/)) {
      const parsed = parseTableLine(rawLine);
      if (!parsed) continue;
      if (/^(declaration|item number|hs code|origin|commercial)/i.test(parsed.description)) continue;
      // Merge a description-only line with the next priced line when needed
      const prev = lines[lines.length - 1];
      if (prev && !prev.unitPriceDeclared && parsed.unitPriceDeclared && !/[a-z]/i.test(parsed.description)) {
        prev.unitPriceDeclared = parsed.unitPriceDeclared;
        prev.unitPriceAssessed = parsed.unitPriceAssessed;
        prev.quantity = parsed.quantity;
        prev.totalAmount = parsed.totalAmount;
        prev.currency = parsed.currency;
        continue;
      }
      lines.push(parsed);
    }

    if (!declarationNumber && !hsCode && lines.length === 0) continue;
    items.push({
      declarationNumber,
      itemNumber,
      hsCode,
      commercialDescription,
      origin,
      declaredQuantity,
      unit,
      netMass,
      itemTotalPrice,
      currency,
      lines,
    });
  }
  return items;
}

function tryParseExtractJson(text: string): CustomsPageExtract | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const value: unknown = JSON.parse(text.slice(start, end + 1));
    return normalizeExtract(value);
  } catch {
    return null;
  }
}

function asString(v: unknown): string | null {
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  if (typeof v === "string") return clean(v);
  return null;
}

export function normalizeExtract(value: unknown): CustomsPageExtract | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const o = value as Record<string, unknown>;
  const itemsRaw = Array.isArray(o.items) ? o.items : Array.isArray(o.pages) ? o.pages : [];
  const items: CustomsItemBlock[] = [];
  const declarationNumber = asString(o.declarationNumber ?? o.declaration_number);
  for (const raw of itemsRaw) {
    if (!raw || typeof raw !== "object") continue;
    const it = raw as Record<string, unknown>;
    const linesRaw = Array.isArray(it.lines)
      ? it.lines
      : Array.isArray(it.descriptionRows)
        ? it.descriptionRows
        : [];
    const lines: CustomsDescLine[] = [];
    for (const lr of linesRaw) {
      if (!lr || typeof lr !== "object") continue;
      const l = lr as Record<string, unknown>;
      const description = asString(l.description ?? l.desc ?? l.commercialDescription);
      if (!description) continue;
      lines.push({
        description,
        unitPriceDeclared: asString(l.unitPriceDeclared ?? l.declared ?? l.unit_price_declared),
        unitPriceAssessed: asString(l.unitPriceAssessed ?? l.assessed ?? l.unit_price_assessed),
        quantity: asString(l.quantity ?? l.qty),
        totalAmount: asString(l.totalAmount ?? l.total),
        currency: asString(l.currency),
      });
    }
    items.push({
      declarationNumber: asString(it.declarationNumber) ?? declarationNumber,
      itemNumber: asString(it.itemNumber ?? it.item_number),
      hsCode: asString(it.hsCode ?? it.hs_code),
      commercialDescription: asString(it.commercialDescription),
      origin: asString(it.origin),
      declaredQuantity: asString(it.declaredQuantity),
      unit: asString(it.unit),
      netMass: asString(it.netMass),
      itemTotalPrice: asString(it.itemTotalPrice),
      currency: asString(it.currency),
      lines,
    });
  }
  if (items.length === 0 && (declarationNumber || asString(o.hsCode))) {
    // A single item object (no items[])
    return normalizeExtract({ items: [o], declarationNumber });
  }
  return { declarationNumber, items };
}

function flattenExtracts(pages: CustomsPageExtract[]): CustomsItemBlock[] {
  const items: CustomsItemBlock[] = [];
  for (const page of pages) {
    for (const item of page.items) {
      items.push({
        ...item,
        declarationNumber: item.declarationNumber ?? page.declarationNumber,
      });
    }
  }
  return items;
}

const VISION_SYSTEM = `You extract customs declaration "Item Detail Description" pages.
Return ONLY a JSON object with this shape:
{"declarationNumber":"string or null","items":[{"itemNumber":"string","hsCode":"digits","commercialDescription":"string or null","origin":"string or null","declaredQuantity":"string or null","unit":"string or null","netMass":"string or null","itemTotalPrice":"string or null","currency":"string or null","lines":[{"description":"inner row text","unitPriceDeclared":"number or string","unitPriceAssessed":"number or string","quantity":"string or null","totalAmount":"string or null","currency":"string or null"}]}]}
Use the inner Item Description table rows as "lines". Do not invent rows or prices. If a field is missing, use null.`;

export function buildVisionMessages(input: VisionPageInput): AiMessage[] {
  const hint = input.text?.trim()
    ? `\nAny embedded text from this page:\n${input.text.trim().slice(0, 4000)}`
    : "";
  return [
    { role: "system", content: VISION_SYSTEM },
    {
      role: "user",
      content: `Extract every item and every inner description row from this customs declaration page (page ${input.page}).${hint}`,
    },
  ];
}

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

async function defaultVisionCall(
  input: VisionPageInput,
  model: string,
  messages: AiMessage[],
  maxTokens: number,
): Promise<AiCallResult> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set");
  const outgoing = messages.map((m, idx) => {
    const isLastUser = m.role === "user" && !messages.slice(idx + 1).some((x) => x.role === "user");
    if (isLastUser && input.imageDataUrl) {
      return {
        role: "user" as const,
        content: [
          { type: "text", text: m.content },
          { type: "image_url", image_url: { url: input.imageDataUrl } },
        ],
      };
    }
    return { role: m.role, content: m.content };
  });
  const res = await fetchOpenRouter(
    OPENROUTER_URL,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3010",
      },
      body: JSON.stringify({
        model,
        messages: outgoing,
        temperature: 0,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
      }),
    },
    60_000,
  );
  if (!res.ok) throw new Error(`OpenRouter API error: ${res.status}`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string }; finish_reason?: string | null }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("Empty vision reply");
  return { content, finishReason: data.choices?.[0]?.finish_reason ?? null };
}

export async function extractPageWithVision(
  input: VisionPageInput,
  deps?: { vision?: VisionPageFn; model?: string },
): Promise<CustomsPageExtract> {
  if (deps?.vision) return deps.vision(input);
  const model = deps?.model ?? getVisionModel();
  const { parsed } = await requestJsonObject<Record<string, unknown>>(
    (messages, maxTokens) => defaultVisionCall(input, model, messages, maxTokens),
    buildVisionMessages(input),
    {
      maxTokens: 1800,
      retryMaxTokens: 2800,
      requiredKeys: ["items"],
      label: "customs pdf vision",
    },
  );
  const extracted = normalizeExtract(parsed);
  return extracted ?? { items: [] };
}

export async function extractPdfText(buffer: Buffer): Promise<{ text: string; pageCount: number }> {
  try {
    const pdfParse = (await import("pdf-parse")).default as (buf: Buffer) => Promise<{ text?: string; numpages?: number }>;
    const data = await pdfParse(buffer);
    return { text: (data?.text ?? "").trim(), pageCount: data?.numpages ?? 0 };
  } catch (error) {
    console.warn(
      "[VDD customs PDF] text extraction failed:",
      error instanceof Error ? error.message : error,
    );
    return { text: "", pageCount: 0 };
  }
}

/**
 * Render PDF pages to PNG data URLs using pdftoppm when it is on PATH.
 * Returns an empty list when no renderer is available (the caller may then
 * send the whole PDF to the vision model, or fail with a clear message).
 */
export async function renderPdfPagesWithPoppler(buffer: Buffer): Promise<Array<{ page: number; imageDataUrl: string }>> {
  const { mkdtemp, writeFile, readFile, readdir, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { spawn } = await import("node:child_process");
  const dir = await mkdtemp(join(tmpdir(), "hs-customs-pdf-"));
  try {
    const pdfPath = join(dir, "in.pdf");
    await writeFile(pdfPath, buffer);
    const prefix = join(dir, "page");
    await new Promise<void>((resolve, reject) => {
      const child = spawn("pdftoppm", ["-png", "-r", "150", pdfPath, prefix], { windowsHide: true });
      child.on("error", reject);
      child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`pdftoppm exited ${code}`))));
    });
    const files = (await readdir(dir))
      .filter((f) => f.toLowerCase().endsWith(".png"))
      .sort();
    const pages: Array<{ page: number; imageDataUrl: string }> = [];
    for (let i = 0; i < files.length; i++) {
      const bytes = await readFile(join(dir, files[i]));
      pages.push({
        page: i + 1,
        imageDataUrl: `data:image/png;base64,${bytes.toString("base64")}`,
      });
    }
    return pages;
  } catch {
    return [];
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function parseCustomsDeclarationPdf(
  buffer: Buffer,
  deps?: {
    vision?: VisionPageFn;
    renderPages?: RenderPagesFn;
    sourceFileName?: string;
  },
): Promise<CustomsPdfParseResult> {
  const extracted = await extractPdfText(buffer);
  const fromText = parseCustomsDeclarationText(extracted.text);
  const textHasItems = fromText.some(
    (it) => (it.lines.length > 0 || it.commercialDescription) && it.hsCode,
  );
  if (textHasItems) {
    const built = recordsFromCustomsItems(fromText, { sourceFileName: deps?.sourceFileName });
    return { method: "text", pageCount: extracted.pageCount, ...built };
  }

  const render = deps?.renderPages ?? renderPdfPagesWithPoppler;
  let pages: Array<{ page: number; imageDataUrl?: string; text?: string }> = [];
  try {
    pages = await render(buffer);
  } catch {
    pages = [];
  }
  if (pages.length === 0) {
    // No page images: one vision call over the (possibly empty) text, or a single virtual page.
    pages = [{ page: 1, text: extracted.text || undefined }];
  }

  const extracts: CustomsPageExtract[] = [];
  for (const page of pages) {
    try {
      extracts.push(await extractPageWithVision(page, { vision: deps?.vision }));
    } catch (error) {
      console.warn(
        "[VDD customs PDF] vision failed on page",
        page.page,
        error instanceof Error ? error.message : error,
      );
    }
  }
  const items = flattenExtracts(extracts);
  const built = recordsFromCustomsItems(items, { sourceFileName: deps?.sourceFileName });
  const method = items.length > 0 ? "vision" : "empty";
  return { method, pageCount: pages.length || extracted.pageCount, ...built };
}
