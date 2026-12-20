import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { CustomersClient } from "@/components/customers/CustomersClient";
import { TableSkeleton } from "@/components/ui/Skeleton";

async function CustomersContent() {
  const workspace = await getAuthenticatedWorkspace();

  if (!workspace) {
    redirect("/login");
  }

  if (!workspace.business) {
    redirect("/onboarding");
  }

  return <CustomersClient businessId={workspace.business.id} />;
}

export default function CustomersPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={5} />}>
      <CustomersContent />
    </Suspense>
  );
}
