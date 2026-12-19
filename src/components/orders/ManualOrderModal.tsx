"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X, Plus, Trash2, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/ToastProvider";
import type {
  BusinessRecord,
  BusinessSettingsRecord,
} from "@/lib/auth/workspace";
import {
  CustomerRecord,
  OrderPriority,
  ProductPricingTierRecord,
  ProductRecord,
  TaxMode,
} from "@/types/domain";
import { resolveWholesaleUnitPrice } from "@/lib/products/pricing";
import { getCustomerDisplayName } from "@/lib/customers/validation";
import {
  calculateOrderTotals,
  determineGstMode,
  formatInr,
  roundCurrency,
} from "@/lib/orders/calculations";

interface DraftOrderLine {
  key: string;
  product: ProductRecord;
  variant_id: string | null;
  quantity: number;
  unit_price: number;
  supplier_unit_price: number;
  item_discount_percent: number;
  gst_rate: number;
}

interface ManualOrderModalProps {
  business: BusinessRecord;
  settings: BusinessSettingsRecord | null;
  onClose: () => void;
  onCreated: () => void;
}

export function ManualOrderModal({
  business,
  settings,
  onClose,
  onCreated,
}: ManualOrderModalProps) {
  const { toast } = useToast();
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [customerId, setCustomerId] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [lines, setLines] = useState<DraftOrderLine[]>([]);

  const [orderDate, setOrderDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [expectedDelivery, setExpectedDelivery] = useState("");
  const [priority, setPriority] = useState<OrderPriority>("normal");
  const [customerDiscountPct, setCustomerDiscountPct] = useState("0");
  const [additionalDiscount, setAdditionalDiscount] = useState("0");
  const [shippingCharges, setShippingCharges] = useState("0");
  const [adjustmentAmount, setAdjustmentAmount] = useState("0");
  const [placeOfSupply, setPlaceOfSupply] = useState("");
  const [taxMode, setTaxMode] = useState<TaxMode>(
    settings?.default_tax_mode ?? "cgst_sgst"
  );
  const [notes, setNotes] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      const supabase = createClient();
      const [custRes, prodRes] = await Promise.all([
        supabase
          .from("customers")
          .select("*")
          .eq("business_id", business.id)
          .eq("status", "active")
          .order("created_at", { ascending: false })
          .limit(200),
        supabase
          .from("products")
          .select(
            `
            *,
            variants:product_variants(*),
            pricing_tiers:product_pricing_tiers(*)
          `
          )
          .eq("business_id", business.id)
          .eq("status", "active")
          .order("created_at", { ascending: false })
          .limit(200),
      ]);
      if (!active) return;
      setCustomers((custRes.data as CustomerRecord[]) ?? []);
      setProducts((prodRes.data as ProductRecord[]) ?? []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [business.id]);

  const handleCustomerChange = (id: string) => {
    setCustomerId(id);
    const cust = customers.find((c) => c.id === id);
    if (!cust) return;
    setCustomerDiscountPct(String(cust.customer_discount_percentage ?? 0));
    const stateGuess =
      (cust.shipping_same_as_billing
        ? cust.billing_state
        : cust.shipping_state) ?? "";
    setPlaceOfSupply(stateGuess);
    const gstCheck = determineGstMode(business.state, stateGuess);
    if (gstCheck.mode) setTaxMode(gstCheck.mode);
  };

  const resolvePrice = (
    product: ProductRecord,
    variantId: string | null,
    qty: number
  ) => {
    const variant = (product.variants ?? []).find((v) => v.id === variantId);
    return resolveWholesaleUnitPrice({
      basePrice: Number(product.base_wholesale_price),
      variantPrice: variant ? Number(variant.wholesale_price) : null,
      tiers: (product.pricing_tiers ?? []) as ProductPricingTierRecord[],
      quantity: qty,
      variantId,
    });
  };

  const handleAddProduct = (product: ProductRecord) => {
    const defaultVariant =
      product.variants && product.variants.length > 0
        ? product.variants[0].id
        : null;
    const qty = Math.max(1, product.moq || 1);
    const price = resolvePrice(product, defaultVariant, qty);
    setLines((prev) => [
      ...prev,
      {
        key: `${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        product,
        variant_id: defaultVariant,
        quantity: qty,
        unit_price: price,
        supplier_unit_price: price,
        item_discount_percent: 0,
        gst_rate: Number(product.gst_rate ?? settings?.default_gst_rate ?? 18),
      },
    ]);
  };

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 20);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [products, productSearch]);

  const totals = useMemo(
    () =>
      calculateOrderTotals({
        items: lines.map((l) => ({
          quantity: l.quantity,
          unit_price: l.unit_price,
          item_discount_percentage: l.item_discount_percent,
          gst_rate: l.gst_rate,
        })),
        customer_discount_percentage: Number(customerDiscountPct || 0),
        additional_discount: Number(additionalDiscount || 0),
        shipping_charges: Number(shippingCharges || 0),
        adjustment_amount: Number(adjustmentAmount || 0),
        tax_mode: taxMode,
      }),
    [
      lines,
      customerDiscountPct,
      additionalDiscount,
      shippingCharges,
      adjustmentAmount,
      taxMode,
    ]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      toast({
        title: "Customer required",
        description: "Select a customer.",
        variant: "error",
      });
      return;
    }
    if (lines.length === 0) {
      toast({
        title: "Products required",
        description: "Add at least one product.",
        variant: "error",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: customerId,
          order_date: orderDate,
          expected_delivery_date: expectedDelivery || null,
          priority,
          tax_mode: taxMode,
          customer_discount_percentage: Number(customerDiscountPct || 0),
          additional_discount_total: Number(additionalDiscount || 0),
          shipping_charges: Number(shippingCharges || 0),
          adjustment_amount: Number(adjustmentAmount || 0),
          place_of_supply: placeOfSupply.trim() || null,
          notes: notes.trim() || null,
          internal_notes: internalNotes.trim() || null,
          items: lines.map((l) => ({
            product_id: l.product.id,
            variant_id: l.variant_id,
            quantity: l.quantity,
            unit_price: l.unit_price,
            item_discount_percent: l.item_discount_percent,
            gst_rate: l.gst_rate,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({
          title: "Order creation failed",
          description: json.error || "Could not create order.",
          variant: "error",
        });
        return;
      }
      toast({
        title: "Order created",
        description: `${json.order_number} created successfully.`,
        variant: "success",
      });
      onCreated();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Create Manual Order
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {loading ? (
            <p className="text-sm text-slate-500">Loading customers and products...</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700">
                    Customer *
                  </label>
                  <select
                    required
                    value={customerId}
                    onChange={(e) => handleCustomerChange(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="">Select customer...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {getCustomerDisplayName(c)} ({c.customer_code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700">
                    Order Date
                  </label>
                  <input
                    type="date"
                    required
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">
                    Expected Delivery
                  </label>
                  <input
                    type="date"
                    value={expectedDelivery}
                    min={orderDate}
                    onChange={(e) => setExpectedDelivery(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              {/* Product picker */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search products by name or SKU to add..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3"
                  />
                </div>
                <div className="max-h-36 overflow-y-auto divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                  {filteredProducts.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between px-3 py-1.5"
                    >
                      <span>
                        <strong className="text-slate-900">{p.name}</strong>{" "}
                        <span className="font-mono text-slate-500">({p.sku})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAddProduct(p)}
                        className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2 py-1 text-white hover:bg-indigo-700"
                      >
                        <Plus className="h-3 w-3" />
                        Add
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Lines */}
              {lines.length > 0 && (
                <div className="space-y-2">
                  {lines.map((line) => (
                    <div
                      key={line.key}
                      className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-6 items-center"
                    >
                      <div className="sm:col-span-2">
                        <p className="font-medium text-slate-900">
                          {line.product.name}
                        </p>
                        <select
                          value={line.variant_id ?? ""}
                          onChange={(e) => {
                            const vid = e.target.value || null;
                            setLines((prev) =>
                              prev.map((l) => {
                                if (l.key !== line.key) return l;
                                const p = resolvePrice(l.product, vid, l.quantity);
                                return {
                                  ...l,
                                  variant_id: vid,
                                  supplier_unit_price: p,
                                  unit_price: p,
                                };
                              })
                            );
                          }}
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1"
                        >
                          <option value="">Standard</option>
                          {(line.product.variants ?? []).map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.variant_name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="number"
                        min="1"
                        value={line.quantity}
                        onChange={(e) => {
                          const qty = Math.max(1, Math.floor(Number(e.target.value) || 1));
                          setLines((prev) =>
                            prev.map((l) => {
                              if (l.key !== line.key) return l;
                              const p = resolvePrice(l.product, l.variant_id, qty);
                              return {
                                ...l,
                                quantity: qty,
                                supplier_unit_price: p,
                                unit_price: p,
                              };
                            })
                          );
                        }}
                        placeholder="Qty"
                        className="rounded border border-slate-300 px-2 py-1.5"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={line.unit_price}
                        onChange={(e) => {
                          const val = Math.max(0, roundCurrency(Number(e.target.value) || 0));
                          setLines((prev) =>
                            prev.map((l) =>
                              l.key === line.key ? { ...l, unit_price: val } : l
                            )
                          );
                        }}
                        placeholder="Rate"
                        className="rounded border border-slate-300 px-2 py-1.5"
                      />
                      <select
                        value={line.gst_rate}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l) =>
                              l.key === line.key
                                ? { ...l, gst_rate: Number(e.target.value) }
                                : l
                            )
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1.5"
                      >
                        <option value="0">0%</option>
                        <option value="5">5%</option>
                        <option value="12">12%</option>
                        <option value="18">18%</option>
                        <option value="28">28%</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setLines((prev) => prev.filter((l) => l.key !== line.key))
                        }
                        className="justify-self-end rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="block font-medium text-slate-700">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as OrderPriority)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                  >
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700">
                    GST Treatment
                  </label>
                  <select
                    value={taxMode}
                    onChange={(e) => setTaxMode(e.target.value as TaxMode)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                  >
                    <option value="cgst_sgst">CGST + SGST</option>
                    <option value="igst">IGST</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700">
                    Customer Disc (%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={customerDiscountPct}
                    onChange={(e) => setCustomerDiscountPct(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">
                    Shipping (INR)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={shippingCharges}
                    onChange={(e) => setShippingCharges(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-slate-700">
                    Additional Discount (INR)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={additionalDiscount}
                    onChange={(e) => setAdditionalDiscount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">
                    Adjustment (INR)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={adjustmentAmount}
                    onChange={(e) => setAdjustmentAmount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-slate-700">
                    Customer Notes
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">
                    Internal Notes (Hidden from PDF)
                  </label>
                  <textarea
                    rows={2}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
                <span className="font-medium text-slate-700">
                  Estimated Grand Total (recalculated server-side)
                </span>
                <span className="text-base font-semibold text-slate-900">
                  {formatInr(totals.grand_total)}
                </span>
              </div>
            </>
          )}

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
              disabled={saving || loading}
              className="rounded-lg bg-indigo-600 px-5 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? "Creating..." : "Create Order"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
