"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { X, ShoppingCart } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { OrderPriority, QuotationRecord } from "@/types/domain";
import { formatInr } from "@/lib/orders/calculations";

interface ConvertQuotationModalProps {
  quotation: QuotationRecord;
  onClose: () => void;
  onConverted?: (orderId: string) => void;
}

export function ConvertQuotationModal({
  quotation,
  onClose,
  onConverted,
}: ConvertQuotationModalProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");
  const [priority, setPriority] = useState<OrderPriority>("normal");
  const [notes, setNotes] = useState(quotation.notes ?? "");
  const [internalNotes, setInternalNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/quotations/${quotation.id}/convert-to-order`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expected_delivery_date: expectedDeliveryDate || null,
            priority,
            notes: notes.trim() || null,
            internal_notes: internalNotes.trim() || null,
          }),
        }
      );

      const json = await res.json();
      if (!res.ok) {
        toast({
          title: "Conversion failed",
          description: json.error || "Could not convert quotation to order.",
          variant: "error",
        });
        return;
      }

      if (json.alreadyExisted) {
        toast({
          title: "Existing order opened",
          description: `Quotation ${quotation.quotation_number} was already converted to ${json.order.order_number}.`,
          variant: "info",
        });
      } else {
        toast({
          title: "Order created",
          description: `${json.order.order_number} created from ${quotation.quotation_number}.`,
          variant: "success",
        });
      }

      if (onConverted) {
        onConverted(json.order.id);
      } else {
        router.push("/orders");
        router.refresh();
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Convert Quotation to Order
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
            <div>
              <p className="text-slate-500">Quotation</p>
              <p className="mt-0.5 font-mono font-semibold text-slate-900">
                {quotation.quotation_number}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Customer</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {quotation.customer_snapshot.display_name}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Grand Total</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {formatInr(quotation.grand_total)}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Product</th>
                  <th className="px-3 py-2 font-medium text-right">Qty</th>
                  <th className="px-3 py-2 font-medium text-right">Rate</th>
                  <th className="px-3 py-2 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(quotation.items ?? []).map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {item.product_name_snapshot}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {item.quantity} {item.unit_snapshot}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {formatInr(item.unit_price)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatInr(item.total_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-slate-700">
                Expected Delivery Date
              </label>
              <input
                type="date"
                value={expectedDeliveryDate}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as OrderPriority)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700">
              Customer-Facing Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2.5"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700">
              Internal Notes (Hidden from Customer PDF)
            </label>
            <textarea
              rows={2}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Warehouse packing instructions or dispatch notes..."
              className="mt-1 w-full rounded-lg border border-slate-300 p-2.5"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-5 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? "Creating Order..." : "Confirm Order Creation"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
