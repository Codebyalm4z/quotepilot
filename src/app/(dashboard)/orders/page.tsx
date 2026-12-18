"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { OrderStatus } from "@/types/domain";

const ORDER_TABS: ("All" | OrderStatus)[] = [
  "All",
  "Pending",
  "Confirmed",
  "Processing",
  "Completed",
  "Cancelled",
];

export default function OrdersPage() {
  const [statusFilter, setStatusFilter] = useState<"All" | OrderStatus>("All");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders"
        description="Convert accepted quotations into orders and track fulfilment status."
      />

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-3">
        {ORDER_TABS.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              statusFilter === status
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      <EmptyState
        icon={ShoppingCart}
        title={`No ${statusFilter === "All" ? "" : `${statusFilter} `}orders yet`}
        description="Orders are created directly from accepted quotations. Once a quotation is accepted, convert it into an order in one click."
        action={
          <Link
            href="/quotations"
            className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Go to Quotations
          </Link>
        }
      />
    </div>
  );
}
