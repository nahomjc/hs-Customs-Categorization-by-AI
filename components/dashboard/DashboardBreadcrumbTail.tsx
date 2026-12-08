"use client";

import { DashboardBreadcrumbTail as BreadcrumbTail } from "@/components/dashboard/DashboardBreadcrumbContext";
import type { BreadcrumbItem } from "@/components/dashboard/ui";

export function DashboardPageBreadcrumbTail({ items }: { items: BreadcrumbItem[] }) {
  return <BreadcrumbTail items={items} />;
}