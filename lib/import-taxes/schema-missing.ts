/** True when Postgres says a table or column from an unapplied migration is missing. */
export function isSchemaMissing(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const record = current as { code?: unknown; message?: unknown; cause?: unknown };
    if (record.code === "42P01" || record.code === "42703") return true;
    if (
      typeof record.message === "string" &&
      /does not exist|undefined_table|undefined_column/i.test(record.message)
    ) {
      return true;
    }
    current = record.cause;
  }
  return false;
}

/** Calendar date in Addis Ababa, YYYY-MM-DD. */
export function todayInAddis(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Addis_Ababa",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
