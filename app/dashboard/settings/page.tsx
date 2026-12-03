import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SettingsPageContent } from "@/components/dashboard/SettingsPageContent";
import {
  settingsTabDescription,
  type SettingsTabId,
} from "@/lib/settings/settings-tabs";
import { PageHeader } from "@/components/dashboard/ui";
import { loadAccessContext } from "@/lib/auth/access-context";
import { clampPreferencesForRole } from "@/lib/auth/settings-meta";
import { getUserPreferences } from "@/lib/settings/user-settings";
import { getDashboardUserDetail } from "@/lib/dashboard/users";
import { DEFAULT_TENANT_ID } from "@/lib/auth/constants";
import { getAuthUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{ tab?: string }>;
};

export default async function SettingsPage({ searchParams }: PageProps) {
  const user = await getAuthUser();

  if (!user?.id || !user.email) {
    return null;
  }

  const { tab: tabParam } = await searchParams;

  // VDD import moved out of Settings to its own page.
  if (tabParam === "vdd") redirect("/dashboard/vdd");

  const row = await getDashboardUserDetail(user.id);
  const profile = row ?? {
    email: user.email,
    fullName: user.name ?? null,
    role: "user",
    meta: {},
    tenantId: DEFAULT_TENANT_ID,
  };

  const access = await loadAccessContext();
  const role = access.legacyRole ?? profile.role ?? "user";
  const isAdmin = access.can("settings.channels.view");
  const allowedTabs: SettingsTabId[] = ["general"];
  if (access.can("settings.channels.view")) allowedTabs.push("channels");
  if (access.can("settings.import_taxes.view")) allowedTabs.push("import-taxes");
  if (access.can("settings.required_documents.view")) {
    allowedTabs.push("required-documents");
  }
  const activeTab = allowedTabs.includes(tabParam as SettingsTabId)
    ? (tabParam as SettingsTabId)
    : "general";
  const preferences = clampPreferencesForRole(
    await getUserPreferences(user.id),
    role,
  );

  return (
    <div className="w-full min-w-0 space-y-8">
      <PageHeader
        title="Settings"
        description={settingsTabDescription(activeTab, role)}
      />
      <Suspense
        fallback={<p className="text-sm text-slate-500">Loading settings…</p>}
      >
        <SettingsPageContent
          email={profile.email ?? user.email}
          fullName={profile.fullName}
          role={role}
          preferences={preferences}
          canManageScope={access.can("settings.document_scope")}
          isAdmin={isAdmin}
          allowedTabs={allowedTabs}
          canEditChannels={access.can("settings.channels.edit")}
          canEditImportTaxes={access.can("settings.import_taxes.edit")}
          canEditRequiredDocuments={access.can("settings.required_documents.edit")}
        />
      </Suspense>
    </div>
  );
}
