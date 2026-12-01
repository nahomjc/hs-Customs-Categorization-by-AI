/**
 * Look up a remembered approval for a product name.
 * Exact key first; then a fuzzy (token / trigram) match above a threshold.
 * Pure: the caller supplies the rows (from the database or a test list).
 */
import {
  decisionFuzzyThreshold,
  fuzzyKeyScore,
  normalizeProductKey,
} from "./normalize";

export type DecisionMemoryRecord = {
  id?: string;
  productKey: string;
  originalDescriptionSample: string;
  hsCode: string;
  approvalCount: number;
  lastApprovedAt?: Date | string | null;
  lastApprovedByUserId?: string | null;
  sourceCaseId?: string | null;
};

export type DecisionMemoryHit = DecisionMemoryRecord & {
  match: "exact" | "fuzzy";
  score: number;
};

export type DecisionMemoryLookup = {
  exact: DecisionMemoryHit | null;
  fuzzy: DecisionMemoryHit[];
};

export function lookupDecisionMemory(
  description: string,
  records: ReadonlyArray<DecisionMemoryRecord>,
  options?: { fuzzyThreshold?: number; limit?: number },
): DecisionMemoryLookup {
  const key = normalizeProductKey(description);
  const threshold = options?.fuzzyThreshold ?? decisionFuzzyThreshold();
  const limit = options?.limit ?? 5;

  if (!key || records.length === 0) return { exact: null, fuzzy: [] };

  const exactMatches = records
    .filter((r) => r.productKey === key && r.approvalCount >= 1)
    .sort((a, b) => b.approvalCount - a.approvalCount);
  const exact: DecisionMemoryHit | null = exactMatches[0]
    ? { ...exactMatches[0], match: "exact", score: 1 }
    : null;

  const fuzzy = records
    .filter((r) => r.productKey && r.productKey !== key)
    .map((r) => ({
      ...r,
      match: "fuzzy" as const,
      score: fuzzyKeyScore(key, r.productKey),
    }))
    .filter((r) => r.score >= threshold)
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.approvalCount - a.approvalCount,
    )
    .slice(0, limit);

  return { exact, fuzzy };
}

/** Plain label for the review card / suggestion. */
export function decisionMemoryLabel(hit: DecisionMemoryHit): string {
  const n = hit.approvalCount;
  const times = n === 1 ? "1 time" : `${n} times`;
  if (hit.match === "exact") {
    return `From your past decisions (approved ${times})`;
  }
  return `Similar to a past decision (approved ${times})`;
}