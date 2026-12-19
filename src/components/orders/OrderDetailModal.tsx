"use client";

import React, { useEffect, useState } from "react";
import { X, Download, Clock, Save } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import {
  ORDER_PRIORITY_LABELS,
  ORDER_STATUS_LABELS,
  OrderDbStatus,
  OrderPriority,
  OrderRecord,
} from "@/types/domain";
import { formatInr } from "@/lib/orders/calculations";
import {
  canEditOrderOperationalDetails,
  getAllowedNextOrderStatuses,
} from "@/lib/orders/validation";
import { generateOrderPdf } from "@/lib/orders/pdf";

interface OrderDetailModalProps {
  orderId: string;
  onClose: () => void;
  onChanged: () => void;
}

export function OrderDetailModal({
  orderId,
  onClose,
  onChanged,
}: OrderDetailModalProps) {
  const { toast } = useToast();
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [expectedDelivery, setExpectedDelivery] = useState("");
  const [actualDelivery, setActualDelivery] = useState("");
  const [priority, setPriority] = useState<OrderPriority>("normal");
  const [notes, setNotes] = useState("");
  const [internalNotes, setInternalNotes] = useState("");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      const res = await fetch(`/api/orders/${orderId}`);
      const json = await res.json();
      if (active && res.ok) {
        const o = json as OrderRecord;
        setOrder(o);
        setExpectedDelivery(o.expected_delivery_date ?? "");
        setActualDelivery(o.actual_delivery_date ?? "");
        setPriority(o.priority);
        setNotes(o.notes ?? "");
        setInternalNotes(o.internal_notes ?? "");
      }
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [orderId]);

  const handleSaveDetails = async () => {
    if (!order) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expected_delivery_date: expectedDelivery || null,
          actual_delivery_date: actualDelivery || null,
          priority,
          notes: notes.trim() || null,
          internal_notes: internalNotes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({
          title: "Update failed",
          description: json.error || "Could not update order.",
          variant: "error",
        });
        return;
      }
      setOrder(json as OrderRecord);
      toast({
        title: "Order updated",
        description: "Order details saved.",
        variant: "success",
      });
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (nextStatus: OrderDbStatus) => {
    if (!order) return;
    if (
      nextStatus === "cancelled" &&
      !window.confirm(`Cancel order ${order.order_number}? Cancelled orders become read-only.`)
    ) {
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({
          title: "Status update failed",
          description: json.error || "Could not update order status.",
          variant: "error",
        });
        return;
      }
      setOrder(json as OrderRecord);
      toast({
        title: "Status updated",
        description: `Order marked as ${ORDER_STATUS_LABELS[nextStatus]}.`,
        variant: "success",
      });
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!order) return;
    await generateOrderPdf(order);
    toast({
      title: "PDF downloaded",
      description: `${order.order_number}.pdf generated from saved snapshots.`,
      variant: "success",
    });
  };

  const canEdit = order ? canEditOrderOperationalDetails(order.status) : false;
  const nextStatuses = order ? getAllowedNextOrderStatuses(order.status) : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              {order ? order.order_number : "Order Details"}
            </h2>
            {order && (
              <>
                <StatusBadge status={ORDER_STATUS_LABELS[order.status]} />
                <StatusBadge status={ORDER_PRIORITY_LABELS[order.priority]} />
              </>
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
          {loading || !order ? (
            <p className="text-sm text-slate-500">Loading order details...</p>
          ) : (
            <>
              {/* Snapshots */}
              <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
                <div>
                  <p className="text-slate-500">Customer (Snapshot)</p>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {order.customer_snapshot.display_name}
                  </p>
                  <p className="text-slate-600">
                    {order.customer_snapshot.phone}
                  </p>
                  {order.customer_snapshot.gstin && (
                    <p className="font-mono text-slate-500">
                      GSTIN: {order.customer_snapshot.gstin}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-slate-500">Order Date / Source</p>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {order.order_date}
                  </p>
                  <p className="text-slate-600">
                    {order.quotation?.quotation_number
                      ? `From ${order.quotation.quotation_number}`
                      : "Manual Order"}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Supply & Payment</p>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {order.place_of_supply || "Not specified"} (
                    {order.tax_mode === "cgst_sgst" ? "CGST + SGST" : "IGST"})
                  </p>
                  <p className="text-slate-600">
                    {order.payment_terms_snapshot || "-"}
                  </p>
                </div>
              </div>

              {/* Line Items */}
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">Product</th>
                      <th className="px-3 py-2 font-medium">SKU</th>
                      <th className="px-3 py-2 font-medium text-right">Qty</th>
                      <th className="px-3 py-2 font-medium text-right">Rate</th>
                      <th className="px-3 py-2 font-medium text-right">GST</th>
                      <th className="px-3 py-2 font-medium text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(order.items ?? []).map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-900">
                            {item.product_name_snapshot}
                          </p>
                          {item.variant_snapshot && (
                            <p className="text-[11px] text-slate-500">
                              {item.variant_snapshot}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-600">
                          {item.product_sku_snapshot}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {item.quantity} {item.unit_snapshot}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {formatInr(item.unit_price)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {item.gst_rate}%
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-900">
                          {formatInr(item.line_total)}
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
                    <span className="text-slate-600">Taxable Amount</span>
                    <span>{formatInr(order.taxable_amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Tax</span>
                    <span>{formatInr(order.total_tax)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Shipping</span>
                    <span>{formatInr(order.shipping_charges)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-semibold text-slate-900">
                    <span>Grand Total</span>
                    <span>{formatInr(order.grand_total)}</span>
                  </div>
                </div>
              </div>

              {/* Operational Details Editor */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold uppercase tracking-wider text-slate-500">
                    Delivery & Operational Details
                  </h3>
                  {!canEdit && (
                    <span className="text-[11px] text-slate-500">
                      Read-only in {order.status} status
                    </span>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block font-medium text-slate-700">
                      Expected Delivery
                    </label>
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={expectedDelivery}
                      onChange={(e) => setExpectedDelivery(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700">
                      Actual Delivery
                    </label>
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={actualDelivery}
                      onChange={(e) => setActualDelivery(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700">
                      Priority
                    </label>
                    <select
                      disabled={!canEdit}
                      value={priority}
                      onChange={(e) =>
                        setPriority(e.target.value as OrderPriority)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 disabled:bg-slate-50"
                    >
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-medium text-slate-700">
                      Customer-Facing Notes
                    </label>
                    <textarea
                      rows={2}
                      disabled={!canEdit}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 p-2 disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700">
                      Internal Notes (Not in PDF)
                    </label>
                    <textarea
                      rows={2}
                      disabled={!canEdit}
                      value={internalNotes}
                      onChange={(e) => setInternalNotes(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 p-2 disabled:bg-slate-50"
                    />
                  </div>
                </div>

                {canEdit && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSaveDetails}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Operational Details
                    </button>
                  </div>
                )}
              </div>

              {/* Status Timeline */}
              {(order.status_history ?? []).length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Clock className="h-3.5 w-3.5" />
                    <span className="font-semibold uppercase tracking-wider">
                      Status Timeline
                    </span>
                  </div>
                  <ul className="space-y-1.5">
                    {(order.status_history ?? []).map((h) => (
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

        {/* Footer Actions */}
        {order && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-6 py-4">
            <div className="flex flex-wrap items-center gap-2">
              {nextStatuses.map((nextStatus) => (
                <button
                  key={nextStatus}
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatusChange(nextStatus)}
                  className={
                    nextStatus === "cancelled"
                      ? "rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100"
                      : "rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                  }
                >
                  Mark {ORDER_STATUS_LABELS[nextStatus]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Download className="h-3.5 w-3.5" />
              Download Order PDF
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
