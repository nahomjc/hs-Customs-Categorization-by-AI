import type { BreadcrumbItem } from "@/components/dashboard/ui";
import { normalizeDashboardPath } from "@/lib/dashboardNav";

export const DASHBOARD_HOME_CRUMB: BreadcrumbItem = {
  label: "Home",
  href: "/dashboard",
};

const ROUTE_TRAILS: Record<string, BreadcrumbItem[]> = {
  "/dashboard": [{ label: "Dashboard" }],
  "/dashboard/analytics": [
    { label: "Insights" },
    { label: "Analytics" },
  ],
  "/dashboard/accuracy": [
    { label: "Insights" },
    { label: "Accuracy" },
  ],
  "/dashboard/notifications": [{ label: "Notifications" }],
  "/dashboard/my-shipments": [{ label: "My shipments" }],
  "/dashboard/import-cases": [
    { label: "Classification workflow" },
    { label: "Import cases" },
  ],
  "/dashboard/import-cases/new": [
    { label: "Classification workflow" },
    { label: "Import cases", href: "/dashboard/import-cases" },
    { label: "New case" },
  ],
  "/dashboard/upload": [
    { label: "Classification workflow" },
    { label: "Upload" },
  ],
  "/dashboard/history": [
    { label: "Classification workflow" },
    { label: "History" },
  ],
  "/dashboard/tools/hs-code-search": [
    { label: "Reference & tools" },
    { label: "HS code search" },
  ],
  "/dashboard/users": [
    { label: "IAM" },
    { label: "User list" },
  ],
  "/dashboard/users/invite": [
    { label: "IAM" },
    { label: "User list", href: "/dashboard/users" },
    { label: "Invite user" },
  ],
  "/dashboard/roles": [
    { label: "IAM" },
    { label: "Roles" },
  ],
  "/dashboard/suppliers": [
    { label: "Management" },
    { label: "Suppliers" },
  ],
  "/dashboard/demo-requests": [
    { label: "Management" },
    { label: "Demo requests" },
  ],
  "/dashboard/hs-reference": [
    { label: "Management" },
    { label: "HS reference" },
  ],
  "/dashboard/vdd": [
    { label: "Management" },
    { label: "VDD import" },
  ],
  "/dashboard/decisions": [
    { label: "Management" },
    { label: "Past decisions" },
  ],
  "/dashboard/settings": [{ label: "Settings" }],
  "/dashboard/settings/channels": [
    { label: "Settings", href: "/dashboard/settings" },
    { label: "Channels" },
  ],
  "/dashboard/settings/vdd": [
    { label: "Settings", href: "/dashboard/settings" },
    { label: "VDD settings" },
  ],
  "/dashboard/account": [{ label: "My account" }],
};

function trailForDynamicPath(path: string): BreadcrumbItem[] | null {
  if (/^\/dashboard\/import-cases\/[^/]+$/.test(path)) {
    return [
      { label: "Classification workflow" },
      { label: "Import cases", href: "/dashboard/import-cases" },
      { label: "Case details" },
    ];
  }
  if (/^\/dashboard\/users\/[^/]+$/.test(path) && path !== "/dashboard/users/invite") {
    return [
      { label: "IAM" },
      { label: "User list", href: "/dashboard/users" },
      { label: "User details" },
    ];
  }
  if (/^\/dashboard\/my-shipments\/[^/]+$/.test(path)) {
    return [
      { label: "My shipments", href: "/dashboard/my-shipments" },
      { label: "Shipment" },
    ];
  }
  if (/^\/dashboard\/documents\/[^/]+$/.test(path)) {
    return [
      { label: "Classification workflow" },
      { label: "History", href: "/dashboard/history" },
      { label: "Document" },
    ];
  }
  return null;
}

/** Breadcrumbs after the Home item for the current dashboard path. */
export function buildDashboardBreadcrumbTrail(pathname: string): BreadcrumbItem[] {
  const path = normalizeDashboardPath(pathname);
  if (ROUTE_TRAILS[path]) return ROUTE_TRAILS[path];
  const dynamic = trailForDynamicPath(path);
  if (dynamic) return dynamic;

  const segments = path.replace(/^\/dashboard\/?/, "").split("/").filter(Boolean);
  if (segments.length === 0) return [{ label: "Dashboard" }];

  return segments.map((segment, index) => {
    const hrefPath = `/dashboard/${segments.slice(0, index + 1).join("/")}`;
    const isLast = index === segments.length - 1;
    const label = segment
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
    return isLast
      ? { label }
      : { label, href: hrefPath };
  });
}

export function mergeDashboardBreadcrumbs(
  pathname: string,
  tailOverride: BreadcrumbItem[] | null,
): BreadcrumbItem[] {
  const tail = tailOverride ?? buildDashboardBreadcrumbTrail(pathname);
  return [DASHBOARD_HOME_CRUMB, ...tail];
}