import { z } from "zod";
import { hsDigits } from "@/lib/hs-code-format";
import type { DocumentRuleInput, DocumentScope } from "./defaults";
import { normalizeDocumentName } from "./match";

export const documentRuleSchema = z.object({
  scope: z.enum(["base", "chapter", "heading", "code"]),
  hsKey: z.string().trim().max(20),
  documentName: z.string().trim().min(1).max(200),
  issuingAuthority: z.string().trim().max(200),
  note: z.string().trim().max(1000),
});

export const saveRequiredDocumentsSchema = z.object({
  rules: z.array(documentRuleSchema).max(200),
});

export const checklistStatusSchema = z.object({
  documentKey: z.string().trim().min(1).max(240),
  status: z.enum(["missing", "received", "not_needed"]),
});

export function normalizeRule(input: z.infer<typeof documentRuleSchema>): DocumentRuleInput | string {
  const scope = input.scope as DocumentScope;
  const digits = hsDigits(input.hsKey);
  if (scope === "base") {
    return {
      scope,
      hsKey: "",
      documentName: input.documentName,
      issuingAuthority: input.issuingAuthority,
      note: input.note,
    };
  }
  if (scope === "chapter" && digits.length !== 2) {
    return "A chapter rule needs the first 2 digits of the code.";
  }
  if (scope === "heading" && digits.length !== 4) {
    return "A heading rule needs the first 4 digits of the code.";
  }
  if (scope === "code" && (digits.length < 6 || digits.length > 10)) {
    return "A code rule needs the full code, 6 to 10 digits.";
  }
  return {
    scope,
    hsKey: digits,
    documentName: input.documentName,
    issuingAuthority: input.issuingAuthority,
    note: input.note,
  };
}

/** Same document name twice for the same chapter, heading, or code. */
export function duplicateRuleError(rules: readonly DocumentRuleInput[]): string | null {
  const seen = new Set<string>();
  for (const rule of rules) {
    const key = `${rule.scope}|${rule.hsKey}|${normalizeDocumentName(rule.documentName)}`;
    if (seen.has(key)) {
      return `"${rule.documentName}" is listed twice for the same ${rule.scope === "base" ? "shipment list" : rule.scope}.`;
    }
    seen.add(key);
  }
  return null;
}
