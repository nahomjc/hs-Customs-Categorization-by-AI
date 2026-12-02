import { formatHsCode, hsDigits } from "@/lib/hs-code-format";
import type { DocumentScope } from "./defaults";

export type ChecklistRule = {
  scope: DocumentScope;
  /** Digits for chapter (2), heading (4), or code (6–10). Null for base. */
  hsKey: string | null;
  documentName: string;
  issuingAuthority: string | null;
  note: string | null;
  sortOrder?: number;
};

export type ChecklistProduct = {
  id: string;
  label: string;
  hsCode: string | null;
};

export type ChecklistStatus = "missing" | "received" | "not_needed";

export type SavedChecklistStatus = {
  documentKey: string;
  status: ChecklistStatus;
  fileName: string | null;
};

export type ChecklistTrigger = {
  productId: string;
  label: string;
  scope: DocumentScope;
  hsKey: string | null;
};

export type ChecklistItem = {
  documentKey: string;
  documentName: string;
  issuingAuthority: string | null;
  note: string | null;
  reasons: string[];
  triggers: ChecklistTrigger[];
  status: ChecklistStatus;
  fileName: string | null;
};

const SPECIFICITY: Record<DocumentScope, number> = {
  base: 0,
  chapter: 1,
  heading: 2,
  code: 3,
};

export function normalizeDocumentName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function documentKey(name: string): string {
  return normalizeDocumentName(name);
}

function ruleMatches(rule: ChecklistRule, digits: string): boolean {
  const key = hsDigits(rule.hsKey);
  if (!digits || !key) return false;
  if (rule.scope === "chapter") return key.length === 2 && digits.startsWith(key);
  if (rule.scope === "heading") return key.length === 4 && digits.startsWith(key);
  if (rule.scope === "code") return digits === key;
  return false;
}

function reasonSentence(scope: DocumentScope, hsKey: string | null, count: number): string {
  const noun = count === 1 ? "item" : "items";
  const verb = count === 1 ? "is" : "are";
  if (scope === "chapter") {
    return `Needed because ${count} ${noun} ${verb} in chapter ${hsDigits(hsKey).slice(0, 2)}`;
  }
  if (scope === "heading") {
    const use = count === 1 ? "uses" : "use";
    return `Needed because ${count} ${noun} ${use} heading ${hsDigits(hsKey).slice(0, 4)}`;
  }
  const use = count === 1 ? "uses" : "use";
  const shown = formatHsCode(hsKey).display || hsDigits(hsKey);
  return `Needed because ${count} ${noun} ${use} code ${shown}`;
}

type Win = {
  rule: ChecklistRule;
  product: ChecklistProduct;
};

/**
 * Required documents for one shipment.
 * A more specific rule (code, then heading, then chapter) wins when the same
 * document name matches a product more than once. The same document is listed
 * once, with every product that triggered it.
 */
export function buildShipmentChecklist(input: {
  rules: readonly ChecklistRule[];
  products: readonly ChecklistProduct[];
  statuses?: readonly SavedChecklistStatus[];
}): ChecklistItem[] {
  const base = input.rules
    .filter((rule) => rule.scope === "base" && rule.documentName.trim())
    .slice()
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const baseNames = new Set(base.map((rule) => normalizeDocumentName(rule.documentName)));
  const specific = input.rules.filter(
    (rule) => rule.scope !== "base" && !baseNames.has(normalizeDocumentName(rule.documentName)),
  );

  const items: ChecklistItem[] = base.map((rule) => ({
    documentKey: documentKey(rule.documentName),
    documentName: rule.documentName.trim(),
    issuingAuthority: clean(rule.issuingAuthority),
    note: clean(rule.note),
    reasons: ["Needed for every shipment"],
    triggers: [],
    status: "missing",
    fileName: null,
  }));

  const grouped = new Map<string, Win[]>();
  for (const product of input.products) {
    const digits = hsDigits(product.hsCode);
    if (!digits) continue;
    const names = new Set<string>();
    for (const rule of specific) {
      if (ruleMatches(rule, digits)) names.add(normalizeDocumentName(rule.documentName));
    }
    for (const name of names) {
      const candidates = specific.filter(
        (rule) =>
          normalizeDocumentName(rule.documentName) === name && ruleMatches(rule, digits),
      );
      candidates.sort((a, b) => SPECIFICITY[b.scope] - SPECIFICITY[a.scope]);
      const winner = candidates[0];
      if (!winner) continue;
      const list = grouped.get(name) ?? [];
      list.push({ rule: winner, product });
      grouped.set(name, list);
    }
  }

  const extra = [...grouped.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  for (const [, wins] of extra) {
    const first = wins[0]?.rule;
    if (!first) continue;
    const buckets = new Map<string, { scope: DocumentScope; hsKey: string | null; products: ChecklistProduct[] }>();
    for (const win of wins) {
      const key = `${win.rule.scope}|${hsDigits(win.rule.hsKey)}`;
      const bucket = buckets.get(key) ?? {
        scope: win.rule.scope,
        hsKey: win.rule.hsKey,
        products: [],
      };
      bucket.products.push(win.product);
      buckets.set(key, bucket);
    }
    const ordered = [...buckets.values()].sort(
      (a, b) => SPECIFICITY[b.scope] - SPECIFICITY[a.scope] || (a.hsKey ?? "").localeCompare(b.hsKey ?? ""),
    );
    const authority =
      ordered
        .map((bucket) => wins.find((win) => win.rule.scope === bucket.scope)?.rule.issuingAuthority)
        .map((value) => clean(value ?? null))
        .find(Boolean) ?? null;
    const note =
      ordered
        .map((bucket) => wins.find((win) => win.rule.scope === bucket.scope)?.rule.note)
        .map((value) => clean(value ?? null))
        .find(Boolean) ?? null;
    items.push({
      documentKey: documentKey(first.documentName),
      documentName: first.documentName.trim(),
      issuingAuthority: authority,
      note,
      reasons: ordered.map((bucket) => reasonSentence(bucket.scope, bucket.hsKey, bucket.products.length)),
      triggers: wins.map((win) => ({
        productId: win.product.id,
        label: win.product.label,
        scope: win.rule.scope,
        hsKey: win.rule.hsKey,
      })),
      status: "missing",
      fileName: null,
    });
  }

  const saved = new Map(
    (input.statuses ?? []).map((row) => [row.documentKey, row] as const),
  );
  return items.map((item) => {
    const row = saved.get(item.documentKey);
    if (!row) return item;
    return { ...item, status: row.status, fileName: row.fileName };
  });
}

export function missingDocumentNames(items: readonly ChecklistItem[]): string[] {
  return items.filter((item) => item.status === "missing").map((item) => item.documentName);
}

function clean(value: string | null | undefined): string | null {
  const text = (value ?? "").trim();
  return text ? text : null;
}
