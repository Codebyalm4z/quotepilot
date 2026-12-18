import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { INDUSTRY_LABELS } from "@/types/domain";

async function AuthenticatedShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const workspace = await getAuthenticatedWorkspace();

  if (!workspace) {
    redirect("/login");
  }

  if (!workspace.business) {
    redirect("/onboarding");
  }

  return (
    <AppShell
      businessName={workspace.business.name}
      industryLabel={INDUSTRY_LABELS[workspace.business.industry]}
      userEmail={workspace.user.email}
    >
      {children}
    </AppShell>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading workspace...
        </div>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
