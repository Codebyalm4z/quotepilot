"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  X,
  AlertTriangle,
  CheckCircle2,
  FileText,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import {
  ENQUIRY_STATUS_LABELS,
  EnquiryRecord,
  ExtractedEnquiryData,
  MatchedEnquiryItem,
} from "@/lib/ai/types";
import { formatInr } from "@/lib/quotations/calculations";
import type { QuotationPrefillData } from "@/components/quotations/QuotationBuilderModal";

interface EnquiryReviewModalProps {
  enquiry: EnquiryRecord;
  onClose: () => void;
  onUpdated: (enquiry: EnquiryRecord) => void;
  onDeleted: () => void;
  onPrepareQuotation: (prefill: QuotationPrefillData) => void;
}

export function EnquiryReviewModal({
  enquiry,
  onClose,
  onUpdated,
  onDeleted,
  onPrepareQuotation,
}: EnquiryReviewModalProps) {
  const { toast } = useToast();
  const [extracted, setExtracted] = useState<ExtractedEnquiryData>(
    enquiry.extracted_data ?? {
      items: [],
      delivery_location: null,
      delivery_requirements: null,
      additional_instructions: null,
      redaction_applied: false,
    }
  );
  const [matched, setMatched] = useState<MatchedEnquiryItem[]>(
    enquiry.matched_products ?? []
  );
  const [busy, setBusy] = useState(false);

  const isConverted = enquiry.processing_status === "converted";

  const handleItemEdit = (
    itemId: string,
    field: "product_name" | "quantity" | "colour",
    value: string
  ) => {
    setExtracted((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== itemId) return item;
        if (field === "quantity") {
          const parsed = Number(value);
          return {
            ...item,
            quantity: Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : null,
            source: "user_edited",
          };
        }
        return {
          ...item,
          [field]: value,
          source: "user_edited",
        };
      }),
    }));
  };

  const handleSelectCandidate = (
    extractedItemId: string,
    productId: string,
    variantId: string | null
  ) => {
    setMatched((prev) =>
      prev.map((m) => {
        if (m.extracted_item_id !== extractedItemId) return m;
        const cand = m.candidates.find(
          (c) => c.product_id === productId && c.variant_id === variantId
        );
        if (!cand) {
          return {
            ...m,
            selected_product_id: null,
            selected_variant_id: null,
            verified_unit_price: null,
            match_status: "unmatched",
            user_selected: true,
          };
        }
        return {
          ...m,
          selected_product_id: cand.product_id,
          selected_variant_id: cand.variant_id,
          verified_unit_price: cand.resolved_unit_price ?? cand.variant_price ?? cand.base_wholesale_price,
          verified_moq: cand.moq,
          verified_stock: cand.variant_id !== null ? cand.variant_stock : cand.stock_quantity,
          verified_gst_rate: cand.gst_rate,
          verified_unit: cand.unit,
          match_status: cand.confidence,
          reason: cand.reason,
          user_selected: true,
        };
      })
    );
  };

  const handleSaveAndRematch = async (rematch: boolean) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/enquiries/${enquiry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          extracted_data: extracted,
          matched_products: matched,
          rematch,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({
          title: "Update failed",
          description: json.error || "Could not update enquiry.",
          variant: "error",
        });
        return;
      }
      const next = json as EnquiryRecord;
      setExtracted(next.extracted_data);
      setMatched(next.matched_products);
      onUpdated(next);
      toast({
        title: rematch ? "Catalogue re-matched" : "Review saved",
        description: rematch
          ? "Verified supplier matches and pricing tiers refreshed."
          : "Your changes have been saved.",
        variant: "success",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (
      !window.confirm("Delete this enquiry record? This action cannot be undone.")
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/enquiries/${enquiry.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        toast({
          title: "Delete failed",
          description: json.error || "Could not delete enquiry.",
          variant: "error",
        });
        return;
      }
      toast({
        title: "Enquiry deleted",
        description: "The enquiry has been removed.",
        variant: "success",
      });
      onDeleted();
    } finally {
      setBusy(false);
    }
  };

  const readyItems = matched.filter(
    (m) => Boolean(m.selected_product_id) && (m.quantity ?? 0) > 0
  );

  const handlePrepare = () => {
    const prefill: QuotationPrefillData = {
      enquiry_id: enquiry.id,
      customer_id: enquiry.customer_id,
      place_of_supply: extracted.delivery_location,
      notes: extracted.delivery_requirements || extracted.additional_instructions || null,
      items: readyItems.map((m) => ({
        product_id: m.selected_product_id!,
        variant_id: m.selected_variant_id,
        quantity: m.quantity!,
      })),
    };
    onPrepareQuotation(prefill);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              Enquiry Review
            </h2>
            <StatusBadge
              status={ENQUIRY_STATUS_LABELS[enquiry.processing_status]}
            />
            {enquiry.ai_model && (
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                {enquiry.ai_model}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
          {enquiry.error_message && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{enquiry.error_message}</span>
            </div>
          )}

          {isConverted && enquiry.quotation && (
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4" />
                Converted to quotation draft {enquiry.quotation.quotation_number}
              </span>
              <Link
                href="/quotations"
                className="font-semibold underline hover:text-emerald-900"
              >
                Open Quotations
              </Link>
            </div>
          )}

          {/* Original Message */}
          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <h3 className="font-semibold uppercase tracking-wider text-slate-500">
              Original Customer Enquiry ({enquiry.source})
            </h3>
            <p className="whitespace-pre-wrap text-sm text-slate-800 leading-relaxed">
              {enquiry.original_message}
            </p>
            {extracted.redaction_applied && (
              <p className="text-[11px] text-slate-500">
                Sensitive contact identifiers were redacted before sending to Gemini.
              </p>
            )}
          </section>

          {/* Missing Information */}
          {(enquiry.missing_information ?? []).length > 0 && (
            <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
              <h3 className="flex items-center gap-1.5 font-semibold text-amber-900">
                <AlertTriangle className="h-4 w-4" />
                Missing Information & Warnings
              </h3>
              <ul className="space-y-1 text-amber-900">
                {enquiry.missing_information.map((m, idx) => (
                  <li key={idx}>
                    • <strong className="uppercase">{m.severity}:</strong>{" "}
                    {m.message}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Extracted Items & Catalogue Matching */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold uppercase tracking-wider text-slate-500">
                Extracted Requirements & Database-Verified Matches ({extracted.items.length})
              </h3>
              {!isConverted && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSaveAndRematch(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Save & Re-match Catalogue
                </button>
              )}
            </div>

            {extracted.items.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-500">
                No structured items extracted. You can still create a quotation
                manually in the Quotations tab.
              </p>
            ) : (
              <div className="space-y-3">
                {extracted.items.map((item) => {
                  const match = matched.find(
                    (m) => m.extracted_item_id === item.id
                  );
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              item.source === "user_edited"
                                ? "bg-indigo-100 text-indigo-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {item.source === "user_edited"
                              ? "User-Edited"
                              : "AI-Extracted"}
                          </span>
                          {match && (
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                match.match_status === "exact"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : match.match_status === "possible"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              {match.match_status} match
                            </span>
                          )}
                        </div>
                        {match?.verified_unit_price !== null &&
                          match?.verified_unit_price !== undefined && (
                            <span className="rounded bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-semibold text-emerald-800">
                              DB-Verified Price:{" "}
                              {formatInr(match.verified_unit_price)} /{" "}
                              {match.verified_unit}
                            </span>
                          )}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                          <label className="block text-slate-500">
                            Product Requirement
                          </label>
                          <input
                            type="text"
                            disabled={isConverted}
                            value={item.product_name}
                            onChange={(e) =>
                              handleItemEdit(
                                item.id,
                                "product_name",
                                e.target.value
                              )
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 disabled:bg-slate-50"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-500">Quantity</label>
                          <input
                            type="number"
                            min="1"
                            disabled={isConverted}
                            value={item.quantity ?? ""}
                            onChange={(e) =>
                              handleItemEdit(item.id, "quantity", e.target.value)
                            }
                            placeholder="Missing"
                            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 disabled:bg-slate-50"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-500">Colour</label>
                          <input
                            type="text"
                            disabled={isConverted}
                            value={item.colour ?? ""}
                            onChange={(e) =>
                              handleItemEdit(item.id, "colour", e.target.value)
                            }
                            placeholder="Not specified"
                            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 disabled:bg-slate-50"
                          />
                        </div>
                      </div>

                      {match && (
                        <div className="rounded-lg bg-slate-50 p-3 space-y-2">
                          <p className="text-slate-600">{match.reason}</p>
                          {match.candidates.length > 0 && (
                            <select
                              disabled={isConverted}
                              value={
                                match.selected_product_id
                                  ? `${match.selected_product_id}::${match.selected_variant_id ?? ""}`
                                  : ""
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val) {
                                  handleSelectCandidate(item.id, "", null);
                                  return;
                                }
                                const [pid, vid] = val.split("::");
                                handleSelectCandidate(
                                  item.id,
                                  pid,
                                  vid || null
                                );
                              }}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 disabled:bg-slate-100"
                            >
                              <option value="">-- Unmatched / Skip --</option>
                              {match.candidates.map((c) => (
                                <option
                                  key={`${c.product_id}::${c.variant_id ?? ""}`}
                                  value={`${c.product_id}::${c.variant_id ?? ""}`}
                                >
                                  {c.product_name}
                                  {c.variant_name ? ` — ${c.variant_name}` : ""} (
                                  {c.variant_sku ?? c.sku}) • MOQ {c.moq} • Stock{" "}
                                  {c.variant_stock ?? c.stock_quantity} •{" "}
                                  {c.resolved_unit_price !== null
                                    ? formatInr(c.resolved_unit_price)
                                    : formatInr(c.variant_price ?? c.base_wholesale_price)}
                                </option>
                              ))}
                            </select>
                          )}

                          {match.moq_warning && (
                            <p className="text-amber-700 font-medium">
                              MOQ Warning: {match.moq_warning}
                            </p>
                          )}
                          {match.pricing_warning && (
                            <p className="text-amber-700 font-medium">
                              Pricing: {match.pricing_warning}
                            </p>
                          )}
                          {match.stock_warning && (
                            <p className="text-amber-700 font-medium">
                              Stock: {match.stock_warning}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-6 py-4">
          {!isConverted ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Enquiry
            </button>
          ) : (
            <div />
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            {!isConverted && (
              <button
                type="button"
                disabled={busy || readyItems.length === 0}
                onClick={handlePrepare}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5" />
                Prepare Quotation Draft ({readyItems.length})
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
