"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ShoppingCart,
  Plus,
  Search,
  Eye,
  Download,
  ChevronLeft,
  ChevronRight,
  Clock,
  Truck,
  CheckCircle2,
  IndianRupee,
  PackageCheck,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import type {
  BusinessRecord,
  BusinessSettingsRecord,
} from "@/lib/auth/workspace";
import {
  ORDER_PRIORITY_LABELS,
  ORDER_STATUS_LABELS,
  OrderDbStatus,
  OrderPriority,
  OrderRecord,
} from "@/types/domain";
import { formatInr } from "@/lib/orders/calculations";
import { generateOrderPdf } from "@/lib/orders/pdf";
import { OrderDetailModal } from "./OrderDetailModal";
import { ManualOrderModal } from "./ManualOrderModal";

interface OrdersClientProps {
  business: BusinessRecord;
  settings: BusinessSettingsRecord | null;
}

interface OrderSummary {
  totalOrders: number;
  pendingOrders: number;
  processingOrders: number;
  dispatchedOrders: number;
  deliveredOrders: number;
  totalOrderValue: number;
}

const PAGE_SIZE = 10;

export function OrdersClient({ business, settings }: OrdersClientProps) {
  const { toast } = useToast();

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [summary, setSummary] = useState<OrderSummary>({
    totalOrders: 0,
    pendingOrders: 0,
    processingOrders: 0,
    dispatchedOrders: 0,
    deliveredOrders: 0,
    totalOrderValue: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | OrderDbStatus>("all");
  const [priorityFilter, setPriorityFilter] = useState<"all" | OrderPriority>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest" | "highest_value">(
    "newest"
  );
  const [page, setPage] = useState(1);

  const [viewingId, setViewingId] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        search,
        status: statusFilter,
        priority: priorityFilter,
        dateFrom,
        dateTo,
        sort,
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      const res = await fetch(`/api/orders?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to load orders.");
        return;
      }
      setOrders(json.items ?? []);
      setTotalCount(json.totalCount ?? 0);
      if (json.summary) setSummary(json.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, priorityFilter, dateFrom, dateTo, sort, page]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        void loadOrders();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadOrders]);

  const handleQuickPdf = async (id: string) => {
    const res = await fetch(`/api/orders/${id}`);
    const json = await res.json();
    if (!res.ok) {
      toast({
        title: "PDF error",
        description: json.error || "Could not load order.",
        variant: "error",
      });
      return;
    }
    await generateOrderPdf(json as OrderRecord);
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const summaryCards = [
    { label: "Total Orders", value: String(summary.totalOrders), icon: ShoppingCart },
    { label: "Pending Orders", value: String(summary.pendingOrders), icon: Clock },
    { label: "Processing Orders", value: String(summary.processingOrders), icon: PackageCheck },
    { label: "Dispatched Orders", value: String(summary.dispatchedOrders), icon: Truck },
    { label: "Delivered Orders", value: String(summary.deliveredOrders), icon: CheckCircle2 },
    { label: "Total Order Value", value: formatInr(summary.totalOrderValue), icon: IndianRupee },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders"
        description="Manage wholesale orders converted from accepted quotations or created manually."
        actions={
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Manual Order</span>
          </button>
        }
      />

      {/* Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">
                  {card.label}
                </p>
                <div className="rounded-lg bg-slate-100 p-2 text-slate-600">
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-xl font-semibold text-slate-900">
                {card.value}
              </p>
            </div>
          );
        })}
      </section>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                "all",
                "pending",
                "confirmed",
                "processing",
                "dispatched",
                "delivered",
                "cancelled",
              ] as const
            ).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setPage(1);
                }}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                  statusFilter === status
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {status === "all" ? "All" : ORDER_STATUS_LABELS[status]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value as "all" | OrderPriority);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Priorities</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>

            <select
              value={sort}
              onChange={(e) => {
                setSort(
                  e.target.value as "newest" | "oldest" | "highest_value"
                );
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="highest_value">Highest Value</option>
            </select>

            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label="Order date from"
              className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              aria-label="Order date to"
              className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
            />

            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search order # or customer..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <TableSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadOrders} />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="No orders found"
          description="Convert an accepted quotation into an order or create a manual wholesale order."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Link
                href="/quotations"
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Go to Quotations
              </Link>
              <button
                type="button"
                onClick={() => setManualOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Manual Order</span>
              </button>
            </div>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Order #</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Order Date</th>
                  <th className="px-4 py-3 font-medium">Expected Delivery</th>
                  <th className="px-4 py-3 font-medium text-right">Items</th>
                  <th className="px-4 py-3 font-medium text-right">Total Amount</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <span className="font-mono font-semibold text-slate-900">
                        {o.order_number}
                      </span>
                      {o.quotation?.quotation_number && (
                        <span className="block text-[11px] text-slate-400">
                          {o.quotation.quotation_number}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">
                        {o.customer_snapshot?.display_name || "Customer"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {o.customer_snapshot?.customer_code}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{o.order_date}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {o.expected_delivery_date || "-"}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {o.items?.length ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatInr(o.grand_total)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={ORDER_PRIORITY_LABELS[o.priority]} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={ORDER_STATUS_LABELS[o.status]} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingId(o.id)}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title="View order"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickPdf(o.id)}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                          title="Download Order PDF"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
            <span>
              Showing {(page - 1) * PAGE_SIZE + 1} to{" "}
              {Math.min(page * PAGE_SIZE, totalCount)} of {totalCount} orders
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <span className="px-2">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {viewingId && (
        <OrderDetailModal
          orderId={viewingId}
          onClose={() => setViewingId(null)}
          onChanged={loadOrders}
        />
      )}

      {manualOpen && (
        <ManualOrderModal
          business={business}
          settings={settings}
          onClose={() => setManualOpen(false)}
          onCreated={() => {
            setManualOpen(false);
            loadOrders();
          }}
        />
      )}
    </div>
  );
}
