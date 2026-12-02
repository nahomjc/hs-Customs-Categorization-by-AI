import type { TaxExceptionInput } from "./types";

/** Most specific code wins: a full HS code beats a chapter. */
export function matchTaxException(
  hsCode: string | null | undefined,
  exceptions: readonly TaxExceptionInput[],
): TaxExceptionInput | null {
  const digits = (hsCode ?? "").replace(/\D/g, "");
  if (digits.length < 2 || exceptions.length === 0) return null;
  const chapter = digits.slice(0, 2);

  let best: { row: TaxExceptionInput; rank: number } | null = null;
  for (const row of exceptions) {
    const code = row.scopeCode.replace(/\D/g, "");
    if (!code) continue;
    let rank = 0;
    if (row.scopeType === "chapter") {
      if (code.slice(0, 2) === chapter) rank = 2;
    } else if (digits === code || (code.length >= 4 && digits.startsWith(code))) {
      rank = 100 + code.length;
    }
    if (rank > 0 && (!best || rank > best.rank)) best = { row, rank };
  }
  return best?.row ?? null;
}
