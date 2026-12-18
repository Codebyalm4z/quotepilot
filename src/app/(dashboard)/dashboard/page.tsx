import React from "react";
import Link from "next/link";
import {
  Package,
  Users,
  FileText,
  Clock,
  CheckCircle2,
  ShoppingCart,
  IndianRupee,
  ArrowUpRight,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";

const METRIC_CARDS = [
  { label: "Total Products", value: "0", icon: Package },
  { label: "Total Customers", value: "0", icon: Users },
  { label: "Total Quotations", value: "0", icon: FileText },
  { label: "Pending Quotations", value: "0", icon: Clock },
  { label: "Accepted Quotations", value: "0", icon: CheckCircle2 },
  { label: "Total Orders", value: "0", icon: ShoppingCart },
  { label: "Quotation Value", value: "INR 0", icon: IndianRupee },
];

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Overview of your wholesale catalogue, quotations, and order pipeline."
        actions={
          <Link
            href="/quotations"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 transition-colors"
          >
            <span>Create Quotation</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {METRIC_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">
                  {card.label}
                </p>
                <div className="rounded-lg bg-slate-100 p-2 text-slate-600">
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
                {card.value}
              </p>
            </div>
          );
        })}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Recent Activity
          </h2>
          <Link
            href="/quotations"
            className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
          >
            View quotations
          </Link>
        </div>

        <EmptyState
          icon={FileText}
          title="No activity recorded yet"
          description="Connect your Supabase database and complete business onboarding in Phase 2 to track real-time quotations, orders, and customer enquiries."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Link
                href="/products"
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Explore Products
              </Link>
              <Link
                href="/enquiries"
                className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                Try AI Enquiry
              </Link>
            </div>
          }
        />
      </section>
    </div>
  );
}
