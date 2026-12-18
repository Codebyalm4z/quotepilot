"use client";

import React, { useState } from "react";
import { FileText, Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";
import { QuotationStatus } from "@/types/domain";

const QUOTATION_TABS: ("All" | QuotationStatus)[] = [
  "All",
  "Draft",
  "Pending Approval",
  "Approved",
  "Sent",
  "Accepted",
  "Rejected",
  "Expired",
];

export default function QuotationsPage() {
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState<"All" | QuotationStatus>(
    "All"
  );

  const handleCreateQuotation = () => {
    toast({
      title: "Quotation Builder ready in Phase 5",
      description:
        "Wholesale pricing calculation, configurable GST, approval workflow, and jsPDF export will be built in Phase 5.",
      variant: "info",
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quotations"
        description="Create wholesale quotations with GST calculations, approvals, and PDF export."
        actions={
          <button
            type="button"
            onClick={handleCreateQuotation}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Quotation</span>
          </button>
        }
      />

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-3">
        {QUOTATION_TABS.map((status) => (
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
        icon={FileText}
        title={`No ${statusFilter === "All" ? "" : `${statusFilter} `}quotations yet`}
        description="Build supplier-priced wholesale quotations with transparent GST breakdowns and download professional PDFs."
        action={
          <button
            type="button"
            onClick={handleCreateQuotation}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Quotation</span>
          </button>
        }
      />
    </div>
  );
}
