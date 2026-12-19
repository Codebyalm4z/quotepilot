import React, { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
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
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { createClient } from "@/lib/supabase/server";
import {
  ORDER_STATUS_LABELS,
  OrderDbStatus,
  QUOTATION_STATUS_LABELS,
  QuotationDbStatus,
} from "@/types/domain";
import { formatInr } from "@/lib/quotations/calculations";

async function DashboardData() {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) redirect("/login");
  if (!workspace.business) redirect("/onboarding");

  const businessId = workspace.business.id;
  const supabase = await createClient();

  const [
    { count: productsCount },
    { count: customersCount },
    { data: quotesData },
    { data: ordersData },
  ] = await Promise.all([
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId),
    supabase
      .from("customers")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId),
    supabase
      .from("quotations")
      .select(
        "id, quotation_number, quotation_date, status, grand_total, customer_snapshot"
      )
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("orders")
      .select(
        "id, order_number, order_date, status, grand_total, customer_snapshot"
      )
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const quotes = quotesData ?? [];
  const totalQuotes = quotes.length;
  const pendingQuotes = quotes.filter(
    (q) => q.status === "draft" || q.status === "sent"
  ).length;
  const acceptedQuotes = quotes.filter((q) => q.status === "accepted").length;
  const totalQuoteValue = quotes.reduce(
    (sum, q) => sum + Number(q.grand_total || 0),
    0
  );
  const recentQuotes = quotes.slice(0, 5);

  const orders = ordersData ?? [];
  const totalOrders = orders.length;
  const pendingOrders = orders.filter((o) => o.status === "pending").length;
  const processingOrders = orders.filter((o) => o.status === "processing").length;
  const deliveredOrders = orders.filter((o) => o.status === "delivered").length;
  const totalOrderValue = orders
    .filter((o) => o.status !== "cancelled")
    .reduce((sum, o) => sum + Number(o.grand_total || 0), 0);
  const recentOrders = orders.slice(0, 5);

  const metricCards = [
    { label: "Total Products", value: String(productsCount ?? 0), icon: Package },
    { label: "Total Customers", value: String(customersCount ?? 0), icon: Users },
    { label: "Total Quotations", value: String(totalQuotes), icon: FileText },
    { label: "Pending Quotations", value: String(pendingQuotes), icon: Clock },
    { label: "Accepted Quotations", value: String(acceptedQuotes), icon: CheckCircle2 },
    { label: "Quotation Value", value: formatInr(totalQuoteValue), icon: IndianRupee },
    { label: "Total Orders", value: String(totalOrders), icon: ShoppingCart },
    { label: "Order Value", value: formatInr(totalOrderValue), icon: IndianRupee },
  ];

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metricCards.map((card) => {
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

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Pending Orders</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">
            {pendingOrders}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Processing Orders</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">
            {processingOrders}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Delivered Orders</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">
            {deliveredOrders}
          </p>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Recent Quotations
            </h2>
            <Link
              href="/quotations"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              View all quotations
            </Link>
          </div>

          {recentQuotes.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No quotations created yet"
              description="Create your first wholesale quotation using your product catalogue and customer directory."
              action={
                <Link
                  href="/quotations"
                  className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  Create Quotation
                </Link>
              }
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Quotation #</th>
                    <th className="px-4 py-3 font-medium">Customer</th>
                    <th className="px-4 py-3 font-medium text-right">Total</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentQuotes.map((q) => (
                    <tr key={q.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                        {q.quotation_number}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {(q.customer_snapshot as { display_name?: string })
                          ?.display_name ?? "Customer"}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatInr(Number(q.grand_total))}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={
                            QUOTATION_STATUS_LABELS[q.status as QuotationDbStatus]
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Recent Orders
            </h2>
            <Link
              href="/orders"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              View all orders
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <EmptyState
              icon={ShoppingCart}
              title="No orders created yet"
              description="Convert an accepted quotation into an order or create a manual order."
              action={
                <Link
                  href="/orders"
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Open Orders
                </Link>
              }
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Order #</th>
                    <th className="px-4 py-3 font-medium">Customer</th>
                    <th className="px-4 py-3 font-medium text-right">Total</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                        {o.order_number}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {(o.customer_snapshot as { display_name?: string })
                          ?.display_name ?? "Customer"}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatInr(Number(o.grand_total))}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={ORDER_STATUS_LABELS[o.status as OrderDbStatus]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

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

      <Suspense fallback={<TableSkeleton rows={4} />}>
        <DashboardData />
      </Suspense>
    </div>
  );
}
