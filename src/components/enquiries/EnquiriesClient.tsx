"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Sparkles,
  Plus,
  Search,
  Eye,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type {
  BusinessRecord,
  BusinessSettingsRecord,
} from "@/lib/auth/workspace";
import {
  ENQUIRY_STATUS_LABELS,
  EnquiryRecord,
  EnquiryStatus,
  GeminiConfigStatus,
} from "@/lib/ai/types";
import {
  QuotationBuilderModal,
  QuotationPrefillData,
} from "@/components/quotations/QuotationBuilderModal";
import { NewEnquiryModal } from "./NewEnquiryModal";
import { EnquiryReviewModal } from "./EnquiryReviewModal";

interface EnquiriesClientProps {
  business: BusinessRecord;
  settings: BusinessSettingsRecord | null;
}

const PAGE_SIZE = 10;

export function EnquiriesClient({
  business,
  settings,
}: EnquiriesClientProps) {
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [gemini, setGemini] = useState<GeminiConfigStatus>({
    configured: false,
    model: "gemini-3.5-flash-lite",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | EnquiryStatus>("all");
  const [page, setPage] = useState(1);

  const [newOpen, setNewOpen] = useState(false);
  const [reviewing, setReviewing] = useState<EnquiryRecord | null>(null);
  const [quotationPrefill, setQuotationPrefill] =
    useState<QuotationPrefillData | null>(null);

  const loadEnquiries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        search,
        status: statusFilter,
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      const res = await fetch(`/api/enquiries?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to load enquiries.");
        return;
      }
      setEnquiries(json.items ?? []);
      setTotalCount(json.totalCount ?? 0);
      if (json.gemini) setGemini(json.gemini);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load enquiries."
      );
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        void loadEnquiries();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadEnquiries]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const formatCustomerName = (e: EnquiryRecord) => {
    if (!e.customer) return "Not linked";
    if (e.customer.company_name) return e.customer.company_name;
    const full = [e.customer.first_name, e.customer.last_name]
      .filter(Boolean)
      .join(" ")
      .trim();
    return full || e.customer.customer_code;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Enquiries"
        description="Paste customer WhatsApp or email messages to extract product requirements, match your catalogue, and prepare draft quotations."
        actions={
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Enquiry</span>
          </button>
        }
      />

      {!loading && !gemini.configured && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">Gemini API not configured</p>
            <p className="mt-0.5 text-amber-800">
              Add <code>GEMINI_API_KEY</code> and optional{" "}
              <code>GEMINI_MODEL</code> to <code>.env.local</code> on the server
              to enable live AI extraction. Enquiry history and manual review
              remain available.
            </p>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                "all",
                "needs_information",
                "ready_for_review",
                "converted",
                "failed",
              ] as const
            ).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === status
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {status === "all" ? "All" : ENQUIRY_STATUS_LABELS[status]}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search enquiry messages..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <TableSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadEnquiries} />
      ) : enquiries.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No enquiries processed yet"
          description="Paste a customer WhatsApp or email message to extract structured items, identify missing details, and match against your catalogue."
          action={
            <button
              type="button"
              onClick={() => setNewOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Enquiry</span>
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Enquiry Preview</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium text-right">Matched</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enquiries.map((e) => {
                  const matchedCount = (e.matched_products ?? []).filter(
                    (m) => Boolean(m.selected_product_id)
                  ).length;
                  return (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 max-w-xs">
                        <p className="truncate font-medium text-slate-900">
                          {e.original_message}
                        </p>
                        {e.quotation && (
                          <span className="font-mono text-[11px] text-emerald-700">
                            {e.quotation.quotation_number}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-600">
                        {e.source}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {formatCustomerName(e)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-900">
                        {matchedCount} / {(e.extracted_data?.items ?? []).length}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={ENQUIRY_STATUS_LABELS[e.processing_status]}
                        />
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {new Date(e.created_at).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setReviewing(e)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Review
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
            <span>
              Showing {(page - 1) * PAGE_SIZE + 1} to{" "}
              {Math.min(page * PAGE_SIZE, totalCount)} of {totalCount} enquiries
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

      {newOpen && (
        <NewEnquiryModal
          businessId={business.id}
          geminiConfigured={gemini.configured}
          onClose={() => setNewOpen(false)}
          onProcessed={(enquiry) => {
            setNewOpen(false);
            setReviewing(enquiry);
            void loadEnquiries();
          }}
        />
      )}

      {reviewing && (
        <EnquiryReviewModal
          enquiry={reviewing}
          onClose={() => setReviewing(null)}
          onUpdated={(next) => {
            setReviewing(next);
            void loadEnquiries();
          }}
          onDeleted={() => {
            setReviewing(null);
            void loadEnquiries();
          }}
          onPrepareQuotation={(prefill) => {
            setReviewing(null);
            setQuotationPrefill(prefill);
          }}
        />
      )}

      {quotationPrefill && (
        <QuotationBuilderModal
          business={business}
          settings={settings}
          editingQuotation={null}
          prefill={quotationPrefill}
          onClose={() => setQuotationPrefill(null)}
          onSaved={() => {
            setQuotationPrefill(null);
            void loadEnquiries();
          }}
        />
      )}
    </div>
  );
}
