import { AccessDenied } from "@/components/dashboard/AccessDenied";
import { PageHeader } from "@/components/dashboard/ui";
import { enforcePage } from "@/lib/auth/guard";
import { getTenantId, listTenantUsers } from "@/lib/import-cases/queries";
import { CreateImportCaseForm } from "./CreateImportCaseForm";

export const dynamic = "force-dynamic";

export default async function NewImportCasePage() {
  const gate = await enforcePage("import_cases.edit", {
    clientTo: "/dashboard/my-shipments",
  });
  if (!gate.ok) return <AccessDenied />;

  const tenantId = getTenantId();
  let agents: Awaited<ReturnType<typeof listTenantUsers>> = [];

  try {
    agents = await listTenantUsers(tenantId);
  } catch {
    // DB not configured
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Create Import Case"
        description="Start a new import file for document preparation and customs classification assistance."
        breadcrumbs={[
          { label: "Import cases", href: "/dashboard/import-cases" },
          { label: "New" },
        ]}
      />
      <CreateImportCaseForm agents={agents} />
    </div>
  );
}
