-- Custom dashboard roles and the pages each role can use.
-- Safe to run more than once. Re-running does not reset permissions an admin already changed.

CREATE TABLE IF NOT EXISTS "access_roles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" varchar(30) NOT NULL,
  "name" varchar(80) NOT NULL,
  "slug" varchar(40) NOT NULL,
  "system_key" varchar(20),
  "description" text,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE "access_roles" ADD COLUMN IF NOT EXISTS "tenant_id" varchar(30);
ALTER TABLE "access_roles" ADD COLUMN IF NOT EXISTS "name" varchar(80);
ALTER TABLE "access_roles" ADD COLUMN IF NOT EXISTS "slug" varchar(40);
ALTER TABLE "access_roles" ADD COLUMN IF NOT EXISTS "system_key" varchar(20);
ALTER TABLE "access_roles" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "access_roles" ADD COLUMN IF NOT EXISTS "created_at" timestamptz DEFAULT now();
ALTER TABLE "access_roles" ADD COLUMN IF NOT EXISTS "updated_at" timestamptz DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS "access_roles_tenant_slug_key"
  ON "access_roles" ("tenant_id", "slug");

CREATE UNIQUE INDEX IF NOT EXISTS "access_roles_tenant_system_key"
  ON "access_roles" ("tenant_id", "system_key")
  WHERE "system_key" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_access_roles_tenant"
  ON "access_roles" ("tenant_id");

CREATE TABLE IF NOT EXISTS "access_role_permissions" (
  "role_id" uuid NOT NULL REFERENCES "access_roles"("id") ON DELETE CASCADE,
  "permission" varchar(80) NOT NULL,
  PRIMARY KEY ("role_id", "permission")
);

ALTER TABLE "access_role_permissions" ADD COLUMN IF NOT EXISTS "role_id" uuid;
ALTER TABLE "access_role_permissions" ADD COLUMN IF NOT EXISTS "permission" varchar(80);

CREATE INDEX IF NOT EXISTS "idx_access_role_permissions_role"
  ON "access_role_permissions" ("role_id");

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "access_role_id" uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_access_role_id_fkey'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "users_access_role_id_fkey"
      FOREIGN KEY ("access_role_id") REFERENCES "access_roles"("id") ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_users_access_role_id"
  ON "users" ("access_role_id");

INSERT INTO "access_roles" ("tenant_id", "name", "slug", "system_key", "description")
SELECT t.tenant_id, 'Admin', 'admin', 'admin',
  'Full access. This role cannot be deleted and always keeps role management.'
FROM (
  SELECT DISTINCT "tenant_id" FROM "users"
  UNION
  SELECT 'default-tenant'::varchar
) AS t(tenant_id)
WHERE NOT EXISTS (
  SELECT 1 FROM "access_roles" r
  WHERE r.tenant_id = t.tenant_id AND r.system_key = 'admin'
);

INSERT INTO "access_roles" ("tenant_id", "name", "slug", "system_key", "description")
SELECT t.tenant_id, 'Staff', 'staff', 'staff',
  'Day-to-day import cases, classification, and export.'
FROM (
  SELECT DISTINCT "tenant_id" FROM "users"
  UNION
  SELECT 'default-tenant'::varchar
) AS t(tenant_id)
WHERE NOT EXISTS (
  SELECT 1 FROM "access_roles" r
  WHERE r.tenant_id = t.tenant_id AND r.system_key = 'staff'
);

INSERT INTO "access_roles" ("tenant_id", "name", "slug", "system_key", "description")
SELECT t.tenant_id, 'Assessor', 'assessor', 'assessor',
  'Review and approve classifications, and view records, price risks, and accuracy.'
FROM (
  SELECT DISTINCT "tenant_id" FROM "users"
  UNION
  SELECT 'default-tenant'::varchar
) AS t(tenant_id)
WHERE NOT EXISTS (
  SELECT 1 FROM "access_roles" r
  WHERE r.tenant_id = t.tenant_id AND r.system_key = 'assessor'
);

