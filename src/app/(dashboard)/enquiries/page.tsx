import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { EnquiriesClient } from "@/components/enquiries/EnquiriesClient";
import { TableSkeleton } from "@/components/ui/Skeleton";

async function EnquiriesContent() {
  const workspace = await getAuthenticatedWorkspace();

  if (!workspace) {
    redirect("/login");
  }

  if (!workspace.business) {
    redirect("/onboarding");
  }

  return (
    <EnquiriesClient
      business={workspace.business}
      settings={workspace.settings}
    />
  );
}

export default function EnquiriesPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={5} />}>
      <EnquiriesContent />
    </Suspense>
  );
}
