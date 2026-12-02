/**
 * Offline checks for custom access roles.
 * No database. The SQL seed lists must match the permission catalog.
 *
 *   npm run test:access-roles
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccessDenied } from "../components/dashboard/AccessDenied";
import { getDashboardNavGroups } from "../components/dashboard/DashboardSidebar";
import {
  ADMIN_PERMISSIONS,
  ALL_PERMISSION_KEYS,
  ASSESSOR_PERMISSIONS,
  STAFF_PERMISSIONS,
  effectivePermissions,
  hasPermission,
  isMissingAccessSchema,
  legacyPermissions,
  seededPermissions,
  validateRoleDelete,
  validateRolePermissionUpdate,
  validateUserRoleChange,
  type AccessRoleSnapshot,
  type AccessUserSnapshot,
  type PermissionKey,
} from "../lib/auth/permission-catalog";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`ok ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(error);
  }
}

function hrefs(permissions: readonly string[]): string[] {
  return getDashboardNavGroups({ permissions }).flatMap((group) =>
    group.links.map((link) => link.href),
  );
}

function lacks(permissions: readonly string[], keys: readonly PermissionKey[]) {
  for (const key of keys) {
    assert.equal(hasPermission(permissions, key), false, key);
  }
}

const BLOCKED: PermissionKey[] = [
  "roles.manage",
  "users.view",
  "users.manage",
  "settings.channels.view",
  "settings.channels.edit",
  "settings.import_taxes.view",
  "settings.import_taxes.edit",
  "settings.required_documents.view",
  "settings.required_documents.edit",
];

const adminRole: AccessRoleSnapshot = {
  id: "role-admin",
  systemKey: "admin",
  permissions: ADMIN_PERMISSIONS,
};
const staffRole: AccessRoleSnapshot = {
  id: "role-staff",
  systemKey: "staff",
  permissions: STAFF_PERMISSIONS,
};
const onlyAdmin: AccessUserSnapshot[] = [
  { id: "me", accessRoleId: adminRole.id },
];
const twoAdmins: AccessUserSnapshot[] = [
  { id: "me", accessRoleId: adminRole.id },
  { id: "other", accessRoleId: adminRole.id },
];

test("admin seed includes every permission, including role management", () => {
  assert.deepEqual([...seededPermissions("admin")!], [...ALL_PERMISSION_KEYS]);
  assert.equal(hasPermission(ADMIN_PERMISSIONS, "roles.manage"), true);
  assert.equal(ALL_PERMISSION_KEYS.length, 36);
});

test("staff seed is day-to-day work without approve, settings, users, or roles", () => {
  const staff = seededPermissions("staff")!;
  for (const key of [
    "import_cases.view",
    "import_cases.edit",
    "import_cases.export",
    "classification.review",
    "classification.edit",
  ] as const) {
    assert.equal(hasPermission(staff, key), true, key);
  }
  lacks(staff, [
    ...BLOCKED,
    "classification.approve",
    "classification.bulk_approve",
    "accuracy.view",
    "vdd.view",
    "decisions.view",
  ]);
});

test("assessor seed reviews and approves, and can view records, price risks, and accuracy", () => {
  const assessor = seededPermissions("assessor")!;
  for (const key of [
    "classification.review",
    "classification.approve",
    "classification.bulk_approve",
    "vdd.view",
    "decisions.view",
    "price_risk.view",
    "accuracy.view",
    "import_cases.view",
  ] as const) {
    assert.equal(hasPermission(assessor, key), true, key);
  }
  lacks(assessor, [...BLOCKED, "vdd.edit", "decisions.edit", "hs_reference.edit"]);
});

test("legacy fallback keeps today's access until a role id is assigned", () => {
  assert.equal(hasPermission(legacyPermissions("admin"), "roles.manage"), true);
  assert.equal(hasPermission(legacyPermissions("user"), "import_cases.edit"), true);
  assert.equal(
    hasPermission(legacyPermissions("user"), "classification.approve"),
    true,
  );
  assert.equal(hasPermission(legacyPermissions("assessor"), "users.view"), true);
  assert.deepEqual(legacyPermissions("client"), []);
  assert.deepEqual(legacyPermissions(null), []);
});

test("the Admin role keeps role management even when the stored list is empty", () => {
  assert.deepEqual(effectivePermissions("admin", []), ["roles.manage"]);
  assert.deepEqual(effectivePermissions("staff", []), []);
});

test("the Admin role cannot lose role management or be deleted", () => {
  const dropped = validateRolePermissionUpdate({
    actorUserId: "me",
    role: adminRole,
    nextPermissions: STAFF_PERMISSIONS,
    users: twoAdmins,
    roles: [adminRole, staffRole],
  });
  assert.equal(dropped.ok, false);
  if (!dropped.ok) {
    assert.match(dropped.error, /role management/);
  }

  const deleted = validateRoleDelete({
    actorUserId: "me",
    role: adminRole,
    users: twoAdmins,
    roles: [adminRole, staffRole],
  });
  assert.equal(deleted.ok, false);
  if (!deleted.ok) assert.match(deleted.error, /can't be deleted/);
});

test("the last admin cannot remove their own admin access", () => {
  const self = validateUserRoleChange({
    actorUserId: "me",
    targetUserId: "me",
    nextRoleId: staffRole.id,
    users: onlyAdmin,
    roles: [adminRole, staffRole],
  });
  assert.equal(self.ok, false);
  if (!self.ok) assert.match(self.error, /last admin/);

  const customAdmin: AccessRoleSnapshot = {
    id: "role-custom",
    systemKey: null,
    permissions: ["roles.manage", "users.view"],
  };
  const stripped = validateRolePermissionUpdate({
    actorUserId: "me",
    role: customAdmin,
    nextPermissions: ["users.view"],
    users: [{ id: "me", accessRoleId: customAdmin.id }],
    roles: [adminRole, customAdmin],
  });
  assert.equal(stripped.ok, false);
  if (!stripped.ok) assert.match(stripped.error, /last admin/);
});

test("a second admin can change the first admin's role", () => {
  const change = validateUserRoleChange({
    actorUserId: "other",
    targetUserId: "me",
    nextRoleId: staffRole.id,
    users: twoAdmins,
    roles: [adminRole, staffRole],
  });
  assert.deepEqual(change, { ok: true });
});

test("a role with people on it cannot be deleted", () => {
  const result = validateRoleDelete({
    actorUserId: "me",
    role: staffRole,
    users: [{ id: "worker", accessRoleId: staffRole.id }],
    roles: [adminRole, staffRole],
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /Reassign/);
});

test("nav hides pages the role cannot use", () => {
  const staff = hrefs(STAFF_PERMISSIONS);
  assert.ok(staff.includes("/dashboard/import-cases"));
  assert.equal(staff.includes("/dashboard/users"), false);
  assert.equal(staff.includes("/dashboard/roles"), false);
  assert.equal(staff.includes("/dashboard/accuracy"), false);

  const assessor = hrefs(ASSESSOR_PERMISSIONS);
  assert.ok(assessor.includes("/dashboard/accuracy"));
  assert.ok(assessor.includes("/dashboard/vdd"));
  assert.ok(assessor.includes("/dashboard/decisions"));
  assert.equal(assessor.includes("/dashboard/users"), false);
  assert.equal(assessor.includes("/dashboard/roles"), false);

  const admin = hrefs(ADMIN_PERMISSIONS);
  assert.ok(admin.includes("/dashboard/roles"));
  assert.ok(admin.includes("/dashboard/users"));
});

test("migration SQL seeds the same permission lists and is safe to re-run", () => {
  const sql = readFileSync("drizzle/0021_access_roles.sql", "utf8");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "access_roles"/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "access_role_id"/);
  assert.match(sql, /WHEN 'admin' THEN 'admin'/);
  assert.match(sql, /WHEN 'user' THEN 'staff'/);

  const section = (name: string) => {
    const start = sql.indexOf(`-- BEGIN seed permissions ${name}`);
    const end = sql.indexOf(`-- END seed permissions ${name}`);
    assert.ok(start >= 0 && end > start, name);
    return [...sql.slice(start, end).matchAll(/'([a-z0-9_.]+)'/g)]
      .map((match) => match[1])
      .filter((key) => key.includes("."));
  };

  const same = (name: string, expected: readonly string[]) => {
    assert.deepEqual([...section(name)].sort(), [...expected].sort());
  };
  same("admin", ADMIN_PERMISSIONS);
  same("staff", STAFF_PERMISSIONS);
  same("assessor", ASSESSOR_PERMISSIONS);
});

test("the denied page says you don't have access", () => {
  const denied = renderToStaticMarkup(createElement(AccessDenied));
  assert.match(denied, /You don&#x27;t have access|You don't have access/);
  assert.match(denied, /#007bff/);
  assert.doesNotMatch(denied, /shadow-/);
});

test("a missing access-role table or column is recognized", () => {
  assert.equal(isMissingAccessSchema({ code: "42P01" }), true);
  assert.equal(isMissingAccessSchema({ code: "42703" }), true);
  assert.equal(
    isMissingAccessSchema({
      message: 'column "access_role_id" of relation "users" does not exist',
    }),
    true,
  );
  assert.equal(
    isMissingAccessSchema({ message: 'relation "widgets" does not exist' }),
    false,
  );
});

if (failed > 0) {
  console.error(`${failed} failed, ${passed} passed`);
  process.exit(1);
}
console.log(`${passed} passed`);