-- BEGIN seed permissions admin
INSERT INTO "access_role_permissions" ("role_id", "permission")
SELECT r.id, p.permission
FROM "access_roles" r
JOIN (
  VALUES
    ('dashboard.view'),
    ('analytics.view'),
    ('accuracy.view'),
    ('notifications.view'),
    ('import_cases.view'),
    ('import_cases.edit'),
    ('import_cases.export'),
    ('classification.review'),
    ('classification.edit'),
    ('classification.approve'),
    ('classification.bulk_approve'),
    ('price_risk.view'),
    ('price_risk.edit'),
    ('history.view'),
    ('upload.edit'),
    ('hs_reference.view'),
    ('hs_reference.edit'),
    ('hs_search.view'),
    ('vdd.view'),
    ('vdd.edit'),
    ('decisions.view'),
    ('decisions.edit'),
    ('suppliers.view'),
    ('suppliers.edit'),
    ('demo_requests.view'),
    ('demo_requests.edit'),
    ('settings.channels.view'),
    ('settings.channels.edit'),
    ('settings.import_taxes.view'),
    ('settings.import_taxes.edit'),
    ('settings.required_documents.view'),
    ('settings.required_documents.edit'),
    ('settings.document_scope'),
    ('users.view'),
    ('users.manage'),
    ('roles.manage')
) AS p(permission) ON true
WHERE r.system_key = 'admin'
  AND NOT EXISTS (
    SELECT 1 FROM "access_role_permissions" existing
    WHERE existing.role_id = r.id
  );
-- END seed permissions admin

-- BEGIN seed permissions staff
INSERT INTO "access_role_permissions" ("role_id", "permission")
SELECT r.id, p.permission
FROM "access_roles" r
JOIN (
  VALUES
    ('dashboard.view'),
    ('analytics.view'),
    ('history.view'),
    ('upload.edit'),
    ('import_cases.view'),
    ('import_cases.edit'),
    ('import_cases.export'),
    ('classification.review'),
    ('classification.edit'),
    ('price_risk.view'),
    ('price_risk.edit')
) AS p(permission) ON true
WHERE r.system_key = 'staff'
  AND NOT EXISTS (
    SELECT 1 FROM "access_role_permissions" existing
    WHERE existing.role_id = r.id
  );
-- END seed permissions staff

-- BEGIN seed permissions assessor
INSERT INTO "access_role_permissions" ("role_id", "permission")
SELECT r.id, p.permission
FROM "access_roles" r
JOIN (
  VALUES
    ('dashboard.view'),
    ('analytics.view'),
    ('history.view'),
    ('upload.edit'),
    ('import_cases.view'),
    ('import_cases.edit'),
    ('import_cases.export'),
    ('classification.review'),
    ('classification.edit'),
    ('price_risk.view'),
    ('price_risk.edit'),
    ('classification.approve'),
    ('classification.bulk_approve'),
    ('accuracy.view'),
    ('vdd.view'),
    ('decisions.view'),
    ('hs_reference.view'),
    ('hs_search.view'),
    ('settings.document_scope')
) AS p(permission) ON true
WHERE r.system_key = 'assessor'
  AND NOT EXISTS (
    SELECT 1 FROM "access_role_permissions" existing
    WHERE existing.role_id = r.id
  );
-- END seed permissions assessor

-- Map existing people onto the seeded role. Clients stay clients. Do not overwrite a later assignment.
UPDATE "users" u
SET "access_role_id" = r.id
FROM "access_roles" r
WHERE r.tenant_id = u.tenant_id
  AND u.access_role_id IS NULL
  AND r.system_key = CASE u.role
    WHEN 'admin' THEN 'admin'
    WHEN 'assessor' THEN 'assessor'
    WHEN 'user' THEN 'staff'
    ELSE NULL
  END;
