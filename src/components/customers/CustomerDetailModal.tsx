"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { X, Edit2, Trash2, FileText, ShoppingCart, Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  CustomerActivityRecord,
  CustomerRecord,
  ORDER_STATUS_LABELS,
  OrderRecord,
} from "@/types/domain";
import { getCustomerActivity } from "@/lib/customers/service";
import { getOrdersByCustomerId } from "@/lib/orders/service";
import { formatInr } from "@/lib/orders/calculations";
import {
  formatPaymentTerms,
  getCustomerDisplayName,
} from "@/lib/customers/validation";

interface CustomerDetailModalProps {
  businessId: string;
  customer: CustomerRecord;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

function formatAddress(lines: (string | null | undefined)[]): string {
  const parts = lines.map((l) => l?.trim()).filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "Not provided";
}

export function CustomerDetailModal({
  businessId,
  customer,
  onClose,
  onEdit,
  onDelete,
}: CustomerDetailModalProps) {
  const [activity, setActivity] = useState<CustomerActivityRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      const supabase = createClient();
      const [actRes, ordRes] = await Promise.all([
        getCustomerActivity(supabase, businessId, customer.id),
        getOrdersByCustomerId(supabase, businessId, customer.id),
      ]);
      if (active) {
        setActivity(actRes.data ?? []);
        setOrders(ordRes.data ?? []);
        setLoadingActivity(false);
      }
    });
    return () => {
      active = false;
    };
  }, [businessId, customer.id]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {getCustomerDisplayName(customer)}
              </h2>
              <p className="font-mono text-xs text-slate-500">
                {customer.customer_code}
              </p>
            </div>
            <StatusBadge
              status={customer.status === "active" ? "Approved" : "Expired"}
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Profile & Tax */}
          <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 text-xs">
            <div>
              <p className="text-slate-500">Customer Type</p>
              <p className="mt-0.5 font-medium capitalize text-slate-900">
                {customer.customer_type}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Contact Person</p>
              <p className="mt-0.5 font-medium text-slate-900">
                {customer.contact_person ||
                  [customer.first_name, customer.last_name]
                    .filter(Boolean)
                    .join(" ") ||
                  "-"}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Mobile</p>
              <p className="mt-0.5 font-medium text-slate-900">
                {customer.phone}
                {customer.alternate_phone ? ` / ${customer.alternate_phone}` : ""}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Email</p>
              <p className="mt-0.5 font-medium text-slate-900">
                {customer.email || "-"}
              </p>
            </div>
            <div>
              <p className="text-slate-500">GSTIN</p>
              <p className="mt-0.5 font-mono font-medium text-slate-900">
                {customer.gstin || "-"}
              </p>
            </div>
            <div>
              <p className="text-slate-500">PAN Number</p>
              <p className="mt-0.5 font-mono font-medium text-slate-900">
                {customer.pan_number || "-"}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Customer Discount</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {Number(customer.customer_discount_percentage)}%
              </p>
            </div>
            <div>
              <p className="text-slate-500">Payment Terms</p>
              <p className="mt-0.5 font-medium text-slate-900">
                {formatPaymentTerms(
                  customer.payment_terms,
                  customer.custom_payment_days
                )}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Added On</p>
              <p className="mt-0.5 font-medium text-slate-900">
                {new Date(customer.created_at).toLocaleDateString("en-IN")}
              </p>
            </div>
          </div>

          {/* Addresses */}
          <div className="grid gap-4 sm:grid-cols-2 text-xs">
            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="font-semibold uppercase tracking-wider text-slate-500">
                Billing Address
              </h3>
              <p className="mt-2 leading-relaxed text-slate-700">
                {formatAddress([
                  customer.billing_address_line_1,
                  customer.billing_address_line_2,
                  customer.billing_city,
                  customer.billing_state,
                  customer.billing_pincode,
                  customer.billing_country,
                ])}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="font-semibold uppercase tracking-wider text-slate-500">
                Shipping Address
              </h3>
              <p className="mt-2 leading-relaxed text-slate-700">
                {customer.shipping_same_as_billing
                  ? "Same as billing address"
                  : formatAddress([
                      customer.shipping_address_line_1,
                      customer.shipping_address_line_2,
                      customer.shipping_city,
                      customer.shipping_state,
                      customer.shipping_pincode,
                      customer.shipping_country,
                    ])}
              </p>
            </div>
          </div>

          {customer.notes && (
            <div className="rounded-xl border border-slate-200 p-4 text-xs">
              <h3 className="font-semibold uppercase tracking-wider text-slate-500">
                Notes
              </h3>
              <p className="mt-1.5 text-slate-700">{customer.notes}</p>
            </div>
          )}

          {/* Quotation & Order History Empty States */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center">
              <FileText className="mx-auto h-5 w-5 text-slate-400" />
              <h3 className="mt-2 text-xs font-semibold text-slate-800">
                Quotation History
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                No quotations created for this customer yet. Available in Phase 5.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <ShoppingCart className="h-4 w-4 text-slate-500" />
                  <h3 className="text-xs font-semibold text-slate-800">
                    Order History ({orders.length})
                  </h3>
                </div>
                <Link
                  href="/orders"
                  className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
                >
                  Open Orders
                </Link>
              </div>
              {orders.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  No orders recorded for this customer yet.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {orders.slice(0, 5).map((ord) => (
                    <li
                      key={ord.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-xs"
                    >
                      <div>
                        <span className="font-mono font-medium text-slate-900">
                          {ord.order_number}
                        </span>
                        <span className="block text-[11px] text-slate-500">
                          {ord.order_date}
                          {ord.expected_delivery_date
                            ? ` • Delivers ${ord.expected_delivery_date}`
                            : ""}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-semibold text-slate-900">
                          {formatInr(ord.grand_total)}
                        </span>
                        <div className="mt-0.5">
                          <StatusBadge status={ORDER_STATUS_LABELS[ord.status]} />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Activity Timeline */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-slate-500" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Activity Timeline
              </h3>
            </div>
            {loadingActivity ? (
              <p className="text-xs text-slate-500">Loading activity...</p>
            ) : activity.length === 0 ? (
              <p className="text-xs text-slate-500">No activity recorded yet.</p>
            ) : (
              <ul className="space-y-2">
                {activity.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <span className="text-slate-800">{item.description}</span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(item.created_at).toLocaleString("en-IN")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete Customer</span>
          </button>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Edit2 className="h-3.5 w-3.5" />
              <span>Edit Customer</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
