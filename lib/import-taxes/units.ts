/**
 * Same unit check used before a past assessed price is compared with an
 * invoice price. Kilogram / piece aliases count as the same unit. An empty
 * unit never matches.
 */
export function unitsMatch(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const na = canonicalUnit(a);
  const nb = canonicalUnit(b);
  if (!na || !nb) return false;
  return na === nb;
}

function canonicalUnit(value: string | null | undefined): string {
  const raw = (value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\s+/g, "");
  if (!raw) return "";
  const aliases: Record<string, string> = {
    pc: "pc",
    pcs: "pc",
    piece: "pc",
    pieces: "pc",
    kg: "kg",
    kgs: "kg",
    kilo: "kg",
    kilogram: "kg",
    kilograms: "kg",
    l: "l",
    lt: "l",
    ltr: "l",
    liter: "l",
    liters: "l",
    litre: "l",
    litres: "l",
    t: "t",
    mt: "t",
    ton: "t",
    tons: "t",
    tonne: "t",
    tonnes: "t",
  };
  if (aliases[raw]) return aliases[raw];
  if (raw.endsWith("s") && raw.length > 3) {
    const stripped = raw.slice(0, -1);
    if (aliases[stripped]) return aliases[stripped];
    return stripped;
  }
  return raw;
}
