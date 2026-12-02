/**
 * Turn a product name into a stable key for "we approved this before".
 * Lowercases the text and drops pack/qty noise such as "1*400G*20PCS PER CTN",
 * "CARTON" and "CTN", so "Delicious nut cookies CARTON 20CTN MEILIN" and
 * "Delicious nut cookies" can meet.
 */
const PACK_WORDS = new Set([
  "carton",
  "cartons",
  "ctn",
  "ctns",
  "bag",
  "bags",
  "bales",
  "bale",
  "box",
  "boxes",
  "pcs",
  "pc",
  "piece",
  "pieces",
  "pack",
  "packs",
  "pkt",
  "pkts",
  "packet",
  "packets",
  "pallet",
  "pallets",
  "drum",
  "drums",
  "tin",
  "tins",
  "can",
  "cans",
  "bottle",
  "bottles",
  "jar",
  "jars",
  "sack",
  "sacks",
  "case",
  "cases",
  "crate",
  "crates",
  "roll",
  "rolls",
  "bundle",
  "bundles",
  "set",
  "sets",
  "pair",
  "pairs",
  "dozen",
  "doz",
  "gross",
  "unit",
  "units",
  "qty",
  "quantity",
  "net",
  "grosswt",
  "nw",
  "gw",
  "weight",
  "per",
]);

const UNIT_RE = /(?:mg|g|kg|lb|oz|ml|l|ltr|litre|liter|cm|mm|m|in|inch|inches)$/i;

/** Qty / pack clumps: 1*400G*20PCS, 20x400g, 50CTN, 400G, 20 PCS. */
const PACK_CLUMP_RE =
  /\b\d+(?:[.,]\d+)?\s*(?:\*\s*\d+(?:[.,]\d+)?\s*(?:mg|g|kg|lb|oz|ml|l|ltr|cm|mm|m)?\s*)*(?:x|×|\*)?\s*\d*(?:[.,]\d+)?\s*(?:mg|g|kg|lb|oz|ml|l|ltr|litre|liter|cm|mm|m|in|pcs?|pieces?|ctns?|cartons?|bags?|boxes?|pkts?|packs?|tins?|cans?|bottles?|jars?|sets?)?\b/gi;

const PER_PACK_RE = /\bper\s+(?:ctn|carton|bag|box|case|pallet|drum|tin|can|bottle|jar|pack|pcs?|piece)\b/gi;

export function normalizeProductKey(text: string | null | undefined): string {
  let s = (text ?? "").toLowerCase();
  s = s.replace(/[_/|,;:()[\]{}]+/g, " ");
  s = s.replace(PER_PACK_RE, " ");
  s = s.replace(PACK_CLUMP_RE, " ");
  const words = s
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ""))
    .filter((w) => {
      if (!w) return false;
      if (PACK_WORDS.has(w)) return false;
      if (/^\d+$/.test(w)) return false;
      if (UNIT_RE.test(w) && /^\d/.test(w)) return false;
      return w.length >= 2;
    });
  return words.join(" ").trim();
}

/** Words used for fuzzy overlap (the key, split). */
export function keyTokens(key: string): string[] {
  return key.split(/\s+/).filter((w) => w.length >= 2);
}

function trigrams(value: string): Set<string> {
  const s = `  ${value} `;
  const out = new Set<string>();
  for (let i = 0; i <= s.length - 3; i++) out.add(s.slice(i, i + 3));
  return out;
}

/** Dice coefficient on character trigrams, 0–1. */
export function trigramSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const ta = trigrams(a);
  const tb = trigrams(b);
  let hit = 0;
  for (const t of ta) if (tb.has(t)) hit++;
  const denom = ta.size + tb.size;
  return denom === 0 ? 0 : (2 * hit) / denom;
}

/** Token overlap (Jaccard), 0–1. */
export function tokenOverlapScore(a: string, b: string): number {
  const ta = new Set(keyTokens(a));
  const tb = new Set(keyTokens(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let hit = 0;
  for (const t of ta) if (tb.has(t)) hit++;
  return hit / new Set([...ta, ...tb]).size;
}

/** The better of trigram and token overlap. */
export function fuzzyKeyScore(a: string, b: string): number {
  return Math.max(trigramSimilarity(a, b), tokenOverlapScore(a, b));
}

export function decisionFuzzyThreshold(): number {
  const n = Number.parseFloat(process.env.HS_DECISION_FUZZY_THRESHOLD ?? "0.72");
  if (!Number.isFinite(n)) return 0.72;
  return Math.min(0.95, Math.max(0.5, n));
}

export function isDecisionMemoryEnabled(): boolean {
  const v = (process.env.HS_DECISION_MEMORY ?? "on").trim().toLowerCase();
  return v !== "off" && v !== "0" && v !== "false";
}