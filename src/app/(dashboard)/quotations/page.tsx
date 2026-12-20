import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { QuotationsClient } from "@/components/quotations/QuotationsClient";
import { TableSkeleton } from "@/components/ui/Skeleton";

async function QuotationsContent() {
  const workspace = await getAuthenticatedWorkspace();

  if (!workspace) {
    redirect("/login");
  }

  if (!workspace.business) {
    redirect("/onboarding");
  }

  return (
    <QuotationsClient
      business={workspace.business}
      settings={workspace.settings}
    />
  );
}

export default function QuotationsPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={5} />}>
      <QuotationsContent />
    </Suspense>
  );
}
