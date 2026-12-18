import { redirect } from "next/navigation";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { QuotationsClient } from "@/components/quotations/QuotationsClient";

export default async function QuotationsPage() {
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
