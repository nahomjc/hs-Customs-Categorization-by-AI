-- Round 2: import tax rates, per-code exceptions, and case freight / insurance / exchange rate.
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS "import_tax_policies" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" varchar(30) NOT NULL,
  "effective_from" date NOT NULL,
  "vat_rate" numeric(8, 4) NOT NULL DEFAULT 15,
  "surtax_rate" numeric(8, 4) NOT NULL DEFAULT 10,
  "surtax_mode" varchar(32) NOT NULL DEFAULT 'all_imports',
  "surtax_duty_threshold_percent" numeric(8, 4) NOT NULL DEFAULT 25,
  "welfare_levy_rate" numeric(8, 4) NOT NULL DEFAULT 3,
  "withholding_rate" numeric(8, 4) NOT NULL DEFAULT 3,
  "price_risk_threshold_percent" numeric(8, 4) NOT NULL DEFAULT 70,
  "created_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE "import_tax_policies" ADD COLUMN IF NOT EXISTS "tenant_id" varchar(30);
ALTER TABLE "import_tax_policies" ADD COLUMN IF NOT EXISTS "effective_from" date;
ALTER TABLE "import_tax_policies" ADD COLUMN IF NOT EXISTS "vat_rate" numeric(8, 4) DEFAULT 15;
ALTER TABLE "import_tax_policies" ADD COLUMN IF NOT EXISTS "surtax_rate" numeric(8, 4) DEFAULT 10;
ALTER TABLE "import_tax_policies" ADD COLUMN IF NOT EXISTS "surtax_mode" varchar(32) DEFAULT 'all_imports';
ALTER TABLE "import_tax_policies" ADD COLUMN IF NOT EXISTS "surtax_duty_threshold_percent" numeric(8, 4) DEFAULT 25;
ALTER TABLE "import_tax_policies" ADD COLUMN IF NOT EXISTS "welfare_levy_rate" numeric(8, 4) DEFAULT 3;
ALTER TABLE "import_tax_policies" ADD COLUMN IF NOT EXISTS "withholding_rate" numeric(8, 4) DEFAULT 3;
ALTER TABLE "import_tax_policies" ADD COLUMN IF NOT EXISTS "price_risk_threshold_percent" numeric(8, 4) DEFAULT 70;
ALTER TABLE "import_tax_policies" ADD COLUMN IF NOT EXISTS "created_by_user_id" uuid;
ALTER TABLE "import_tax_policies" ADD COLUMN IF NOT EXISTS "created_at" timestamptz DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'import_tax_policies_surtax_mode_check'
  ) THEN
    ALTER TABLE "import_tax_policies"
      ADD CONSTRAINT "import_tax_policies_surtax_mode_check"
      CHECK ("surtax_mode" IN ('all_imports', 'duty_threshold'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_import_tax_policies_tenant"
  ON "import_tax_policies" ("tenant_id", "effective_from");

CREATE TABLE IF NOT EXISTS "import_tax_exceptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" varchar(30) NOT NULL,
  "policy_id" uuid NOT NULL REFERENCES "import_tax_policies"("id") ON DELETE CASCADE,
  "scope_type" varchar(16) NOT NULL,
  "scope_code" varchar(20) NOT NULL,
  "excise_rate" numeric(8, 4),
  "vat_exempt" boolean NOT NULL DEFAULT false,
  "surtax_exempt" boolean NOT NULL DEFAULT false,
  "levy_exempt" boolean NOT NULL DEFAULT false,
  "withholding_exempt" boolean NOT NULL DEFAULT false,
  "effective_from" date NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE "import_tax_exceptions" ADD COLUMN IF NOT EXISTS "tenant_id" varchar(30);
ALTER TABLE "import_tax_exceptions" ADD COLUMN IF NOT EXISTS "policy_id" uuid;
ALTER TABLE "import_tax_exceptions" ADD COLUMN IF NOT EXISTS "scope_type" varchar(16);
ALTER TABLE "import_tax_exceptions" ADD COLUMN IF NOT EXISTS "scope_code" varchar(20);
ALTER TABLE "import_tax_exceptions" ADD COLUMN IF NOT EXISTS "excise_rate" numeric(8, 4);
ALTER TABLE "import_tax_exceptions" ADD COLUMN IF NOT EXISTS "vat_exempt" boolean DEFAULT false;
ALTER TABLE "import_tax_exceptions" ADD COLUMN IF NOT EXISTS "surtax_exempt" boolean DEFAULT false;
ALTER TABLE "import_tax_exceptions" ADD COLUMN IF NOT EXISTS "levy_exempt" boolean DEFAULT false;
ALTER TABLE "import_tax_exceptions" ADD COLUMN IF NOT EXISTS "withholding_exempt" boolean DEFAULT false;
ALTER TABLE "import_tax_exceptions" ADD COLUMN IF NOT EXISTS "effective_from" date;
ALTER TABLE "import_tax_exceptions" ADD COLUMN IF NOT EXISTS "created_at" timestamptz DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'import_tax_exceptions_scope_type_check'
  ) THEN
    ALTER TABLE "import_tax_exceptions"
      ADD CONSTRAINT "import_tax_exceptions_scope_type_check"
      CHECK ("scope_type" IN ('hs_code', 'chapter'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_import_tax_exceptions_scope"
  ON "import_tax_exceptions" ("policy_id", "scope_type", "scope_code");
CREATE INDEX IF NOT EXISTS "idx_import_tax_exceptions_policy"
  ON "import_tax_exceptions" ("policy_id");

CREATE TABLE IF NOT EXISTS "import_case_tax_inputs" (
  "import_case_id" uuid PRIMARY KEY REFERENCES "import_cases"("id") ON DELETE CASCADE,
  "freight_mode" varchar(16),
  "freight_value" numeric(18, 4),
  "insurance_mode" varchar(16),
  "insurance_value" numeric(18, 4),
  "exchange_rate_etb" numeric(18, 6),
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE "import_case_tax_inputs" ADD COLUMN IF NOT EXISTS "freight_mode" varchar(16);
ALTER TABLE "import_case_tax_inputs" ADD COLUMN IF NOT EXISTS "freight_value" numeric(18, 4);
ALTER TABLE "import_case_tax_inputs" ADD COLUMN IF NOT EXISTS "insurance_mode" varchar(16);
ALTER TABLE "import_case_tax_inputs" ADD COLUMN IF NOT EXISTS "insurance_value" numeric(18, 4);
ALTER TABLE "import_case_tax_inputs" ADD COLUMN IF NOT EXISTS "exchange_rate_etb" numeric(18, 6);
ALTER TABLE "import_case_tax_inputs" ADD COLUMN IF NOT EXISTS "updated_at" timestamptz DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'import_case_tax_inputs_freight_mode_check'
  ) THEN
    ALTER TABLE "import_case_tax_inputs"
      ADD CONSTRAINT "import_case_tax_inputs_freight_mode_check"
      CHECK ("freight_mode" IS NULL OR "freight_mode" IN ('amount', 'percent'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'import_case_tax_inputs_insurance_mode_check'
  ) THEN
    ALTER TABLE "import_case_tax_inputs"
      ADD CONSTRAINT "import_case_tax_inputs_insurance_mode_check"
      CHECK ("insurance_mode" IS NULL OR "insurance_mode" IN ('amount', 'percent'));
  END IF;
END $$;
