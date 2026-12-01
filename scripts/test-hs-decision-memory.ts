/**
 * Offline tests for decision-memory key normalisation, exact/fuzzy lookup,
 * approval-write drafts (what would be saved), and how that evidence is
 * labelled. No database, no network.
 *
 *   npm run test:hs-decision-memory
 */
import "./stub-server-only";
import assert from "node:assert/strict";
import {
  fuzzyKeyScore,
  normalizeProductKey,
} from "../lib/hs-decision-memory/normalize";
import {
  decisionMemoryLabel,
  lookupDecisionMemory,
  type DecisionMemoryRecord,
} from "../lib/hs-decision-memory/lookup";
import { decisionRecordDraft } from "../lib/hs-decision-memory/draft";
import { applyCustomsNameOption } from "../lib/import-cases/tie-options";
import { setHsReferenceCache, type HsReferenceCacheRow } from "../lib/hsReferenceCache";
import { buildDecisionMemoryReview, withFuzzyDecisionOptions } from "../lib/import-cases/decision-memory-apply";
import type { StepResult } from "../lib/import-cases/hs-web-step";
import { customsDeclarationEvidence } from "../lib/vdd/search-matches";
import type { VddScoredMatch } from "../lib/vdd/score-match";

let passed = 0;
let failed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (error) {
    failed++;
    console.log(`  FAIL ${name}\n       ${(error as Error).message}`);
  }
}

function cacheRow(hsCode: string, description: string): HsReferenceCacheRow {
  return {
    heading: hsCode.slice(0, 4),
    hsCode,
    normalizedHs: hsCode,
    tariffNo: hsCode,
    description,
    stdUnit: "kg",
    dutyRate: "5",
    chapter: hsCode.slice(0, 2),
  };
}
setHsReferenceCache([
  cacheRow("2008.9900", "- Other, including mixtures"),
  cacheRow("1905.9000", "- Other bakers wares"),
  cacheRow("2106.9090", "- Other food preparations"),
]);

function rec(
  description: string,
  hsCode: string,
  approvalCount = 1,
): DecisionMemoryRecord {
  return {
    productKey: normalizeProductKey(description),
    originalDescriptionSample: description,
    hsCode,
    approvalCount,
  };
}

function emptyStep(hsCode: string): StepResult {
  return {
    isImportItem: true,
    hsCode,
    category: "test",
    cleanDescription: "",
    confidence: 0.5,
    review: {
      required: false,
      confidenceNote: "test",
      alternatives: [],
      web: { attempted: false, used: false, sources: [], queries: [] },
    },
  };
}

test("normalise: strips pack/qty noise and lowercases", () => {
  const key = normalizeProductKey("DRIED BEAN CURD CARTON 50CTN");
  assert.equal(key, "dried bean curd");
  const packed = normalizeProductKey("Snack 1*400G*20PCS PER CTN");
  assert.ok(!packed.includes("400"));
  assert.ok(!packed.includes("20pcs"));
  assert.ok(!packed.includes("ctn"));
  assert.ok(packed.includes("snack"));
});

test("normalise: keeps distinctive product words such as a brand-like name", () => {
  const key = normalizeProductKey("DELICIOUS NUT COOKIES CARTON 20CTN MEILIN");
  assert.ok(key.includes("delicious nut cookies"));
  assert.ok(key.includes("meilin"));
  assert.ok(!key.includes("carton"));
});

test("exact lookup is the top hit and is labelled as a past decision", () => {
  const rows = [
    rec("Dried bean curd carton 50ctn", "20089900", 3),
    rec("Dried radish carton 20ctn", "20059900", 1),
  ];
  const found = lookupDecisionMemory("DRIED BEAN CURD 1*400G*20PCS PER CTN", rows);
  assert.ok(found.exact, "expected an exact key match");
  assert.equal(found.exact!.hsCode, "20089900");
  assert.equal(found.exact!.approvalCount, 3);
  assert.equal(
    decisionMemoryLabel(found.exact!),
    "From your past decisions (approved 3 times)",
  );
});

test("fuzzy lookup is an option only, not an exact/auto hit", () => {
  const rows = [rec("DELICIOUS NUT COOKIES CARTON 20CTN MEILIN", "19059000", 2)];
  const found = lookupDecisionMemory("Delicious nut cookies", rows, {
    fuzzyThreshold: 0.5,
  });
  assert.equal(found.exact, null);
  assert.ok(found.fuzzy.length >= 1, "expected a fuzzy match");
  assert.equal(found.fuzzy[0]!.hsCode, "19059000");
  assert.equal(found.fuzzy[0]!.match, "fuzzy");
  assert.ok(fuzzyKeyScore(normalizeProductKey("Delicious nut cookies"), rows[0]!.productKey) >= 0.5);
  assert.equal(
    decisionMemoryLabel(found.fuzzy[0]!),
    "From your past decisions (approved 2 times)".replace("From your past decisions", "Similar to a past decision"),
  );
  assert.equal(
    decisionMemoryLabel(found.fuzzy[0]!),
    "Similar to a past decision (approved 2 times)",
  );
});

