/** Round money to the nearest tetri (2 decimal places). */
export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function asNumber(value: string | number | null | undefined): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Split a case-level amount across products in proportion to weight.
 * The rounded shares add back to the original amount.
 */
export function allocateAmount(total: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  const sum = weights.reduce((acc, w) => acc + (w > 0 ? w : 0), 0);
  if (!(sum > 0)) return weights.map(() => 0);
  const rounded = weights.map((w) =>
    roundMoney(w > 0 ? (total * w) / sum : 0),
  );
  const drift = roundMoney(rounded.reduce((acc, n) => acc + n, 0) - total);
  if (drift !== 0) {
    let idx = 0;
    for (let i = 1; i < weights.length; i++) {
      if (weights[i]! > weights[idx]!) idx = i;
    }
    rounded[idx] = roundMoney(rounded[idx]! - drift);
  }
  return rounded;
}

export function toEtb(amount: number | null, rate: number | null): number | null {
  if (amount == null || rate == null || !(rate > 0)) return null;
  return roundMoney(amount * rate);
}
