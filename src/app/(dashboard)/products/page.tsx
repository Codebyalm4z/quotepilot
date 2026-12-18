import { redirect } from "next/navigation";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { ProductsClient } from "@/components/products/ProductsClient";

export default async function ProductsPage() {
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
