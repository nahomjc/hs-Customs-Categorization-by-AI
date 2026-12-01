/**
 * Turn a remembered approval (or a close fuzzy match) into a suggestion or a
 * ranked option. The code is never final: a person still has to approve it, and
 * catch-alls are ignored.
 */
import { isCatchAllHsCode } from "../hs-catch-all";
import { completeHsCode, formatHsCode } from "../hs-code-format";
import { findInCacheSync, getHsReferenceCacheRows } from "../hsReferenceCache";
import {
  decisionMemoryLabel,
  type DecisionMemoryHit,
  type DecisionMemoryLookup,
} from "../hs-decision-memory/lookup";
import type { ReviewAlternative, SuggestionReview } from "./hs-web-step";

export type DecisionMemoryEvidence = {
  match: "exact" | "fuzzy";
  approvalCount: number;
  productKey: string;
  sample: string;
};

function officialOf(hsCode: string): { hsCode: string; officialDescription: string } | null {
  if (!hsCode || isCatchAllHsCode(hsCode)) return null;
  const done = completeHsCode(hsCode, getHsReferenceCacheRows());
  const display = done.incomplete ? formatHsCode(hsCode).display : done.display;
  if (isCatchAllHsCode(display)) return null;
  const row = findInCacheSync(display);
  return {
    hsCode: display,
    officialDescription: row ? row.description.replace(/^[-\s]+/, "").trim() : display,
  };
}

export function decisionMemoryOption(hit: DecisionMemoryHit): ReviewAlternative | null {
  const done = officialOf(hit.hsCode);
  if (!done) return null;
  return {
    hsCode: done.hsCode,
    officialDescription: done.officialDescription,
    reason: `${decisionMemoryLabel(hit)}.${hit.match === "fuzzy" ? ` Close to "${hit.originalDescriptionSample}".` : ""}`,
    inTariffBook: Boolean(findInCacheSync(done.hsCode)),
    origin: "decision",
  };
}

export function buildDecisionMemoryReview(
  exact: DecisionMemoryHit,
  lookup: DecisionMemoryLookup,
): { hsCode: string; officialDescription: string; review: SuggestionReview } | null {
  const primary = officialOf(exact.hsCode);
  if (!primary) return null;
  const alternatives = lookup.fuzzy
    .map(decisionMemoryOption)
    .filter((a): a is ReviewAlternative => !!a && a.hsCode !== primary.hsCode)
    .slice(0, 3);
  const label = decisionMemoryLabel(exact);
  return {
    hsCode: primary.hsCode,
    officialDescription: primary.officialDescription,
    review: {
      required: true,
      reason: `${label}. Please confirm it still fits this product.`,
      confidenceNote: label,
      alternatives,
      web: { attempted: false, used: false, sources: [] },
      decisionMemory: {
        match: "exact",
        approvalCount: exact.approvalCount,
        productKey: exact.productKey,
        sample: exact.originalDescriptionSample,
      },
    },
  };
}

/** Add fuzzy remembered codes as ranked options on some other suggestion. */
export function withFuzzyDecisionOptions(
  review: SuggestionReview | undefined,
  lookup: DecisionMemoryLookup | null | undefined,
  currentHsCode: string,
): SuggestionReview | undefined {
  if (!lookup?.fuzzy.length) return review;
  const existing = review?.alternatives ?? [];
  const seen = new Set(existing.map((a) => a.hsCode.replace(/\D/g, "").slice(0, 8)));
  seen.add(currentHsCode.replace(/\D/g, "").slice(0, 8));
  const added: ReviewAlternative[] = [];
  for (const hit of lookup.fuzzy) {
    const opt = decisionMemoryOption(hit);
    if (!opt) continue;
    const key = opt.hsCode.replace(/\D/g, "").slice(0, 8);
    if (seen.has(key)) continue;
    seen.add(key);
    added.push(opt);
  }
  if (added.length === 0) return review;
  const base: SuggestionReview = review ?? {
    required: false,
    confidenceNote: "",
    alternatives: [],
    web: { attempted: false, used: false, sources: [] },
  };
  return { ...base, alternatives: [...added, ...existing].slice(0, 4) };
}