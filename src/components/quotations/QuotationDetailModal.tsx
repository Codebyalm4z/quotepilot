"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Download,
  Edit2,
  Copy,
  Trash2,
  Send,
  CheckCircle2,
  XCircle,
  Clock,
  ShoppingCart,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import {
  QUOTATION_STATUS_LABELS,
  QuotationDbStatus,
  QuotationRecord,
} from "@/types/domain";
import { formatInr, isQuotationExpired } from "@/lib/quotations/calculations";
import { generateQuotationPdf } from "@/lib/quotations/pdf";
import { ConvertQuotationModal } from "@/components/orders/ConvertQuotationModal";

interface QuotationDetailModalProps {
  quotationId: string;
  onClose: () => void;
  onEditDraft: (quotation: QuotationRecord) => void;
  onChanged: () => void;
}

export function QuotationDetailModal({
  quotationId,
  onClose,
  onEditDraft,
  onChanged,
}: QuotationDetailModalProps) {
  const { toast } = useToast();
  const [quotation, setQuotation] = useState<QuotationRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      const res = await fetch(`/api/quotations/${quotationId}`);
      const json = await res.json();
      if (active) {
        if (res.ok) setQuotation(json as QuotationRecord);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [quotationId]);

  const handleStatusChange = async (nextStatus: QuotationDbStatus) => {
    if (!quotation) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/quotations/${quotation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({
          title: "Status update failed",
          description: json.error || "Could not update status.",
          variant: "error",
        });
        return;
      }
      toast({
        title: "Status updated",
        description: `Quotation marked as ${QUOTATION_STATUS_LABELS[nextStatus]}.`,
        variant: "success",
      });
      onChanged();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async () => {
    if (!quotation) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/quotations/${quotation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "duplicate" }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({
          title: "Duplicate failed",
          description: json.error || "Could not duplicate quotation.",
          variant: "error",
        });
        return;
      }
      toast({
        title: "Quotation duplicated",
        description: `Created new draft ${json.quotation_number}.`,
        variant: "success",
      });
      onChanged();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!quotation) return;
    if (
      !window.confirm(
        `Delete draft quotation ${quotation.quotation_number}? This cannot be undone.`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/quotations/${quotation.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        toast({
          title: "Delete failed",
          description: json.error || "Could not delete draft.",
          variant: "error",
        });
        return;
      }
      toast({
        title: "Draft deleted",
        description: `${quotation.quotation_number} has been deleted.`,
        variant: "success",
      });
      onChanged();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!quotation) return;
    await generateQuotationPdf(quotation);
    toast({
      title: "PDF downloaded",
      description: `${quotation.quotation_number}.pdf generated from saved snapshots.`,
      variant: "success",
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              {quotation ? quotation.quotation_number : "Quotation Details"}
            </h2>
            {quotation && (
              <StatusBadge status={QUOTATION_STATUS_LABELS[quotation.status]} />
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
          {loading || !quotation ? (
            <p className="text-sm text-slate-500">Loading quotation details...</p>
          ) : (
            <>
              {isQuotationExpired(quotation.valid_until, quotation.status) &&
                quotation.status === "sent" && (
                  <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-amber-800">
                    <span>
                      Validity date ({quotation.valid_until}) has passed.
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStatusChange("expired")}
                      className="rounded bg-amber-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-800"
                    >
                      Mark Expired
                    </button>
                  </div>
                )}

              {/* Snapshots */}
              <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
                <div>
                  <p className="text-slate-500">Customer (Snapshot)</p>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {quotation.customer_snapshot.display_name}
                  </p>
                  <p className="text-slate-600">
                    {quotation.customer_snapshot.phone}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Quotation Date / Valid Until</p>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {quotation.quotation_date} to {quotation.valid_until}
                  </p>
                  <p className="text-slate-600">
                    {quotation.payment_terms_snapshot || "-"}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Place of Supply / GST Mode</p>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {quotation.place_of_supply || "Not specified"} (
                    {quotation.tax_mode === "cgst_sgst" ? "CGST + SGST" : "IGST"})
                  </p>
                </div>
              </div>

              {/* Items */}
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">Product</th>
                      <th className="px-3 py-2 font-medium">SKU</th>
                      <th className="px-3 py-2 font-medium text-right">Qty</th>
                      <th className="px-3 py-2 font-medium text-right">Rate</th>
                      <th className="px-3 py-2 font-medium text-right">Disc</th>
                      <th className="px-3 py-2 font-medium text-right">GST</th>
                      <th className="px-3 py-2 font-medium text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(quotation.items ?? []).map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-900">
                            {item.product_name_snapshot}
                          </p>
                          {item.variant_description_snapshot && (
                            <p className="text-[11px] text-slate-500">
                              {item.variant_description_snapshot}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-600">
                          {item.sku_snapshot}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {item.quantity} {item.unit_snapshot}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {formatInr(item.unit_price)}
                          {item.is_price_overridden && (
                            <span className="block text-[10px] text-amber-700">
                              Overridden
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {item.item_discount_percentage}%
                        </td>
                        <td className="px-3 py-2 text-right">{item.gst_rate}%</td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-900">
                          {formatInr(item.total_amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="flex justify-end">
                <div className="w-72 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Subtotal</span>
                    <span>{formatInr(quotation.subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Taxable Amount</span>
                    <span>{formatInr(quotation.taxable_amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Tax</span>
                    <span>{formatInr(quotation.total_tax)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Shipping</span>
                    <span>{formatInr(quotation.shipping_charges)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-semibold text-slate-900">
                    <span>Grand Total</span>
                    <span>{formatInr(quotation.grand_total)}</span>
                  </div>
                </div>
              </div>

              {/* Status History */}
              {(quotation.status_history ?? []).length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Clock className="h-3.5 w-3.5" />
                    <span className="font-semibold uppercase tracking-wider">
                      Status History
                    </span>
                  </div>
                  <ul className="space-y-1.5">
                    {(quotation.status_history ?? []).map((h) => (
                      <li
                        key={h.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2"
                      >
                        <span className="text-slate-700">
                          {h.note ||
                            `${h.from_status ?? "new"} -> ${h.to_status}`}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(h.created_at).toLocaleString("en-IN")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>

        {/* Actions Footer */}
        {quotation && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-6 py-4">
            <div className="flex flex-wrap items-center gap-2">
              {quotation.status === "draft" && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDelete}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Draft
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onEditDraft(quotation)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    Edit Draft
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleStatusChange("sent")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-medium text-white hover:bg-sky-700"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Mark Sent
                  </button>
                </>
              )}

              {quotation.status === "sent" && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleStatusChange("accepted")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Accepted
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleStatusChange("rejected")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Mark Rejected
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {quotation.status === "accepted" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConvertOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <ShoppingCart className="h-3.5 w-3.5" />
                  Create Order
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleDuplicate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
                Duplicate
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Download className="h-3.5 w-3.5" />
                Download PDF
              </button>
            </div>
          </div>
        )}
      </div>
      {convertOpen && quotation && (
        <ConvertQuotationModal
          quotation={quotation}
          onClose={() => setConvertOpen(false)}
          onConverted={() => {
            onChanged();
            onClose();
          }}
        />
      )}
    </div>
  );
}
