import { CHANNEL_LABELS, SUGGESTION_CHANNELS, type SuggestionChannel } from "./channels";
import { formatHsCode, hsDigits } from "@/lib/hs-code-format";

export type AccuracyFact = {
  productId: string;
  /** Calendar day the product was classified, YYYY-MM-DD. */
  classifiedAt: string;
  approved: boolean;
  /** First suggested code. Null when it was not stored. */
  firstHs: string | null;
  /** Approved code. Null when the product is not approved. */
  approvedHs: string | null;
  /** Null when the source of the suggestion was not stored. */
  channel: SuggestionChannel | null;
  /** Null when the word check was not stored. */
  keywordWarning: boolean | null;
  /**
   * Null when an approval has not recorded this yet.
   * True when a reviewer approved the warned code.
   */
  keywordOverridden: boolean | null;
};

export type AccuracySummary = {
  classified: number;
  approved: number;
  keptFirst: number;
  changed: number;
  /** Nearest percent. Null when nothing was approved. */
  keptPercent: number | null;
  changedPercent: number | null;
  approvedMissingFirst: number;
  channels: Array<{ id: SuggestionChannel | "reviewer" | "not_recorded"; label: string; count: number }>;
  sourceNotRecorded: number;
  keywordWarnings: number;
  keywordOverridden: number;
  keywordNotRecorded: number;
  corrections: Array<{
    fromCode: string;
    toCode: string;
    count: number;
  }>;
  chapterCorrections: Array<{
    fromChapter: string;
    toChapter: string;
    count: number;
  }>;
};

const TOP_CORRECTIONS = 8;

export function sameHsCode(left: string | null | undefined, right: string | null | undefined): boolean {
  const a = hsDigits(left);
  const b = hsDigits(right);
  return a.length > 0 && a === b;
}

function percent(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part / whole) * 100);
}

function displayCode(code: string): string {
  const formatted = formatHsCode(code);
  return formatted.digits.length >= 4 ? formatted.display : formatted.digits || code;
}

function chapterOf(code: string): string {
  return hsDigits(code).slice(0, 2);
}

/** Was the warned code the one that was approved? Explicit flags win over inference. */
export function warningWasOverridden(fact: AccuracyFact): boolean {
  if (fact.keywordWarning !== true) return false;
  if (fact.keywordOverridden != null) return fact.keywordOverridden;
  return fact.approved && sameHsCode(fact.firstHs, fact.approvedHs);
}

/**
 * Accuracy figures for one date range. Counts only the facts passed in
 * (the caller already drops rows outside the range). Does not invent a
 * source, a word-check result, or a first code when those are missing.
 */
export function summarizeAccuracy(facts: readonly AccuracyFact[]): AccuracySummary {
  const approved = facts.filter((fact) => fact.approved);
  const kept = approved.filter(
    (fact) => fact.firstHs != null && sameHsCode(fact.firstHs, fact.approvedHs),
  );
  const changed = approved.filter(
    (fact) => fact.firstHs != null && !sameHsCode(fact.firstHs, fact.approvedHs),
  );
  const approvedMissingFirst = approved.filter((fact) => fact.firstHs == null).length;

  const channelCounts = new Map<SuggestionChannel | "reviewer" | "not_recorded", number>();
  for (const id of SUGGESTION_CHANNELS) channelCounts.set(id, 0);
  channelCounts.set("reviewer", 0);
  channelCounts.set("not_recorded", 0);

  for (const fact of approved) {
    const keptFirst = fact.firstHs != null && sameHsCode(fact.firstHs, fact.approvedHs);
    if (!fact.firstHs) {
      channelCounts.set("not_recorded", (channelCounts.get("not_recorded") ?? 0) + 1);
      continue;
    }
    if (!keptFirst) {
      channelCounts.set("reviewer", (channelCounts.get("reviewer") ?? 0) + 1);
      continue;
    }
    if (!fact.channel) {
      channelCounts.set("not_recorded", (channelCounts.get("not_recorded") ?? 0) + 1);
      continue;
    }
    channelCounts.set(fact.channel, (channelCounts.get(fact.channel) ?? 0) + 1);
  }

  const keywordKnown = facts.filter((fact) => fact.keywordWarning != null);
  const warnings = keywordKnown.filter((fact) => fact.keywordWarning === true);

  const codePairs = new Map<string, { fromCode: string; toCode: string; count: number }>();
  const chapterPairs = new Map<string, { fromChapter: string; toChapter: string; count: number }>();
  for (const fact of changed) {
    if (!fact.firstHs || !fact.approvedHs) continue;
    const fromCode = displayCode(fact.firstHs);
    const toCode = displayCode(fact.approvedHs);
    const codeKey = `${hsDigits(fact.firstHs)}→${hsDigits(fact.approvedHs)}`;
    const codeRow = codePairs.get(codeKey) ?? { fromCode, toCode, count: 0 };
    codeRow.count += 1;
    codePairs.set(codeKey, codeRow);

    const fromChapter = chapterOf(fact.firstHs);
    const toChapter = chapterOf(fact.approvedHs);
    if (fromChapter.length === 2 && toChapter.length === 2 && fromChapter !== toChapter) {
      const chapterKey = `${fromChapter}→${toChapter}`;
      const chapterRow = chapterPairs.get(chapterKey) ?? { fromChapter, toChapter, count: 0 };
      chapterRow.count += 1;
      chapterPairs.set(chapterKey, chapterRow);
    }
  }

  const channels: AccuracySummary["channels"] = [
    ...SUGGESTION_CHANNELS.map((id) => ({
      id,
      label: CHANNEL_LABELS[id],
      count: channelCounts.get(id) ?? 0,
    })),
    { id: "reviewer", label: "Reviewer chose a different code", count: channelCounts.get("reviewer") ?? 0 },
    { id: "not_recorded", label: "Source not stored", count: channelCounts.get("not_recorded") ?? 0 },
  ];

  return {
    classified: facts.length,
    approved: approved.length,
    keptFirst: kept.length,
    changed: changed.length,
    keptPercent: percent(kept.length, approved.length),
    changedPercent: percent(changed.length, approved.length),
    approvedMissingFirst,
    channels,
    sourceNotRecorded: channelCounts.get("not_recorded") ?? 0,
    keywordWarnings: warnings.length,
    keywordOverridden: warnings.filter((fact) => warningWasOverridden(fact)).length,
    keywordNotRecorded: facts.length - keywordKnown.length,
    corrections: [...codePairs.values()].sort(byCount).slice(0, TOP_CORRECTIONS),
    chapterCorrections: [...chapterPairs.values()].sort(byCount).slice(0, TOP_CORRECTIONS),
  };
}

function byCount<T extends { count: number }>(left: T, right: T): number {
  return right.count - left.count;
}

export function inDateRange(day: string, from: string, to: string): boolean {
  return day >= from && day <= to;
}
