/**
 * One display format for duty rates. The tariff book mixes "30%", "0.35"
 * (a fraction), "Free" and numbers like "20". Everything becomes "30%" or
 * "Free". Client-safe, pure.
 */

export type DutyRateParts = {
  /** "35%", "Free", or "" when there is no rate or the rate is unclear. */
  display: string;
  /** Rate in percent (35 for 35%), or null when there is no rate or it is unclear. */
  percent: number | null;
  /**
   * True when a bare number can be read two ways and we refuse to pick one.
   * 0.5 is the usual case: 50% if it is a fraction of 1, or 0.5% if the
   * percent sign was left off.
   */
  ambiguous: boolean;
};

function settled(display: string, percent: number | null): DutyRateParts {
  return { display, percent, ambiguous: false };
}

/** Digits after the decimal once trailing zeros are ignored. "0.50" counts as 1. */
function significantFractionDigits(numericText: string): number {
  const dot = numericText.indexOf(".");
  if (dot < 0) return 0;
  return numericText.slice(dot + 1).replace(/0+$/, "").length;
}

const FREE_RE = /^(?:free|nil|exempt|duty[\s-]*free|zero)$/i;

function formatPercent(n: number): string {
  return `${Number.parseFloat(n.toFixed(4))}%`;
}

/**
 * Rules: text with "%" is a percent; "free"/"nil"/"exempt" is Free (0%); a plain
 * number below 1 is a fraction of 1 (0.35 is 35%); a plain number of 1 or more is
 * already a percent (20 is 20%).
 *
 * A bare number below 1 with only one significant decimal (0.5, 0.50, 0.2) is
 * not converted. It could be a fraction (50%) or a percent written without a
 * sign (0.5%). Callers must flag it instead of guessing.
 */
export function normalizeDutyRate(raw: string | number | null | undefined): DutyRateParts {
  if (raw === null || raw === undefined) return settled("", null);
  const text = String(raw).trim();
  if (!text) return settled("", null);
  if (FREE_RE.test(text)) return settled("Free", 0);

  // anything else ("5% + 10 USD/kg") is not a plain rate: leave it to the caller
  if (!/^[\d.,]+\s*%?$/.test(text)) return settled("", null);

  const hasPercent = text.includes("%");
  const numericText = text.replace(/%/g, "").replace(/,/g, ".").trim();
  const n = Number.parseFloat(numericText);
  if (!Number.isFinite(n) || n < 0) return settled("", null);

  if (hasPercent) return settled(n === 0 ? "0%" : formatPercent(n), n);
  if (n === 0) return settled("0%", 0);
  if (n < 1 && significantFractionDigits(numericText) === 1) {
    return { display: "", percent: null, ambiguous: true };
  }
  const percent = n < 1 ? Number.parseFloat((n * 100).toFixed(4)) : n;
  return settled(formatPercent(percent), percent);
}