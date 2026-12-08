"use client";

import { useCallback, useState, type ReactNode } from "react";
import { DashboardBreadcrumbProvider } from "@/components/dashboard/DashboardBreadcrumbContext";
import { DashboardContentHeader } from "@/components/dashboard/DashboardContentHeader";
import type { UserMenuUser } from "@/components/auth/UserMenu";

type DashboardShellProps = {
  user: UserMenuUser;
  isClient?: boolean;
  showMyShipmentsLink?: boolean;
  notificationSlot?: ReactNode;
  sidebar: ReactNode;
  mobileNav: ReactNode;
  children: ReactNode;
};

export function DashboardShell({
  user,
  isClient = false,
  showMyShipmentsLink = false,
  notificationSlot,
  sidebar,
  mobileNav,
  children,
}: DashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const onMenuClick = useCallback(() => {
    setSidebarOpen((open) => !open);
  }, []);

  return (
    <DashboardBreadcrumbProvider>
      <div className="flex min-h-[calc(100vh-0px)] w-full flex-col gap-4 lg:flex-row lg:items-start lg:gap-8">
        <div className={sidebarOpen ? "shrink-0" : "hidden shrink-0 lg:hidden"}>
          {sidebar}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <DashboardContentHeader
            user={user}
            isClient={isClient}
            showMyShipmentsLink={showMyShipmentsLink}
            notificationSlot={notificationSlot}
            onMenuClick={onMenuClick}
          />
          <div className="w-full flex-1 pb-2 pt-4 sm:pb-4 sm:pt-6">
            {mobileNav}
            <div className="min-w-0 w-full pb-[var(--dashboard-fab-bottom)]">{children}</div>
          </div>
        </div>
      </div>
    </DashboardBreadcrumbProvider>
  );
}