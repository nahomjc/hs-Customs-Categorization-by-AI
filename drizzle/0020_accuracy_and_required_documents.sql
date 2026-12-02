-- Round 3: accuracy marks for new classifications, and required-document rules.
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS "classification_accuracy_marks" (
  "product_id" uuid PRIMARY KEY NOT NULL REFERENCES "import_products"("id") ON DELETE CASCADE,
  "tenant_id" varchar(30) NOT NULL,
  "first_suggested_hs_code" varchar(20),
  "suggestion_channel" varchar(30),
  "keyword_warning" boolean,
  "keyword_overridden" boolean,
  "classified_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE "classification_accuracy_marks" ADD COLUMN IF NOT EXISTS "tenant_id" varchar(30);
ALTER TABLE "classification_accuracy_marks" ADD COLUMN IF NOT EXISTS "first_suggested_hs_code" varchar(20);
ALTER TABLE "classification_accuracy_marks" ADD COLUMN IF NOT EXISTS "suggestion_channel" varchar(30);
ALTER TABLE "classification_accuracy_marks" ADD COLUMN IF NOT EXISTS "keyword_warning" boolean;
ALTER TABLE "classification_accuracy_marks" ADD COLUMN IF NOT EXISTS "keyword_overridden" boolean;
ALTER TABLE "classification_accuracy_marks" ADD COLUMN IF NOT EXISTS "classified_at" timestamptz DEFAULT now();
ALTER TABLE "classification_accuracy_marks" ADD COLUMN IF NOT EXISTS "updated_at" timestamptz DEFAULT now();

CREATE INDEX IF NOT EXISTS "idx_classification_accuracy_marks_tenant"
  ON "classification_accuracy_marks" ("tenant_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'classification_accuracy_marks_channel_check'
  ) THEN
    ALTER TABLE "classification_accuracy_marks"
      ADD CONSTRAINT "classification_accuracy_marks_channel_check"
      CHECK (
        "suggestion_channel" IS NULL
        OR "suggestion_channel" IN (
          'decision_memory', 'tariff', 'ai', 'web_search', 'vdd', 'rule'
        )
      );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "required_document_rules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" varchar(30) NOT NULL,
  "scope" varchar(16) NOT NULL,
  "hs_key" varchar(10),
  "document_name" varchar(200) NOT NULL,
  "issuing_authority" varchar(200),
  "note" text,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE "required_document_rules" ADD COLUMN IF NOT EXISTS "tenant_id" varchar(30);
ALTER TABLE "required_document_rules" ADD COLUMN IF NOT EXISTS "scope" varchar(16);
ALTER TABLE "required_document_rules" ADD COLUMN IF NOT EXISTS "hs_key" varchar(10);
ALTER TABLE "required_document_rules" ADD COLUMN IF NOT EXISTS "document_name" varchar(200);
ALTER TABLE "required_document_rules" ADD COLUMN IF NOT EXISTS "issuing_authority" varchar(200);
ALTER TABLE "required_document_rules" ADD COLUMN IF NOT EXISTS "note" text;
ALTER TABLE "required_document_rules" ADD COLUMN IF NOT EXISTS "sort_order" integer DEFAULT 0;
ALTER TABLE "required_document_rules" ADD COLUMN IF NOT EXISTS "created_at" timestamptz DEFAULT now();
ALTER TABLE "required_document_rules" ADD COLUMN IF NOT EXISTS "updated_at" timestamptz DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'required_document_rules_scope_check'
  ) THEN
    ALTER TABLE "required_document_rules"
      ADD CONSTRAINT "required_document_rules_scope_check"
      CHECK ("scope" IN ('base', 'chapter', 'heading', 'code'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "required_document_rules_identity"
  ON "required_document_rules" (
    "tenant_id",
    "scope",
    COALESCE("hs_key", ''),
    lower("document_name")
  );

CREATE INDEX IF NOT EXISTS "idx_required_document_rules_tenant"
  ON "required_document_rules" ("tenant_id");

CREATE TABLE IF NOT EXISTS "import_case_required_documents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "import_case_id" uuid NOT NULL REFERENCES "import_cases"("id") ON DELETE CASCADE,
  "document_key" varchar(240) NOT NULL,
  "status" varchar(20) DEFAULT 'missing' NOT NULL,
  "storage_key" text,
  "original_file_name" varchar(255),
  "mime_type" varchar(100),
  "file_size_bytes" integer,
  "updated_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE "import_case_required_documents" ADD COLUMN IF NOT EXISTS "import_case_id" uuid;
ALTER TABLE "import_case_required_documents" ADD COLUMN IF NOT EXISTS "document_key" varchar(240);
ALTER TABLE "import_case_required_documents" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'missing';
ALTER TABLE "import_case_required_documents" ADD COLUMN IF NOT EXISTS "storage_key" text;
ALTER TABLE "import_case_required_documents" ADD COLUMN IF NOT EXISTS "original_file_name" varchar(255);
ALTER TABLE "import_case_required_documents" ADD COLUMN IF NOT EXISTS "mime_type" varchar(100);
ALTER TABLE "import_case_required_documents" ADD COLUMN IF NOT EXISTS "file_size_bytes" integer;
ALTER TABLE "import_case_required_documents" ADD COLUMN IF NOT EXISTS "updated_by_user_id" uuid;
ALTER TABLE "import_case_required_documents" ADD COLUMN IF NOT EXISTS "created_at" timestamptz DEFAULT now();
ALTER TABLE "import_case_required_documents" ADD COLUMN IF NOT EXISTS "updated_at" timestamptz DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'import_case_required_documents_status_check'
  ) THEN
    ALTER TABLE "import_case_required_documents"
      ADD CONSTRAINT "import_case_required_documents_status_check"
      CHECK ("status" IN ('missing', 'received', 'not_needed'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "import_case_required_documents_case_key_unique"
  ON "import_case_required_documents" ("import_case_id", "document_key");

CREATE INDEX IF NOT EXISTS "idx_import_case_required_documents_case"
  ON "import_case_required_documents" ("import_case_id");

-- Base documents for every shipment. No per-code rules are inserted.
-- Also filled for the active tenant by the app the first time the list is empty.
DO $$
DECLARE
  tenant text;
  doc_name text;
  doc_order integer;
BEGIN
  IF to_regclass('public.import_cases') IS NULL THEN
    RETURN;
  END IF;
  FOR tenant IN
    SELECT DISTINCT tenant_id FROM import_cases
    UNION
    SELECT 'default-tenant'
  LOOP
    doc_order := 0;
    FOREACH doc_name IN ARRAY ARRAY[
      'Commercial invoice',
      'Packing list',
      'Bill of lading / airway bill',
      'Bank permit'
    ]
    LOOP
      INSERT INTO required_document_rules (
        tenant_id, scope, hs_key, document_name, issuing_authority, note, sort_order
      )
      SELECT tenant, 'base', NULL, doc_name, NULL, NULL, doc_order
      WHERE NOT EXISTS (
        SELECT 1 FROM required_document_rules existing
        WHERE existing.tenant_id = tenant
          AND existing.scope = 'base'
          AND lower(existing.document_name) = lower(doc_name)
      );
      doc_order := doc_order + 1;
    END LOOP;
  END LOOP;
END $$;
