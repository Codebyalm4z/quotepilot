import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { TableSkeleton } from "@/components/ui/Skeleton";

async function SettingsContent() {
  const workspace = await getAuthenticatedWorkspace();

  if (!workspace) {
    redirect("/login");
  }

  if (!workspace.business) {
    redirect("/onboarding");
  }

  const canEdit = workspace.role === "owner" || workspace.role === "admin";

  return (
    <SettingsForm
      business={workspace.business}
      settings={workspace.settings}
      canEdit={canEdit}
    />
  );
}

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Configure your business profile, GST rules, bank details, and quotation defaults."
      />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}
