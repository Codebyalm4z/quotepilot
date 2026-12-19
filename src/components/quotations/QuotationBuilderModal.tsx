"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  Search,
  Plus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  Check,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/ToastProvider";
import type {
  BusinessRecord,
  BusinessSettingsRecord,
} from "@/lib/auth/workspace";
import {
  CustomerRecord,
  INDUSTRY_CATEGORIES,
  INDUSTRY_LABELS,
  IndustryType,
  ProductPricingTierRecord,
  ProductRecord,
  QuotationRecord,
  TaxMode,
} from "@/types/domain";
import { resolveWholesaleUnitPrice } from "@/lib/products/pricing";
import {
  formatPaymentTerms,
  getCustomerDisplayName,
} from "@/lib/customers/validation";
import {
  calculateQuotationTotals,
  determineGstMode,
  formatInr,
  roundCurrency,
} from "@/lib/quotations/calculations";

interface DraftLineItem {
  key: string;
  product: ProductRecord;
  variant_id: string | null;
  quantity: number;
  unit_price: number;
  supplier_unit_price: number;
  item_discount_percentage: number;
  gst_rate: number;
}

export interface QuotationPrefillData {
  enquiry_id?: string | null;
  customer_id?: string | null;
  place_of_supply?: string | null;
  notes?: string | null;
  items: Array<{
    product_id: string;
    variant_id: string | null;
    quantity: number;
  }>;
}

interface QuotationBuilderModalProps {
  business: BusinessRecord;
  settings: BusinessSettingsRecord | null;
  editingQuotation: QuotationRecord | null;
  prefill?: QuotationPrefillData | null;
  onClose: () => void;
  onSaved: () => void;
}

