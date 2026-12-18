"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  FileText,
  Plus,
  Search,
  Eye,
  Download,
  ChevronLeft,
  ChevronRight,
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
  QUOTATION_STATUS_LABELS,
  QuotationDbStatus,
  QuotationRecord,
} from "@/types/domain";
import { formatInr } from "@/lib/quotations/calculations";
import { generateQuotationPdf } from "@/lib/quotations/pdf";
import { QuotationBuilderModal } from "./QuotationBuilderModal";
import { QuotationDetailModal } from "./QuotationDetailModal";

interface QuotationsClientProps {
  business: BusinessRecord;
  settings: BusinessSettingsRecord | null;
}

const PAGE_SIZE = 10;

export function QuotationsClient({
  business,
  settings,
}: QuotationsClientProps) {
  const { toast } = useToast();

  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | QuotationDbStatus>(
    "all"
  );
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingQuotation, setEditingQuotation] =
    useState<QuotationRecord | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);

  const loadQuotations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        search,
        status: statusFilter,
        dateFrom,
        dateTo,
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      const res = await fetch(`/api/quotations?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to load quotations.");
        return;
      }
      setQuotations(json.items ?? []);
      setTotalCount(json.totalCount ?? 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load quotations."
      );
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, dateFrom, dateTo, page]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        void loadQuotations();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadQuotations]);

  const handleQuickPdf = async (id: string) => {
    const res = await fetch(`/api/quotations/${id}`);
    const json = await res.json();
    if (!res.ok) {
      toast({
        title: "PDF error",
        description: json.error || "Could not load quotation.",
        variant: "error",
      });
      return;
    }
    await generateQuotationPdf(json as QuotationRecord);
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quotations"
        description="Build supplier-priced wholesale quotations with configurable GST and downloadable PDFs."
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingQuotation(null);
              setBuilderOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Quotation</span>
          </button>
        }
      />

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              ["all", "draft", "sent", "accepted", "rejected", "expired"] as const
            ).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  statusFilter === status
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {status === "all" ? "All" : QUOTATION_STATUS_LABELS[status]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label="Date from"
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              aria-label="Date to"
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search number or customer..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <TableSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadQuotations} />
      ) : quotations.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No quotations found"
          description="Create your first wholesale quotation using your product catalogue, customer discounts, and GST configuration."
          action={
            <button
              type="button"
              onClick={() => {
                setEditingQuotation(null);
                setBuilderOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Quotation</span>
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Quotation #</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Valid Until</th>
                  <th className="px-4 py-3 font-medium text-right">Grand Total</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {quotations.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      {q.quotation_number}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">
                        {q.customer_snapshot?.display_name || "Customer"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {q.customer_snapshot?.customer_code}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {q.quotation_date}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{q.valid_until}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatInr(q.grand_total)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={QUOTATION_STATUS_LABELS[q.status]} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingId(q.id)}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title="View quotation"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickPdf(q.id)}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                          title="Download PDF"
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
              {Math.min(page * PAGE_SIZE, totalCount)} of {totalCount} quotations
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

      {builderOpen && (
        <QuotationBuilderModal
          business={business}
          settings={settings}
          editingQuotation={editingQuotation}
          onClose={() => setBuilderOpen(false)}
          onSaved={() => {
            setBuilderOpen(false);
            loadQuotations();
          }}
        />
      )}

      {viewingId && (
        <QuotationDetailModal
          quotationId={viewingId}
          onClose={() => setViewingId(null)}
          onEditDraft={(q) => {
            setViewingId(null);
            setEditingQuotation(q);
            setBuilderOpen(true);
          }}
          onChanged={loadQuotations}
        />
      )}
    </div>
  );
}
