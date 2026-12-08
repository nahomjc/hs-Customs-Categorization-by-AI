/**
 *   npm run test:breadcrumbs
 */
import assert from "node:assert/strict";
import {
  buildDashboardBreadcrumbTrail,
  mergeDashboardBreadcrumbs,
} from "../lib/dashboard-breadcrumbs";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (error) {
    failed++;
    console.error(`FAIL ${name}`);
    console.error(error);
  }
}

test("home + analytics trail", () => {
  const items = mergeDashboardBreadcrumbs("/dashboard/analytics", null);
  assert.equal(items[0]?.label, "Home");
  assert.equal(items[2]?.label, "Analytics");
});

test("import case dynamic fallback", () => {
  const trail = buildDashboardBreadcrumbTrail(
    "/dashboard/import-cases/abc-123",
  );
  assert.equal(trail[trail.length - 1]?.label, "Case details");
});

test("override replaces auto trail after home", () => {
  const items = mergeDashboardBreadcrumbs("/dashboard/users/1", [
    { label: "IAM" },
    { label: "User list", href: "/dashboard/users" },
    { label: "Ada Lovelace" },
  ]);
  assert.equal(items.length, 4);
  assert.equal(items[3]?.label, "Ada Lovelace");
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);