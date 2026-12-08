/**
 * Accuracy figures from stored suggestion rows. No database.
 *
 *   npm run test:accuracy
 */
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccuracyDashboard } from "../components/dashboard/AccuracyDashboard";
import { channelFromEvidence, keywordFromEvidence } from "../lib/accuracy/channels";
import {
  sameHsCode,
  summarizeAccuracy,
  warningWasOverridden,
  type AccuracyFact,
} from "../lib/accuracy/metrics";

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

function fact(partial: Partial<AccuracyFact> & Pick<AccuracyFact, "productId">): AccuracyFact {
  return {
    classifiedAt: "2026-01-10",
    approved: false,
    firstHs: null,
    approvedHs: null,
    channel: null,
    keywordWarning: null,
    keywordOverridden: null,
    ...partial,
  };
}

test("source is read from the stored suggestion, including web search", () => {
  assert.equal(channelFromEvidence({ source: "decision_memory" }), "decision_memory");
  assert.equal(channelFromEvidence({ source: "reference_match" }), "tariff");
  assert.equal(channelFromEvidence({ source: "vdd_consensus" }), "vdd");
  assert.equal(channelFromEvidence({ source: "rule_fallback" }), "rule");
  assert.equal(
    channelFromEvidence({ source: "ai_suggestion", review: { web: { used: false } } }),
    "ai",
  );
  assert.equal(
    channelFromEvidence({ source: "ai_suggestion", review: { web: { used: true } } }),
    "web_search",
  );
  assert.equal(channelFromEvidence({}), null);
  assert.equal(channelFromEvidence(null), null);
  assert.equal(keywordFromEvidence({ review: { keywordWarning: { word: "pot" } } }), true);
  assert.equal(keywordFromEvidence({ review: { confidenceNote: "ok" } }), false);
  assert.equal(keywordFromEvidence({ source: "ai_suggestion" }), null);
});

test("same code ignores punctuation", () => {
  assert.equal(sameHsCode("3004.90.11", "30049011"), true);
  assert.equal(sameHsCode("3004.90.11", "3004.90.19"), false);
  assert.equal(sameHsCode(null, "3004"), false);
});

test("dashboard math: kept suggestion, reviewer changes, sources, warnings, corrections", () => {
  const facts: AccuracyFact[] = [
    fact({
      productId: "1",
      approved: true,
      firstHs: "1001",
      approvedHs: "1001",
      channel: "ai",
      keywordWarning: false,
    }),
    fact({
      productId: "2",
      approved: true,
      firstHs: "2001",
      approvedHs: "2001",
      channel: "decision_memory",
      keywordWarning: true,
    }),
    fact({
      productId: "3",
      approved: true,
      firstHs: "3001",
      approvedHs: "3001",
      channel: "tariff",
      keywordWarning: false,
    }),
    fact({
      productId: "4",
      approved: true,
      firstHs: "4001",
      approvedHs: "4001",
      channel: "web_search",
      keywordWarning: true,
      keywordOverridden: false,
    }),
    fact({
      productId: "5",
      approved: true,
      firstHs: "5001",
      approvedHs: "5101",
      channel: "ai",
      keywordWarning: true,
    }),
    fact({
      productId: "6",
      approved: true,
      firstHs: "6101",
      approvedHs: "6201",
      channel: "ai",
      keywordWarning: false,
    }),
    fact({
      productId: "7",
      approved: false,
      firstHs: "7001",
      channel: "ai",
      keywordWarning: false,
    }),
    fact({
      productId: "8",
      approved: true,
      keywordWarning: null,
    }),
    fact({
      productId: "10",
      approved: true,
      firstHs: "300490",
      approvedHs: "300490",
      channel: "vdd",
      keywordWarning: false,
    }),
  ];

  const summary = summarizeAccuracy(facts);
  assert.equal(summary.classified, 9);
  assert.equal(summary.approved, 8);
  assert.equal(summary.keptFirst, 5);
  assert.equal(summary.changed, 2);
  assert.equal(summary.approvedMissingFirst, 1);
  assert.equal(summary.keptPercent, 63);
  assert.equal(summary.changedPercent, 25);

  const count = (id: string) => summary.channels.find((row) => row.id === id)?.count;
  assert.equal(count("ai"), 1);
  assert.equal(count("decision_memory"), 1);
  assert.equal(count("tariff"), 1);
  assert.equal(count("web_search"), 1);
  assert.equal(count("vdd"), 1);
  assert.equal(count("reviewer"), 2);
  assert.equal(count("not_recorded"), 1);
  assert.equal(summary.sourceNotRecorded, 1);

  assert.equal(summary.keywordWarnings, 3);
  assert.equal(summary.keywordOverridden, 1);
  assert.equal(summary.keywordNotRecorded, 1);
  assert.equal(warningWasOverridden(facts[1]!), true);
  assert.equal(warningWasOverridden(facts[3]!), false);

  assert.deepEqual(
    summary.corrections.map((row) => `${row.fromCode} → ${row.toCode} × ${row.count}`),
    ["5001 → 5101 × 1", "6101 → 6201 × 1"],
  );
  assert.deepEqual(
    summary.chapterCorrections.map((row) => `${row.fromChapter} → ${row.toChapter}`),
    ["50 → 51", "61 → 62"],
  );
});

test("accuracy page markup uses stored wording and no shadows", () => {
  const empty = renderToStaticMarkup(
    createElement(AccuracyDashboard, {
      rangeLabel: "Jan 1 – Jan 7, 2026",
      data: {
        summary: summarizeAccuracy([]),
        reviewBacklog: 0,
        needsCloserLook: 0,
        priceRiskWarnings: null,
        priceRiskCompared: null,
        priceRiskThresholdPercent: 70,
        sourceTrackedFrom: null,
        keywordTrackedFrom: null,
      },
    }),
  );
  assert.match(empty, /No products were classified in this period/);
  assert.match(empty, /Nothing is waiting for review/);
  assert.match(empty, /Customs price records are not available/);
  assert.equal(/shadow-(sm|md|lg|xl|2xl)\b/.test(empty), false);

  const filled = summarizeAccuracy([
    fact({
      productId: "1",
      approved: true,
      firstHs: "1001",
      approvedHs: "1001",
      channel: "ai",
      keywordWarning: false,
    }),
  ]);
  const html = renderToStaticMarkup(
    createElement(AccuracyDashboard, {
      rangeLabel: "Jan 1 – Jan 7, 2026",
      data: {
        summary: filled,
        reviewBacklog: 2,
        needsCloserLook: 1,
        priceRiskWarnings: 0,
        priceRiskCompared: 0,
        priceRiskThresholdPercent: 70,
        sourceTrackedFrom: "2026-01-02",
        keywordTrackedFrom: "2026-01-02",
      },
    }),
  );
  assert.match(html, /Approved as first suggestion/);
  assert.match(html, /\bAI\b/);
  assert.match(html, /still waiting for a decision/);
  assert.match(html, /No product in this period has an invoice price/);
  assert.equal(/shadow-(sm|md|lg|xl|2xl)\b/.test(html), false);
});

test("empty period does not invent percentages", () => {
  const summary = summarizeAccuracy([]);
  assert.equal(summary.classified, 0);
  assert.equal(summary.keptPercent, null);
  assert.equal(summary.changedPercent, null);
  assert.equal(summary.keywordWarnings, 0);
  assert.deepEqual(summary.corrections, []);
});

console.log(`${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
