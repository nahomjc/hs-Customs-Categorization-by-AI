import { AccessDenied } from "@/components/dashboard/AccessDenied";
import { RolesManager } from "@/components/dashboard/RolesManager";
import { DashCard, PageHeader } from "@/components/dashboard/ui";
import { enforcePage } from "@/lib/auth/guard";
import { listStoredRoles } from "@/lib/auth/access-roles-store";

export const dynamic = "force-dynamic";

export default async function RolesPage() {
  const gate = await enforcePage("roles.manage");
  if (!gate.ok) return <AccessDenied />;

  const tenantId = gate.access.tenantId;
  const listed = tenantId ? await listStoredRoles(tenantId) : { ready: false as const };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles"
        description="Choose which pages and actions each role can use."
      />
      {!listed.ready ? (
        <DashCard>
          <div className="px-6 py-10">
            <p className="font-semibold text-gray-900">Roles are not in the database yet</p>
            <p className="mt-2 max-w-xl text-sm text-gray-500">
              Run the access roles migration, then reload this page. Until then,
              people keep the access they already have.
            </p>
          </div>
        </DashCard>
      ) : (
        <RolesManager roles={listed.roles} />
      )}
    </div>
  );
}
