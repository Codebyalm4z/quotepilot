import { redirect } from "next/navigation";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { EnquiriesClient } from "@/components/enquiries/EnquiriesClient";

export default async function EnquiriesPage() {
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
