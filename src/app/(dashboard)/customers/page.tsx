import { redirect } from "next/navigation";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { CustomersClient } from "@/components/customers/CustomersClient";

export default async function CustomersPage() {
  const workspace = await getAuthenticatedWorkspace();

  if (!workspace) {
    redirect("/login");
  }

  if (!workspace.business) {
    redirect("/onboarding");
  }

  return <CustomersClient businessId={workspace.business.id} />;
}
