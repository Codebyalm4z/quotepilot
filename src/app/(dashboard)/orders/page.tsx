import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { OrdersClient } from "@/components/orders/OrdersClient";
import { TableSkeleton } from "@/components/ui/Skeleton";

async function OrdersContent() {
  const workspace = await getAuthenticatedWorkspace();

  if (!workspace) {
    redirect("/login");
  }

  if (!workspace.business) {
    redirect("/onboarding");
  }

  return (
    <OrdersClient
      business={workspace.business}
      settings={workspace.settings}
    />
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={5} />}>
      <OrdersContent />
    </Suspense>
  );
}
