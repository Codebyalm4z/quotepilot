import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { OnboardingForm } from "@/components/onboarding/OnboardingForm";

async function OnboardingGate() {
  const workspace = await getAuthenticatedWorkspace();

  if (!workspace) {
    redirect("/login");
  }

  if (workspace.business) {
    redirect("/dashboard");
  }

  return <OnboardingForm defaultEmail={workspace.user.email ?? ""} />;
}

export default function OnboardingPage() {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
            QP
          </div>
          <span className="text-base font-semibold text-slate-900">
            QuotePilot
          </span>
        </div>

        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Set up your wholesale business
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure your company profile, GST details, and industry to launch
            your tenant-isolated workspace.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
              Loading account details...
            </div>
          }
        >
          <OnboardingGate />
        </Suspense>
      </div>
    </div>
  );
}
