import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { ProductsClient } from "@/components/products/ProductsClient";
import { TableSkeleton } from "@/components/ui/Skeleton";

async function ProductsContent() {
  const workspace = await getAuthenticatedWorkspace();

  if (!workspace) {
    redirect("/login");
  }

  if (!workspace.business) {
    redirect("/onboarding");
  }

  return (
    <ProductsClient
      businessId={workspace.business.id}
      defaultIndustry={workspace.business.industry}
    />
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={5} />}>
      <ProductsContent />
    </Suspense>
  );
}