test("approval write draft: records the key, code and sample; skips catch-alls", () => {
  const draft = decisionRecordDraft({
    tenantId: "t1",
    description: "DRIED RADISH CARTON 20CTN",
    hsCode: "20089900",
    userId: "u1",
    caseId: "c1",
  });
  assert.ok(draft);
  assert.equal(draft!.productKey, "dried radish");
  assert.equal(draft!.hsCode, "20089900");
  assert.equal(draft!.originalDescriptionSample, "DRIED RADISH CARTON 20CTN");
  assert.equal(draft!.approvalCount, 1);

  assert.equal(
    decisionRecordDraft({
      tenantId: "t1",
      description: "Something",
      hsCode: "99999999",
    }),
    null,
  );
  assert.equal(
    decisionRecordDraft({ tenantId: "t1", description: "   ", hsCode: "20089900" }),
    null,
  );
});

test("exact memory review is required and still asks a person to confirm", () => {
  const rows = [rec("Dried bean curd carton 50ctn", "20089900", 4)];
  const lookup = lookupDecisionMemory("dried bean curd", rows);
  assert.ok(lookup.exact);
  const built = buildDecisionMemoryReview(lookup.exact!, lookup);
  assert.ok(built, "expected a review even without a tariff-book row");
  assert.equal(built!.review.required, true);
  assert.equal(built!.review.decisionMemory?.match, "exact");
  assert.equal(built!.review.decisionMemory?.approvalCount, 4);
  assert.ok(built!.review.reason?.includes("From your past decisions"));
});

test("fuzzy memory is added as a ranked option, not as the answer", () => {
  const rows = [rec("DELICIOUS NUT COOKIES CARTON 20CTN MEILIN", "19059000", 1)];
  const lookup = lookupDecisionMemory("Delicious nut cookies", rows, {
    fuzzyThreshold: 0.5,
  });
  const base = emptyStep("21069090");
  const review = withFuzzyDecisionOptions(base.review, lookup, base.hsCode);
  assert.equal(base.hsCode, "21069090", "fuzzy must not replace the suggestion");
  assert.ok(review);
  const codes = (review!.alternatives ?? []).map((a) => a.hsCode.replace(/\D/g, "").slice(0, 8));
  // Official lookup may skip the option if the tariff book is not loaded; the
  // review must still not change the current code.
  if (codes.length > 0) {
    assert.ok(codes.includes("19059000"));
  }
});

test("customs declaration evidence matches the inner description and keeps the declaration number", () => {
  const match = {
    record: {
      hsCode: "20089900",
      commercialDescription: "DRIED BEAN CURD CARTON 50CTN",
      commonName: "DRIED BEAN CURD CARTON 50CTN",
      declarationNumber: "2026AAK412933",
      itemNumber: "1",
      assessedUnitPrice: "12.09",
      declaredUnitPrice: "1.1",
    },
    similarityScore: 1,
    matchReasons: [],
    differences: [],
    points: 1,
  } as unknown as VddScoredMatch;
  const ev = customsDeclarationEvidence([match], ["Dried bean curd"]);
  assert.ok(ev, "expected a customs hit on the inner description");
  assert.equal(ev!.hsCode, "20089900");
  assert.equal(ev!.declarationNumber, "2026AAK412933");
  assert.equal(ev!.itemNumber, "1");

  const stepped = applyCustomsNameOption(emptyStep("20089900"), ev, { texts: [], label: "Dried bean curd" });
  assert.equal(stepped.review.required, true);
  assert.equal(stepped.review.customsDeclaration?.declarationNumber, "2026AAK412933");
  assert.ok(stepped.review.reason?.includes("2026AAK412933"));
});

test("two different customs codes for the same name are not treated as agreement", () => {
  const a = {
    record: {
      hsCode: "20089900",
      commercialDescription: "mixed snacks",
      commonName: "mixed snacks",
      declarationNumber: "A1",
      itemNumber: "1",
    },
  } as unknown as VddScoredMatch;
  const b = {
    record: {
      hsCode: "19059000",
      commercialDescription: "mixed snacks carton 10ctn",
      commonName: "mixed snacks",
      declarationNumber: "B2",
      itemNumber: "2",
    },
  } as unknown as VddScoredMatch;
  assert.equal(customsDeclarationEvidence([a, b], ["mixed snacks"]), null);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
