/** Documents every shipment starts with. Not tied to an HS code. */
export const BASE_SHIPMENT_DOCUMENTS = [
  "Commercial invoice",
  "Packing list",
  "Bill of lading / airway bill",
  "Bank permit",
] as const;

export type DocumentScope = "base" | "chapter" | "heading" | "code";

export type DocumentRuleInput = {
  scope: DocumentScope;
  /** Digits only. Empty for a base document. */
  hsKey: string;
  documentName: string;
  issuingAuthority: string;
  note: string;
};