export function QuotationBuilderModal({
  business,
  settings,
  editingQuotation,
  prefill,
  onClose,
  onSaved,
}: QuotationBuilderModalProps) {
  const { toast } = useToast();
  const isEditing = Boolean(editingQuotation);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loadingCatalogue, setLoadingCatalogue] = useState(true);

  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    editingQuotation?.customer_id ?? ""
  );

  const [productSearch, setProductSearch] = useState("");
  const [industryFilter, setIndustryFilter] = useState<"all" | IndustryType>("all");
  const [categoryFilter, setCategoryFilter] = useState("All");

  const [lines, setLines] = useState<DraftLineItem[]>([]);

  const defaultValidityDays = settings?.quotation_validity_days ?? 15;

  const [quotationDate, setQuotationDate] = useState(
    () => editingQuotation?.quotation_date ?? new Date().toISOString().slice(0, 10)
  );
  const [validUntil, setValidUntil] = useState(
    () =>
      editingQuotation?.valid_until ??
      new Date(Date.now() + defaultValidityDays * 86400000)
        .toISOString()
        .slice(0, 10)
  );
  const [customerDiscountPct, setCustomerDiscountPct] = useState(
    String(editingQuotation?.customer_discount_percentage ?? 0)
  );
  const [additionalDiscount, setAdditionalDiscount] = useState(
    String(editingQuotation?.additional_discount ?? 0)
  );
  const [shippingCharges, setShippingCharges] = useState(
    String(editingQuotation?.shipping_charges ?? 0)
  );
  const [adjustmentAmount, setAdjustmentAmount] = useState(
    String(editingQuotation?.adjustment_amount ?? 0)
  );
  const [placeOfSupply, setPlaceOfSupply] = useState(
    editingQuotation?.place_of_supply ?? ""
  );
  const [taxMode, setTaxMode] = useState<TaxMode>(
    editingQuotation?.tax_mode ?? settings?.default_tax_mode ?? "cgst_sgst"
  );
  const [notes, setNotes] = useState(editingQuotation?.notes ?? "");
  const [terms, setTerms] = useState(
    editingQuotation?.terms_and_conditions ?? settings?.default_terms ?? ""
  );

  const [saving, setSaving] = useState(false);

  // Load customers & products for this business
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
      const loadedCustomers = (custRes.data as CustomerRecord[]) ?? [];
      const loadedProducts = (prodRes.data as ProductRecord[]) ?? [];
      setCustomers(loadedCustomers);
      setProducts(loadedProducts);

      if (editingQuotation?.items && loadedProducts.length > 0) {
        const prodMap = new Map(loadedProducts.map((p) => [p.id, p]));
        const hydrated: DraftLineItem[] = [];
        for (const item of editingQuotation.items) {
          if (!item.product_id) continue;
          const prod = prodMap.get(item.product_id);
          if (!prod) continue;
          hydrated.push({
            key: `${item.id}-${Math.random().toString(36).slice(2, 6)}`,
            product: prod,
            variant_id: item.variant_id,
            quantity: item.quantity,
            unit_price: Number(item.unit_price),
            supplier_unit_price: Number(item.original_unit_price),
            item_discount_percentage: Number(item.item_discount_percentage),
            gst_rate: Number(item.gst_rate),
          });
        }
        setLines(hydrated);
      } else if (prefill && loadedProducts.length > 0) {
        if (prefill.customer_id) {
          const matchedCust = loadedCustomers.find(
            (c) => c.id === prefill.customer_id
          );
          if (matchedCust) {
            setSelectedCustomerId(matchedCust.id);
            setCustomerDiscountPct(
              String(matchedCust.customer_discount_percentage ?? 0)
            );
            const fallbackState =
              prefill.place_of_supply ||
              (matchedCust.shipping_same_as_billing
                ? matchedCust.billing_state
                : matchedCust.shipping_state) ||
              "";
            setPlaceOfSupply(fallbackState);
            const gstCheck = determineGstMode(business.state, fallbackState);
            if (gstCheck.mode) setTaxMode(gstCheck.mode);
          }
        } else if (prefill.place_of_supply) {
          setPlaceOfSupply(prefill.place_of_supply);
          const gstCheck = determineGstMode(
            business.state,
            prefill.place_of_supply
          );
          if (gstCheck.mode) setTaxMode(gstCheck.mode);
        }

        if (prefill.notes) {
          setNotes(prefill.notes);
        }

        const prodMap = new Map(loadedProducts.map((p) => [p.id, p]));
        const hydratedPrefill: DraftLineItem[] = [];
        for (const item of prefill.items) {
          const prod = prodMap.get(item.product_id);
          if (!prod) continue;
          const variant = (prod.variants ?? []).find(
            (v) => v.id === item.variant_id
          );
          const resolvedPrice = resolveWholesaleUnitPrice({
            basePrice: Number(prod.base_wholesale_price),
            variantPrice: variant ? Number(variant.wholesale_price) : null,
            tiers: (prod.pricing_tiers ?? []) as ProductPricingTierRecord[],
            quantity: Math.max(1, item.quantity),
            variantId: item.variant_id,
          });
          hydratedPrefill.push({
            key: `prefill-${prod.id}-${Math.random().toString(36).slice(2, 6)}`,
            product: prod,
            variant_id: item.variant_id,
            quantity: Math.max(1, item.quantity),
            unit_price: resolvedPrice,
            supplier_unit_price: resolvedPrice,
            item_discount_percentage: 0,
            gst_rate: Number(prod.gst_rate ?? settings?.default_gst_rate ?? 18),
          });
        }
        setLines(hydratedPrefill);
      }

      setLoadingCatalogue(false);
    });
    return () => {
      active = false;
    };
  }, [business.id, business.state, editingQuotation, prefill, settings?.default_gst_rate]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const handleSelectCustomer = (customer: CustomerRecord) => {
    setSelectedCustomerId(customer.id);
    setCustomerDiscountPct(String(customer.customer_discount_percentage ?? 0));
    const stateGuess =
      (customer.shipping_same_as_billing
        ? customer.billing_state
        : customer.shipping_state) ?? "";
    setPlaceOfSupply(stateGuess);
    const gstCheck = determineGstMode(business.state, stateGuess);
    if (gstCheck.mode) {
      setTaxMode(gstCheck.mode);
    }
  };

  const resolveSupplierPrice = (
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
    const price = resolveSupplierPrice(product, defaultVariant, qty);

    setLines((prev) => [
      ...prev,
      {
        key: `${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        product,
        variant_id: defaultVariant,
        quantity: qty,
        unit_price: price,
        supplier_unit_price: price,
        item_discount_percentage: 0,
        gst_rate: Number(product.gst_rate ?? settings?.default_gst_rate ?? 18),
      },
    ]);
    toast({
      title: "Product added",
      description: `${product.name} added to quotation.`,
      variant: "success",
    });
  };

  const updateLine = (
    key: string,
    updater: (line: DraftLineItem) => DraftLineItem
  ) => {
    setLines((prev) => prev.map((l) => (l.key === key ? updater(l) : l)));
  };

  const gstStateCheck = useMemo(
    () => determineGstMode(business.state, placeOfSupply),
    [business.state, placeOfSupply]
  );

  const calculated = useMemo(
    () =>
      calculateQuotationTotals({
        items: lines.map((l) => ({
          quantity: l.quantity,
          unit_price: l.unit_price,
          item_discount_percentage: l.item_discount_percentage,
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

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        getCustomerDisplayName(c).toLowerCase().includes(q) ||
        c.customer_code.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.gstin ?? "").toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (industryFilter !== "all" && p.industry !== industryFilter) return false;
      if (categoryFilter !== "All" && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
      );
    });
  }, [products, productSearch, industryFilter, categoryFilter]);

  const handleSave = async () => {
    if (!selectedCustomer) {
      toast({
        title: "Customer required",
        description: "Select a customer in Step 1.",
        variant: "error",
      });
      setStep(1);
      return;
    }
    if (lines.length === 0) {
      toast({
        title: "Products required",
        description: "Add at least one product in Step 2.",
        variant: "error",
      });
      setStep(2);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        enquiry_id: !isEditing ? prefill?.enquiry_id ?? null : null,
        customer_id: selectedCustomer.id,
        quotation_date: quotationDate,
        valid_until: validUntil,
        tax_mode: taxMode,
        customer_discount_percentage: Number(customerDiscountPct || 0),
        additional_discount: Number(additionalDiscount || 0),
        shipping_charges: Number(shippingCharges || 0),
        adjustment_amount: Number(adjustmentAmount || 0),
        place_of_supply: placeOfSupply.trim() || null,
        notes: notes.trim() || null,
        terms_and_conditions: terms.trim() || null,
        items: lines.map((l) => ({
          product_id: l.product.id,
          variant_id: l.variant_id,
          quantity: l.quantity,
          unit_price: l.unit_price,
          item_discount_percentage: l.item_discount_percentage,
          gst_rate: l.gst_rate,
        })),
      };

      const endpoint = isEditing
        ? `/api/quotations/${editingQuotation!.id}`
        : "/api/quotations";
      const method = isEditing ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok) {
        toast({
          title: "Save failed",
          description: json.error || "Could not save quotation.",
          variant: "error",
        });
        return;
      }

      toast({
        title: isEditing ? "Draft updated" : "Quotation created",
        description: `${json.quotation_number} saved as draft.`,
        variant: "success",
      });
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header & Steps */}
        <div className="border-b border-slate-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              {isEditing
                ? `Edit Draft (${editingQuotation?.quotation_number})`
                : "New Wholesale Quotation"}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {[
              { id: 1, label: "1. Select Customer" },
              { id: 2, label: "2. Add Products" },
              { id: 3, label: "3. Pricing & GST" },
              { id: 4, label: "4. Preview & Save" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStep(item.id as 1 | 2 | 3 | 4)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  step === item.id
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {loadingCatalogue ? (
            <p className="text-sm text-slate-500">
              Loading customers and product catalogue...
            </p>
          ) : step === 1 ? (
            <div className="space-y-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search active customers by name, code, phone, or GSTIN..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {filteredCustomers.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                  No active customers found. Add a customer in the Customers tab first.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {filteredCustomers.map((c) => {
                    const selected = c.id === selectedCustomerId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleSelectCustomer(c)}
                        className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors ${
                          selected
                            ? "border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600"
                            : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="text-sm font-semibold text-slate-900">
                            {getCustomerDisplayName(c)}
                          </span>
                          {selected && (
                            <Check className="h-4 w-4 text-indigo-600" />
                          )}
                        </div>
                        <span className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {c.customer_code} {c.gstin ? `• ${c.gstin}` : ""}
                        </span>
                        <span className="mt-2 text-xs text-slate-600">
                          {c.phone} • Discount: {c.customer_discount_percentage}% •{" "}
                          {formatPaymentTerms(c.payment_terms, c.custom_payment_days)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : step === 2 ? (
            <div className="space-y-6">
              {/* Catalogue Picker */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex flex-wrap gap-2">
                  <div className="relative flex-1 min-w-48">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search product by name or SKU..."
                      className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs"
                    />
                  </div>
                  <select
                    value={industryFilter}
                    onChange={(e) => {
                      setIndustryFilter(e.target.value as "all" | IndustryType);
                      setCategoryFilter("All");
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="all">All Industries</option>
                    {(Object.keys(INDUSTRY_LABELS) as IndustryType[]).map((k) => (
                      <option key={k} value={k}>
                        {INDUSTRY_LABELS[k]}
                      </option>
                    ))}
                  </select>
                  {industryFilter !== "all" && (
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="All">All Categories</option>
                      {INDUSTRY_CATEGORIES[industryFilter].map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                  {filteredProducts.length === 0 ? (
                    <p className="p-4 text-center text-xs text-slate-500">
                      No active products match your filter.
                    </p>
                  ) : (
                    filteredProducts.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-medium text-slate-900">{p.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {p.sku} • {p.category} • MOQ {p.moq} {p.unit} • Base{" "}
                            {formatInr(p.base_wholesale_price)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddProduct(p)}
                          className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                        >
                          <Plus className="h-3 w-3" />
                          Add
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Selected Line Items */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Quotation Items ({lines.length})
                </h3>
                {lines.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                    Add products from the catalogue above.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {lines.map((line, idx) => {
                      const calcLine = calculated.lines[idx];
                      const isOverridden =
                        Math.abs(line.unit_price - line.supplier_unit_price) > 0.009;
                      return (
                        <div
                          key={line.key}
                          className="rounded-xl border border-slate-200 p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {line.product.name}
                              </p>
                              <p className="text-xs text-slate-500">
                                SKU: {line.product.sku} • Unit: {line.product.unit} •
                                Supplier Tier Price:{" "}
                                {formatInr(line.supplier_unit_price)}
                                {isOverridden && (
                                  <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                    Manual Override
                                  </span>
                                )}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setLines((prev) =>
                                  prev.filter((l) => l.key !== line.key)
                                )
                              }
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-5 text-xs">
                            <div>
                              <label className="block text-slate-600">Variant</label>
                              <select
                                value={line.variant_id ?? ""}
                                onChange={(e) => {
                                  const nextVarId = e.target.value || null;
                                  updateLine(line.key, (curr) => {
                                    const nextPrice = resolveSupplierPrice(
                                      curr.product,
                                      nextVarId,
                                      curr.quantity
                                    );
                                    return {
                                      ...curr,
                                      variant_id: nextVarId,
                                      supplier_unit_price: nextPrice,
                                      unit_price: nextPrice,
                                    };
                                  });
                                }}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                              >
                                <option value="">Standard / Base</option>
                                {(line.product.variants ?? []).map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.variant_name} ({v.sku})
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-slate-600">
                                Quantity
                              </label>
                              <input
                                type="number"
                                min="1"
                                value={line.quantity}
                                onChange={(e) => {
                                  const qty = Math.max(
                                    1,
                                    Math.floor(Number(e.target.value) || 1)
                                  );
                                  updateLine(line.key, (curr) => {
                                    const nextPrice = resolveSupplierPrice(
                                      curr.product,
                                      curr.variant_id,
                                      qty
                                    );
                                    const wasAuto =
                                      Math.abs(
                                        curr.unit_price - curr.supplier_unit_price
                                      ) < 0.01;
                                    return {
                                      ...curr,
                                      quantity: qty,
                                      supplier_unit_price: nextPrice,
                                      unit_price: wasAuto
                                        ? nextPrice
                                        : curr.unit_price,
                                    };
                                  });
                                }}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                              />
                            </div>

                            <div>
                              <label className="block text-slate-600">
                                Unit Price (INR)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={line.unit_price}
                                onChange={(e) => {
                                  const val = Math.max(
                                    0,
                                    roundCurrency(Number(e.target.value) || 0)
                                  );
                                  updateLine(line.key, (curr) => ({
                                    ...curr,
                                    unit_price: val,
                                  }));
                                }}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                              />
                            </div>

                            <div>
                              <label className="block text-slate-600">
                                Item Disc (%)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                max="100"
                                value={line.item_discount_percentage}
                                onChange={(e) => {
                                  const val = Math.min(
                                    100,
                                    Math.max(0, Number(e.target.value) || 0)
                                  );
                                  updateLine(line.key, (curr) => ({
                                    ...curr,
                                    item_discount_percentage: val,
                                  }));
                                }}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                              />
                            </div>

                            <div>
                              <label className="block text-slate-600">
                                GST Rate (%)
                              </label>
                              <select
                                value={line.gst_rate}
                                onChange={(e) =>
                                  updateLine(line.key, (curr) => ({
                                    ...curr,
                                    gst_rate: Number(e.target.value),
                                  }))
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                              >
                                <option value="0">0% (Exempt)</option>
                                <option value="5">5%</option>
                                <option value="12">12%</option>
                                <option value="18">18%</option>
                                <option value="28">28%</option>
                              </select>
                            </div>
                          </div>

                          {calcLine && (
                            <div className="flex justify-end text-xs text-slate-600">
                              Line Total:{" "}
                              <span className="ml-1.5 font-semibold text-slate-900">
                                {formatInr(calcLine.total_amount)}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : step === 3 ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Dates, Place of Supply & GST
                </h3>

                {gstStateCheck.missingReason && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{gstStateCheck.missingReason}</span>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700">
                      Quotation Date
                    </label>
                    <input
                      type="date"
                      value={quotationDate}
                      onChange={(e) => setQuotationDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700">
                      Valid Until
                    </label>
                    <input
                      type="date"
                      value={validUntil}
                      onChange={(e) => setValidUntil(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700">
                      Place of Supply (State)
                    </label>
                    <input
                      type="text"
                      value={placeOfSupply}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPlaceOfSupply(val);
                        const next = determineGstMode(business.state, val);
                        if (next.mode) setTaxMode(next.mode);
                      }}
                      placeholder="e.g. Maharashtra, Gujarat"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700">
                      GST Treatment
                    </label>
                    <select
                      value={taxMode}
                      onChange={(e) => setTaxMode(e.target.value as TaxMode)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                    >
                      <option value="cgst_sgst">Intra-State (CGST + SGST)</option>
                      <option value="igst">Inter-State (IGST)</option>
                    </select>
                  </div>
                </div>

                <h3 className="pt-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Discounts & Charges
                </h3>
                <div className="grid gap-3 sm:grid-cols-2 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700">
                      Customer Discount (%)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={customerDiscountPct}
                      onChange={(e) => setCustomerDiscountPct(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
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
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700">
                      Shipping / Delivery (INR)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={shippingCharges}
                      onChange={(e) => setShippingCharges(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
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
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700">
                      Notes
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
                      Terms & Conditions
                    </label>
                    <textarea
                      rows={3}
                      value={terms}
                      onChange={(e) => setTerms(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 p-2.5"
                    />
                  </div>
                </div>
              </div>

              {/* Live Calculation Summary */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-3 h-fit text-xs">
                <h3 className="font-semibold uppercase tracking-wider text-slate-500">
                  Tax & Total Breakdown
                </h3>
                <div className="space-y-2 border-b border-slate-200 pb-3">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Subtotal</span>
                    <span className="font-medium text-slate-900">
                      {formatInr(calculated.subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Item Discounts</span>
                    <span className="text-slate-700">
                      - {formatInr(calculated.item_discount_total)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Customer Discount ({calculated.customer_discount_percentage}%)
                    </span>
                    <span className="text-slate-700">
                      - {formatInr(calculated.customer_discount_amount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Additional Discount</span>
                    <span className="text-slate-700">
                      - {formatInr(calculated.additional_discount)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2 border-b border-slate-200 pb-3">
                  <div className="flex justify-between font-medium">
                    <span className="text-slate-700">Taxable Amount</span>
                    <span className="text-slate-900">
                      {formatInr(calculated.taxable_amount)}
                    </span>
                  </div>
                  {taxMode === "cgst_sgst" ? (
                    <>
                      <div className="flex justify-between">
                        <span className="text-slate-600">CGST</span>
                        <span>{formatInr(calculated.cgst_amount)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">SGST</span>
                        <span>{formatInr(calculated.sgst_amount)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between">
                      <span className="text-slate-600">IGST</span>
                      <span>{formatInr(calculated.igst_amount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-medium">
                    <span className="text-slate-700">Total Tax</span>
                    <span>{formatInr(calculated.total_tax)}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Shipping Charges</span>
                    <span>{formatInr(calculated.shipping_charges)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Adjustment</span>
                    <span>{formatInr(calculated.adjustment_amount)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-300 pt-3 text-sm font-semibold text-slate-900">
                    <span>Grand Total</span>
                    <span>{formatInr(calculated.grand_total)}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Step 4: Preview */
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6 text-xs">
              <div className="flex flex-wrap justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {business.name}
                  </h3>
                  <p className="mt-1 text-slate-600">
                    {[business.address, business.city, business.state, business.pincode]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  {business.gstin && (
                    <p className="mt-0.5 font-mono text-slate-600">
                      GSTIN: {business.gstin}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-indigo-700">
                    QUOTATION PREVIEW
                  </p>
                  <p className="mt-1 text-slate-600">
                    No:{" "}
                    {editingQuotation?.quotation_number ?? "Assigned on Save (QP-YYYY-XXXX)"}
                  </p>
                  <p className="text-slate-600">Date: {quotationDate}</p>
                  <p className="text-slate-600">Valid Until: {validUntil}</p>
                </div>
              </div>

              {selectedCustomer && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="font-semibold text-slate-500">BILL TO</p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {getCustomerDisplayName(selectedCustomer)}
                    </p>
                    <p className="text-slate-600">
                      {[
                        selectedCustomer.billing_address_line_1,
                        selectedCustomer.billing_city,
                        selectedCustomer.billing_state,
                        selectedCustomer.billing_pincode,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                    {selectedCustomer.gstin && (
                      <p className="font-mono text-slate-600">
                        GSTIN: {selectedCustomer.gstin}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-500">TERMS & SUPPLY</p>
                    <p className="mt-1 text-slate-700">
                      Payment:{" "}
                      {formatPaymentTerms(
                        selectedCustomer.payment_terms,
                        selectedCustomer.custom_payment_days
                      )}
                    </p>
                    <p className="text-slate-700">
                      Place of Supply: {placeOfSupply || "Not specified"}
                    </p>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left">
                  <thead className="bg-slate-900 text-white">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Product</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Rate</th>
                      <th className="px-3 py-2 text-right">GST</th>
                      <th className="px-3 py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lines.map((line, i) => {
                      const cLine = calculated.lines[i];
                      return (
                        <tr key={line.key}>
                          <td className="px-3 py-2">{i + 1}</td>
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {line.product.name}
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-600">
                            {line.product.sku}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {line.quantity} {line.product.unit}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {formatInr(line.unit_price)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {line.gst_rate}%
                          </td>
                          <td className="px-3 py-2 text-right font-semibold">
                            {formatInr(cLine?.total_amount ?? 0)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <div className="w-72 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Taxable Amount</span>
                    <span>{formatInr(calculated.taxable_amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Tax</span>
                    <span>{formatInr(calculated.total_tax)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-semibold text-slate-900">
                    <span>Grand Total</span>
                    <span>{formatInr(calculated.grand_total)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>

          <div className="flex items-center gap-2.5">
            {step < 4 ? (
              <button
                type="button"
                onClick={() =>
                  setStep((s) => Math.min(4, s + 1) as 1 | 2 | 3 | 4)
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                Next
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {saving
                  ? "Saving..."
                  : isEditing
                    ? "Save Draft Changes"
                    : "Save Quotation Draft"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
