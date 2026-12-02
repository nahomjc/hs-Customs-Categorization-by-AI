/**
 * Required-document matching and checklist status. No database.
 *
 *   npm run test:required-documents
 */
import assert from "node:assert/strict";
import {
  buildShipmentChecklist,
  missingDocumentNames,
  type ChecklistProduct,
  type ChecklistRule,
} from "../lib/required-documents/match";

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

const base: ChecklistRule[] = [
  { scope: "base", hsKey: null, documentName: "Commercial invoice", issuingAuthority: null, note: null, sortOrder: 0 },
  { scope: "base", hsKey: null, documentName: "Packing list", issuingAuthority: null, note: null, sortOrder: 1 },
];

function product(id: string, hsCode: string | null, label = id): ChecklistProduct {
  return { id, label, hsCode };
}

test("chapter, heading and exact code: the more specific rule wins, and products share one row", () => {
  const rules: ChecklistRule[] = [
    ...base,
    {
      scope: "chapter",
      hsKey: "30",
      documentName: "Import permit",
      issuingAuthority: "EFDA",
      note: "Medicines",
    },
    {
      scope: "heading",
      hsKey: "3004",
      documentName: "Import permit",
      issuingAuthority: "EFDA",
      note: null,
    },
    {
      scope: "code",
      hsKey: "30049011",
      documentName: "Batch certificate",
      issuingAuthority: "Lab",
      note: null,
    },
    {
      scope: "chapter",
      hsKey: "84",
      documentName: "Import permit",
      issuingAuthority: null,
      note: null,
    },
  ];
  const items = buildShipmentChecklist({
    rules,
    products: [
      product("a", "3004.90.11", "Tablets"),
      product("b", "30049090", "Capsules"),
      product("c", "3005.10.00", "Wadding"),
      product("d", "8401.10.00", "Reactor"),
      product("e", null, "No code yet"),
    ],
  });

  const names = items.map((item) => item.documentName);
  assert.deepEqual(names, ["Commercial invoice", "Packing list", "Batch certificate", "Import permit"]);

  const invoice = items[0]!;
  assert.deepEqual(invoice.reasons, ["Needed for every shipment"]);
  assert.equal(invoice.status, "missing");
  assert.deepEqual(invoice.triggers, []);

  const certificate = items.find((item) => item.documentName === "Batch certificate")!;
  assert.deepEqual(certificate.reasons, ["Needed because 1 item uses code 3004.9011"]);
  assert.deepEqual(certificate.triggers.map((trigger) => trigger.productId), ["a"]);
  assert.equal(certificate.issuingAuthority, "Lab");

  const permit = items.find((item) => item.documentName === "Import permit")!;
  assert.deepEqual(permit.reasons, [
    "Needed because 2 items use heading 3004",
    "Needed because 1 item is in chapter 30",
    "Needed because 1 item is in chapter 84",
  ]);
  assert.deepEqual(
    permit.triggers.map((trigger) => trigger.productId),
    ["a", "b", "c", "d"],
  );
  assert.equal(permit.triggers.find((trigger) => trigger.productId === "a")?.scope, "heading");
  assert.equal(permit.triggers.find((trigger) => trigger.productId === "c")?.scope, "chapter");
});

test("three products in one chapter become one reason", () => {
  const items = buildShipmentChecklist({
    rules: [
      {
        scope: "chapter",
        hsKey: "30",
        documentName: "Import permit",
        issuingAuthority: null,
        note: null,
      },
    ],
    products: [product("a", "3001"), product("b", "3002"), product("c", "3003")],
  });
  assert.equal(items.length, 1);
  assert.deepEqual(items[0]!.reasons, ["Needed because 3 items are in chapter 30"]);
  assert.equal(items[0]!.triggers.length, 3);
});

test("an exact code beats a chapter rule for the same document name", () => {
  const items = buildShipmentChecklist({
    rules: [
      { scope: "chapter", hsKey: "30", documentName: "Permit", issuingAuthority: null, note: null },
      { scope: "code", hsKey: "30049011", documentName: "Permit", issuingAuthority: "Lab", note: "Keep cold" },
    ],
    products: [product("a", "30049011"), product("b", "30059000")],
  });
  assert.equal(items.length, 1);
  assert.deepEqual(items[0]!.reasons, [
    "Needed because 1 item uses code 3004.9011",
    "Needed because 1 item is in chapter 30",
  ]);
  assert.equal(items[0]!.triggers.find((trigger) => trigger.productId === "a")?.scope, "code");
  assert.equal(items[0]!.issuingAuthority, "Lab");
  assert.equal(items[0]!.note, "Keep cold");
});

test("checklist status: received and not needed are not missing", () => {
  const items = buildShipmentChecklist({
    rules: base,
    products: [],
    statuses: [
      { documentKey: "commercial invoice", status: "received", fileName: "invoice.pdf" },
      { documentKey: "packing list", status: "not_needed", fileName: null },
    ],
  });
  assert.equal(items[0]!.status, "received");
  assert.equal(items[0]!.fileName, "invoice.pdf");
  assert.equal(items[1]!.status, "not_needed");
  assert.deepEqual(missingDocumentNames(items), []);

  const stillMissing = buildShipmentChecklist({
    rules: base,
    products: [],
    statuses: [{ documentKey: "commercial invoice", status: "received", fileName: null }],
  });
  assert.deepEqual(missingDocumentNames(stillMissing), ["Packing list"]);
});

console.log(`${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
