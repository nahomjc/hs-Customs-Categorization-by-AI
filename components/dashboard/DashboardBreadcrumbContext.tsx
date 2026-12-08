"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import type { BreadcrumbItem } from "@/components/dashboard/ui";
import { mergeDashboardBreadcrumbs } from "@/lib/dashboard-breadcrumbs";

type DashboardBreadcrumbContextValue = {
  items: BreadcrumbItem[];
  setTail: (items: BreadcrumbItem[] | null) => void;
};

const DashboardBreadcrumbContext = createContext<DashboardBreadcrumbContextValue | null>(
  null,
);

export function DashboardBreadcrumbProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [tail, setTailState] = useState<BreadcrumbItem[] | null>(null);

  useEffect(() => {
    setTailState(null);
  }, [pathname]);

  const setTail = useCallback((items: BreadcrumbItem[] | null) => {
    setTailState(items);
  }, []);

  const items = useMemo(
    () => mergeDashboardBreadcrumbs(pathname, tail),
    [pathname, tail],
  );

  const value = useMemo(() => ({ items, setTail }), [items, setTail]);

  return (
    <DashboardBreadcrumbContext.Provider value={value}>
      {children}
    </DashboardBreadcrumbContext.Provider>
  );
}

export function useDashboardBreadcrumbs() {
  const ctx = useContext(DashboardBreadcrumbContext);
  if (!ctx) {
    throw new Error("useDashboardBreadcrumbs must be used within DashboardBreadcrumbProvider");
  }
  return ctx;
}

/** Replace the auto trail (after Home) on pages with dynamic titles. */
export function DashboardBreadcrumbTail({ items }: { items: BreadcrumbItem[] }) {
  const { setTail } = useDashboardBreadcrumbs();

  const key = items.map((item) => `${item.label}:${item.href ?? ""}`).join("|");

  useEffect(() => {
    setTail(items);
    return () => setTail(null);
  }, [key, items, setTail]);

  return null;
}