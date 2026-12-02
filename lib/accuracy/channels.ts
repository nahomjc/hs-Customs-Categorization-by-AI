import type { ProductClassifySource } from "@/lib/import-cases/classify-product-description";

/** Where the approved code came from, in plain categories. */
export const SUGGESTION_CHANNELS = [
  "decision_memory",
  "tariff",
  "ai",
  "web_search",
  "vdd",
  "rule",
] as const;

export type SuggestionChannel = (typeof SUGGESTION_CHANNELS)[number];

export const CHANNEL_LABELS: Record<SuggestionChannel, string> = {
  decision_memory: "Past decisions",
  tariff: "Tariff book",
  ai: "AI",
  web_search: "Web search",
  vdd: "Past customs records",
  rule: "Built-in rule",
};

const CHANNEL_SET = new Set<string>(SUGGESTION_CHANNELS);

export function isSuggestionChannel(value: string | null | undefined): value is SuggestionChannel {
  return typeof value === "string" && CHANNEL_SET.has(value);
}

/** Map a stored suggestion record to a channel. Null when the record has no source. */
export function channelFromEvidence(evidence: unknown): SuggestionChannel | null {
  if (!evidence || typeof evidence !== "object") return null;
  const record = evidence as { source?: unknown; review?: { web?: { used?: unknown } } };
  return channelFromSource(
    typeof record.source === "string" ? record.source : null,
    record.review?.web?.used === true,
  );
}

/**
 * Word-check result stored on the suggestion.
 * Null when that record does not say whether the check ran.
 */
export function keywordFromEvidence(evidence: unknown): boolean | null {
  if (!evidence || typeof evidence !== "object") return null;
  const review = (evidence as { review?: unknown }).review;
  if (!review || typeof review !== "object") return null;
  return Boolean((review as { keywordWarning?: unknown }).keywordWarning);
}

export function channelFromSource(
  source: string | null | undefined,
  webUsed: boolean,
): SuggestionChannel | null {
  if (source === "decision_memory") return "decision_memory";
  if (source === "reference_match") return "tariff";
  if (source === "vdd_consensus") return "vdd";
  if (source === "rule_fallback") return "rule";
  if (source === "ai_suggestion") return webUsed ? "web_search" : "ai";
  return null;
}

export function channelFromClassifySource(
  source: ProductClassifySource,
  webUsed: boolean,
): SuggestionChannel {
  return channelFromSource(source, webUsed) ?? "ai";
}
