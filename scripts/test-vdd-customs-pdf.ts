/**
 * Offline tests for ASYCUDA customs-declaration PDF parsing (mocked vision),
 * reviewed-row rebuild, and declaration+item+desc dedupe. No live model, no
 * database, no network.
 *
 *   npm run test:vdd-customs-pdf
 */
import "./stub-server-only";
import assert from "node:assert/strict";
import {
  normalizeExtract,
  parseCustomsDeclarationPdf,
  recordsFromCustomsItems,
  type CustomsPageExtract,
} from "../lib/vdd/customs-pdf";
import { buildVddDedupeKey } from "../lib/vdd/fingerprint";
import {
  detectVddSourceKind,
  recordsFromReviewedRows,
} from "../lib/vdd/parse-source";

let passed = 0;
let failed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (error) {
    failed++;
    console.log(`  FAIL ${name}\n       ${(error as Error).message}`);
  }
}

const SAMPLE_VISION: CustomsPageExtract = {
  declarationNumber: "2026AAK412933",
  items: [
    {
      declarationNumber: "2026AAK412933",
      itemNumber: "1",
      hsCode: "20089900",
      commercialDescription: "FOOD PREPARATIONS",
      origin: "CN",
      lines: [
        {
          description: "DRIED BEAN CURD CARTON 50CTN",
          unitPriceDeclared: "1.1",
          unitPriceAssessed: "12.09",
        },
        {
          description: "DRIED RADISH CARTON 20CTN",
          unitPriceDeclared: "1.5",
          unitPriceAssessed: "7.71",
        },
        {
          description: "DELICIOUS NUT COOKIES CARTON 20CTN MEILIN",
          unitPriceDeclared: "2.4",
          unitPriceAssessed: "2.4",
        },
      ],
    },
  ],
};

const mockVision: import("../lib/vdd/customs-pdf").VisionPageFn = async () => SAMPLE_VISION;

async function main() {
  await test("file kind: pdf, csv and excel are accepted", () => {
    assert.equal(detectVddSourceKind("decl.pdf"), "pdf");
    assert.equal(detectVddSourceKind("rows.CSV"), "csv");
    assert.equal(detectVddSourceKind("rows.xlsx"), "xlsx");
    assert.equal(detectVddSourceKind("notes.txt"), null);
  });

  await test("normalizeExtract keeps declared and assessed prices and inner rows", () => {
    const extracted = normalizeExtract(SAMPLE_VISION);
    assert.ok(extracted);
    assert.equal(extracted!.items.length, 1);
    assert.equal(extracted!.items[0]!.lines.length, 3);
    assert.equal(extracted!.items[0]!.lines[1]!.description, "DRIED RADISH CARTON 20CTN");
    assert.equal(String(extracted!.items[0]!.lines[1]!.unitPriceDeclared), "1.5");
    assert.equal(String(extracted!.items[0]!.lines[1]!.unitPriceAssessed), "7.71");
  });

  await test("recordsFromCustomsItems stores one VDD row per inner description", () => {
    const { validRows, invalidRows } = recordsFromCustomsItems(SAMPLE_VISION.items);
    assert.equal(invalidRows.length, 0);
    assert.equal(validRows.length, 3);
    const cookies = validRows.find((r) =>
      (r.commercialDescription ?? "").includes("NUT COOKIES"),
    );
    assert.ok(cookies);
    assert.equal(cookies!.hsCode.replace(/\D/g, "").slice(0, 8), "20089900");
    assert.equal(cookies!.declarationNumber, "2026AAK412933");
    assert.equal(cookies!.itemNumber, "1");
    assert.equal(Number(cookies!.declaredUnitPrice), 2.4);
    assert.equal(Number(cookies!.assessedUnitPrice), 2.4);
    const curd = validRows.find((r) =>
      (r.commercialDescription ?? "").includes("BEAN CURD"),
    );
    assert.ok(curd);
    assert.equal(Number(curd!.declaredUnitPrice), 1.1);
    assert.equal(Number(curd!.assessedUnitPrice), 12.09);
  });

  await test("dedupe key uses declaration + item + description so bundled lines stay separate", () => {
    const { validRows } = recordsFromCustomsItems(SAMPLE_VISION.items);
    const keys = validRows.map((r) =>
      buildVddDedupeKey({
        declarationNumber: r.declarationNumber,
        itemNumber: r.itemNumber,
        hsCode: r.hsCode,
        commercialDescription: r.commercialDescription,
        commonName: r.commonName,
      }),
    );
    assert.equal(new Set(keys).size, 3, "each inner row must have its own key");
    assert.ok(keys.every((k) => k.startsWith("d:2026aak412933|i:1|c:")));
    const same = buildVddDedupeKey({
      declarationNumber: "2026AAK412933",
      itemNumber: "1",
      hsCode: "20089900",
      commercialDescription: "DRIED BEAN CURD CARTON 50CTN",
    });
    assert.equal(keys[0], same);
  });

  await test("reviewed rows: admin edits are what get saved; bad rows are rejected", () => {
    const { validRows, invalidRows } = recordsFromReviewedRows([
      {
        sourceRowNumber: 1,
        data: {
          hs_code: "20089900",
          declaration_number: "2026AAK412933",
          item_number: "1",
          commercial_description: "DRIED BEAN CURD CARTON 50CTN",
          declared_unit_price: "1.10",
          assessed_unit_price: "12.09",
        },
      },
      {
        sourceRowNumber: 2,
        data: {
          hs_code: "not-a-code",
          commercial_description: "something",
        },
      },
    ]);
    assert.equal(validRows.length, 1);
    assert.equal(validRows[0]!.declarationNumber, "2026AAK412933");
    assert.equal(validRows[0]!.itemNumber, "1");
    assert.equal(Number(validRows[0]!.assessedUnitPrice), 12.09);
    assert.equal(invalidRows.length, 1);
  });

  await test("parseCustomsDeclarationPdf uses mocked vision when the PDF has no text layer", async () => {
    const fakePdf = Buffer.from("%PDF-1.4 empty scanned page");
    const parsed = await parseCustomsDeclarationPdf(fakePdf, {
      vision: mockVision,
      renderPages: async () => [{ page: 1, imageDataUrl: "data:image/png;base64,QQ==" }],
      sourceFileName: "2026AAK412933.pdf",
    });
    assert.equal(parsed.method, "vision");
    assert.equal(parsed.validRows.length, 3);
    assert.equal(parsed.validRows[0]!.declarationNumber, "2026AAK412933");
    assert.equal(parsed.validRows[0]!.hsCode.replace(/\D/g, "").slice(0, 8), "20089900");
    const descs = parsed.validRows.map((r) => r.commercialDescription ?? "");
    assert.ok(descs.some((d) => d.includes("DRIED BEAN CURD")));
    assert.ok(descs.some((d) => d.includes("DRIED RADISH")));
    assert.ok(descs.some((d) => d.includes("DELICIOUS NUT COOKIES")));
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

void main();