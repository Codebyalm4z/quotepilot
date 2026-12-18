import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { SettingsForm } from "@/components/settings/SettingsForm";

export default async function SettingsPage() {
  const workspace = await getAuthenticatedWorkspace();

  if (!workspace) {
    redirect("/login");
  }

  if (!workspace.business) {
    redirect("/onboarding");
  }

  const canEdit = workspace.role === "owner" || workspace.role === "admin";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Configure your business profile, GST rules, bank details, and quotation defaults."
      />
      <SettingsForm
        business={workspace.business}
        settings={workspace.settings}
        canEdit={canEdit}
      />
    </div>
  );
}
