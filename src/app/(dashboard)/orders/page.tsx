import { redirect } from "next/navigation";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { OrdersClient } from "@/components/orders/OrdersClient";

export default async function OrdersPage() {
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
