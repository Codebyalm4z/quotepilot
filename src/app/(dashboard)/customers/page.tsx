"use client";

import React, { useState } from "react";
import { Users, Plus, Search } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";

export default function CustomersPage() {
  const { toast } = useToast();
  const [search, setSearch] = useState("");

  const handleAddCustomer = () => {
    toast({
      title: "Customer directory ready in Phase 4",
      description:
        "Customer CRUD, GSTIN, billing/shipping addresses, and discount tiers will be wired in Phase 4.",
      variant: "info",
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        description="Manage wholesale buyers, GSTIN details, billing & shipping addresses, and quotation history."
        actions={
          <button
            type="button"
            onClick={handleAddCustomer}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Customer</span>
          </button>
        }
      />

      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, contact person, or GSTIN..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      <EmptyState
        icon={Users}
        title="No customers added yet"
        description="Add your wholesale buyers with their GSTIN, billing and shipping addresses, and customer-specific discount agreements."
        action={
          <button
            type="button"
            onClick={handleAddCustomer}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add First Customer</span>
          </button>
        }
      />
    </div>
  );
}
