-- Round 1: remembered HS approvals, and extra columns for customs declaration lines.

CREATE TABLE IF NOT EXISTS "hs_decision_memory" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" varchar(30) NOT NULL,
  "product_key" varchar(512) NOT NULL,
  "original_description_sample" text NOT NULL,
  "hs_code" varchar(20) NOT NULL,
  "approval_count" integer DEFAULT 1 NOT NULL,
  "last_approved_at" timestamptz DEFAULT now() NOT NULL,
  "last_approved_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "source_case_id" uuid REFERENCES "import_cases"("id") ON DELETE SET NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_hs_decision_memory_tenant_key_code"
  ON "hs_decision_memory" ("tenant_id", "product_key", "hs_code");
CREATE INDEX IF NOT EXISTS "idx_hs_decision_memory_tenant_key"
  ON "hs_decision_memory" ("tenant_id", "product_key");
CREATE INDEX IF NOT EXISTS "idx_hs_decision_memory_tenant_approved"
  ON "hs_decision_memory" ("tenant_id", "last_approved_at");

ALTER TABLE "vdd_reference_records"
  ADD COLUMN IF NOT EXISTS "assessed_unit_price" numeric(18, 4);
ALTER TABLE "vdd_reference_records"
  ADD COLUMN IF NOT EXISTS "item_number" varchar(40);