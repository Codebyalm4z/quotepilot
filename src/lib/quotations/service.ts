import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  BusinessSnapshot,
  CustomerRecord,
  CustomerSnapshot,
  ProductPricingTierRecord,
  ProductRecord,
  ProductVariantRecord,
  QuotationDbStatus,
  QuotationItemRecord,
  QuotationRecord,
  QuotationStatusHistoryRecord,
  TaxMode,
} from "@/types/domain";
import type { BusinessRecord } from "@/lib/auth/workspace";
import { resolveWholesaleUnitPrice } from "@/lib/products/pricing";
import { buildItemSpecificationsSnapshot } from "@/lib/products/attributes";
import {
  formatPaymentTerms,
  getCustomerDisplayName,
} from "@/lib/customers/validation";
import {
  calculateQuotationTotals,
  isValidStatusTransition,
  roundCurrency,
} from "./calculations";

export interface QuotationItemCreateInput {
  product_id: string;
  variant_id?: string | null;
  quantity: number;
  unit_price?: number | null; // Optional manual override; resolved from supplier price if omitted
  item_discount_percentage: number;
  gst_rate: number;
}

export interface QuotationWriteInput {
  customer_id: string;
  quotation_date: string;
  valid_until: string;
  tax_mode: TaxMode;
  customer_discount_percentage: number;
  additional_discount: number;
  shipping_charges: number;
  adjustment_amount: number;
  place_of_supply?: string | null;
  notes?: string | null;
  terms_and_conditions?: string | null;
  items: QuotationItemCreateInput[];
}

export interface ServiceResult<T> {
  data: T | null;
  error: string | null;
}

function joinAddress(parts: (string | null | undefined)[]): string {
  const clean = parts.map((p) => p?.trim()).filter(Boolean);
  return clean.length > 0 ? clean.join(", ") : "Not provided";
}

function buildBusinessSnapshot(business: BusinessRecord): BusinessSnapshot {
  return {
    id: business.id,
    name: business.name,
    gstin: business.gstin,
    phone: business.phone,
    email: business.email,
    address: joinAddress([
      business.address,
      business.city,
      business.state,
      business.pincode,
    ]),
    state: business.state,
    logo_url: business.logo_url,
    bank_name: business.bank_name,
    bank_account_number: business.bank_account_number,
    bank_ifsc: business.bank_ifsc,
  };
}

function buildCustomerSnapshot(customer: CustomerRecord): CustomerSnapshot {
  const billingAddress = joinAddress([
    customer.billing_address_line_1,
    customer.billing_address_line_2,
    customer.billing_city,
    customer.billing_state,
    customer.billing_pincode,
    customer.billing_country,
  ]);
  const shippingAddress = customer.shipping_same_as_billing
    ? billingAddress
    : joinAddress([
        customer.shipping_address_line_1,
        customer.shipping_address_line_2,
        customer.shipping_city,
        customer.shipping_state,
        customer.shipping_pincode,
        customer.shipping_country,
      ]);

  return {
    id: customer.id,
    customer_code: customer.customer_code,
    customer_type: customer.customer_type,
    display_name: getCustomerDisplayName(customer),
    company_name: customer.company_name,
    contact_person: customer.contact_person,
    phone: customer.phone,
    email: customer.email,
    gstin: customer.gstin,
    billing_address: billingAddress,
    shipping_address: shippingAddress,
    billing_state: customer.billing_state,
    shipping_state: customer.shipping_same_as_billing
      ? customer.billing_state
      : customer.shipping_state,
    customer_discount_percentage: Number(customer.customer_discount_percentage),
    payment_terms_label: formatPaymentTerms(
      customer.payment_terms,
      customer.custom_payment_days
    ),
  };
}

async function resolveAndValidateQuotationPayload(
  supabase: SupabaseClient,
  business: BusinessRecord,
  input: QuotationWriteInput
) {
  if (!input.customer_id) {
    return { error: "Customer is required.", resolved: null };
  }
  if (!input.items || input.items.length === 0) {
    return { error: "At least one product item is required.", resolved: null };
  }
  if (!input.quotation_date || !input.valid_until) {
    return { error: "Quotation date and valid-until date are required.", resolved: null };
  }
  if (input.valid_until < input.quotation_date) {
    return { error: "Valid-until date cannot be earlier than quotation date.", resolved: null };
  }

  // Fetch customer scoped to business
  const { data: customer, error: custErr } = await supabase
    .from("customers")
    .select("*")
    .eq("id", input.customer_id)
    .eq("business_id", business.id)
    .maybeSingle();

  if (custErr || !customer) {
    return { error: "Selected customer not found in this business.", resolved: null };
  }

  const productIds = Array.from(new Set(input.items.map((i) => i.product_id)));
  const { data: products, error: prodErr } = await supabase
    .from("products")
    .select(
      `
      *,
      variants:product_variants(*),
      pricing_tiers:product_pricing_tiers(*)
    `
    )
    .eq("business_id", business.id)
    .in("id", productIds);

  if (prodErr || !products) {
    return { error: "Failed to load products for quotation.", resolved: null };
  }

  const productMap = new Map<string, ProductRecord>();
  for (const p of products as ProductRecord[]) {
    productMap.set(p.id, p);
  }

  const resolvedLineMeta: {
    product: ProductRecord;
    variant: ProductVariantRecord | null;
    originalUnitPrice: number;
    appliedUnitPrice: number;
    isPriceOverridden: boolean;
    quantity: number;
    itemDiscountPct: number;
    gstRate: number;
  }[] = [];

  for (let idx = 0; idx < input.items.length; idx++) {
    const item = input.items[idx];
    const product = productMap.get(item.product_id);
    if (!product) {
      return {
        error: `Line ${idx + 1}: Product does not belong to this business.`,
        resolved: null,
      };
    }

    let variant: ProductVariantRecord | null = null;
    if (item.variant_id) {
      variant =
        (product.variants ?? []).find((v) => v.id === item.variant_id) ?? null;
      if (!variant) {
        return {
          error: `Line ${idx + 1}: Selected variant not found for ${product.name}.`,
          resolved: null,
        };
      }
    }

    const qty = Math.floor(Number(item.quantity));
    if (!Number.isFinite(qty) || qty < 1) {
      return {
        error: `Line ${idx + 1}: Quantity must be at least 1.`,
        resolved: null,
      };
    }

    const tiers = (product.pricing_tiers ?? []) as ProductPricingTierRecord[];
    const supplierResolvedPrice = resolveWholesaleUnitPrice({
      basePrice: Number(product.base_wholesale_price),
      variantPrice: variant ? Number(variant.wholesale_price) : null,
      tiers,
      quantity: qty,
      variantId: variant?.id ?? null,
    });

    const requestedPrice =
      item.unit_price !== undefined && item.unit_price !== null
        ? roundCurrency(Number(item.unit_price))
        : supplierResolvedPrice;

    if (!Number.isFinite(requestedPrice) || requestedPrice < 0) {
      return {
        error: `Line ${idx + 1}: Unit price must be 0 or greater.`,
        resolved: null,
      };
    }

    const isOverridden =
      Math.abs(requestedPrice - roundCurrency(supplierResolvedPrice)) > 0.009;

    resolvedLineMeta.push({
      product,
      variant,
      originalUnitPrice: roundCurrency(supplierResolvedPrice),
      appliedUnitPrice: requestedPrice,
      isPriceOverridden: isOverridden,
      quantity: qty,
      itemDiscountPct: Number(item.item_discount_percentage) || 0,
      gstRate: Number(item.gst_rate ?? product.gst_rate ?? 18),
    });
  }

  const totals = calculateQuotationTotals({
    items: resolvedLineMeta.map((m) => ({
      quantity: m.quantity,
      unit_price: m.appliedUnitPrice,
      item_discount_percentage: m.itemDiscountPct,
      gst_rate: m.gstRate,
    })),
    customer_discount_percentage: input.customer_discount_percentage,
    additional_discount: input.additional_discount,
    shipping_charges: input.shipping_charges,
    adjustment_amount: input.adjustment_amount,
    tax_mode: input.tax_mode,
  });

  const customerSnapshot = buildCustomerSnapshot(customer as CustomerRecord);
  const businessSnapshot = buildBusinessSnapshot(business);

  return {
    error: null,
    resolved: {
      customer: customer as CustomerRecord,
      customerSnapshot,
      businessSnapshot,
      totals,
      resolvedLineMeta,
    },
  };
}

export async function createQuotation(
  supabase: SupabaseClient,
  business: BusinessRecord,
  userId: string,
  input: QuotationWriteInput
): Promise<ServiceResult<QuotationRecord>> {
  const { error: valErr, resolved } = await resolveAndValidateQuotationPayload(
    supabase,
    business,
    input
  );
  if (valErr || !resolved) {
    return { data: null, error: valErr ?? "Invalid quotation input." };
  }

  const { customer, customerSnapshot, businessSnapshot, totals, resolvedLineMeta } =
    resolved;

  const { data: quotation, error: qErr } = await supabase
    .from("quotations")
    .insert({
      business_id: business.id,
      customer_id: customer.id,
      quotation_number: "", // Atomic DB trigger assigns QP-YYYY-XXXX
      quotation_date: input.quotation_date,
      valid_until: input.valid_until,
      status: "draft",
      tax_mode: input.tax_mode,
      customer_snapshot: customerSnapshot,
      business_snapshot: businessSnapshot,
      subtotal: totals.subtotal,
      item_discount_total: totals.item_discount_total,
      customer_discount_percentage: totals.customer_discount_percentage,
      customer_discount_amount: totals.customer_discount_amount,
      additional_discount: totals.additional_discount,
      taxable_amount: totals.taxable_amount,
      cgst_amount: totals.cgst_amount,
      sgst_amount: totals.sgst_amount,
      igst_amount: totals.igst_amount,
      total_tax: totals.total_tax,
      shipping_charges: totals.shipping_charges,
      adjustment_amount: totals.adjustment_amount,
      grand_total: totals.grand_total,
      notes: input.notes?.trim() || null,
      terms_and_conditions: input.terms_and_conditions?.trim() || null,
      payment_terms_snapshot: customerSnapshot.payment_terms_label,
      place_of_supply:
        input.place_of_supply?.trim() || customerSnapshot.shipping_state || null,
      created_by: userId,
    })
    .select("*")
    .single();

  if (qErr || !quotation) {
    return { data: null, error: qErr?.message ?? "Failed to create quotation." };
  }

  const itemRows = resolvedLineMeta.map((meta, idx) => {
    const calc = totals.lines[idx];
    const variantDesc = meta.variant
      ? [meta.variant.variant_name, meta.variant.size, meta.variant.colour]
          .filter(Boolean)
          .join(" / ")
      : null;

    return {
      business_id: business.id,
      quotation_id: quotation.id,
      product_id: meta.product.id,
      variant_id: meta.variant?.id ?? null,
      product_name_snapshot: meta.product.name,
      sku_snapshot: meta.variant?.sku ?? meta.product.sku,
      variant_description_snapshot: variantDesc,
      unit_snapshot: meta.product.unit,
      quantity: calc.quantity,
      unit_price: calc.unit_price,
      original_unit_price: meta.originalUnitPrice,
      is_price_overridden: meta.isPriceOverridden,
      item_discount_percentage: calc.item_discount_percentage,
      item_discount_amount: calc.item_discount_amount,
      taxable_amount: calc.taxable_amount,
      gst_rate: calc.gst_rate,
      cgst_amount: calc.cgst_amount,
      sgst_amount: calc.sgst_amount,
      igst_amount: calc.igst_amount,
      total_amount: calc.total_amount,
      specifications_snapshot: buildItemSpecificationsSnapshot(
        meta.product.attributes,
        meta.variant
      ),
    };
  });

  const { data: items, error: itemsErr } = await supabase
    .from("quotation_items")
    .insert(itemRows)
    .select("*");

  if (itemsErr) {
    // Rollback draft quotation header if items failed
    await supabase
      .from("quotations")
      .delete()
      .eq("id", quotation.id)
      .eq("business_id", business.id);
    return { data: null, error: itemsErr.message };
  }

  await supabase.from("quotation_status_history").insert({
    business_id: business.id,
    quotation_id: quotation.id,
    from_status: null,
    to_status: "draft",
    note: "Quotation created as draft.",
    changed_by: userId,
  });

  await supabase.from("customer_activity").insert({
    business_id: business.id,
    customer_id: customer.id,
    activity_type: "quotation_created",
    description: `Quotation ${quotation.quotation_number} created (INR ${totals.grand_total.toLocaleString("en-IN")}).`,
    metadata: {
      quotation_id: quotation.id,
      quotation_number: quotation.quotation_number,
      grand_total: totals.grand_total,
    },
  });

  return {
    data: {
      ...(quotation as QuotationRecord),
      items: (items as QuotationItemRecord[]) ?? [],
    },
    error: null,
  };
}

export async function updateDraftQuotation(
  supabase: SupabaseClient,
  business: BusinessRecord,
  quotationId: string,
  input: QuotationWriteInput
): Promise<ServiceResult<QuotationRecord>> {
  const { data: existing, error: existErr } = await supabase
    .from("quotations")
    .select("id, status")
    .eq("id", quotationId)
    .eq("business_id", business.id)
    .maybeSingle();

  if (existErr || !existing) {
    return { data: null, error: "Quotation not found." };
  }
  if (existing.status !== "draft") {
    return {
      data: null,
      error: "Only draft quotations can be edited. Duplicate this quotation to create a new draft.",
    };
  }

  const { error: valErr, resolved } = await resolveAndValidateQuotationPayload(
    supabase,
    business,
    input
  );
  if (valErr || !resolved) {
    return { data: null, error: valErr ?? "Invalid quotation input." };
  }

  const { customer, customerSnapshot, businessSnapshot, totals, resolvedLineMeta } =
    resolved;

  const { data: updated, error: updErr } = await supabase
    .from("quotations")
    .update({
      customer_id: customer.id,
      quotation_date: input.quotation_date,
      valid_until: input.valid_until,
      tax_mode: input.tax_mode,
      customer_snapshot: customerSnapshot,
      business_snapshot: businessSnapshot,
      subtotal: totals.subtotal,
      item_discount_total: totals.item_discount_total,
      customer_discount_percentage: totals.customer_discount_percentage,
      customer_discount_amount: totals.customer_discount_amount,
      additional_discount: totals.additional_discount,
      taxable_amount: totals.taxable_amount,
      cgst_amount: totals.cgst_amount,
      sgst_amount: totals.sgst_amount,
      igst_amount: totals.igst_amount,
      total_tax: totals.total_tax,
      shipping_charges: totals.shipping_charges,
      adjustment_amount: totals.adjustment_amount,
      grand_total: totals.grand_total,
      notes: input.notes?.trim() || null,
      terms_and_conditions: input.terms_and_conditions?.trim() || null,
      payment_terms_snapshot: customerSnapshot.payment_terms_label,
      place_of_supply:
        input.place_of_supply?.trim() || customerSnapshot.shipping_state || null,
    })
    .eq("id", quotationId)
    .eq("business_id", business.id)
    .select("*")
    .single();

  if (updErr || !updated) {
    return { data: null, error: updErr?.message ?? "Failed to update draft." };
  }

  await supabase
    .from("quotation_items")
    .delete()
    .eq("quotation_id", quotationId)
    .eq("business_id", business.id);

  const itemRows = resolvedLineMeta.map((meta, idx) => {
    const calc = totals.lines[idx];
    const variantDesc = meta.variant
      ? [meta.variant.variant_name, meta.variant.size, meta.variant.colour]
          .filter(Boolean)
          .join(" / ")
      : null;

    return {
      business_id: business.id,
      quotation_id: quotationId,
      product_id: meta.product.id,
      variant_id: meta.variant?.id ?? null,
      product_name_snapshot: meta.product.name,
      sku_snapshot: meta.variant?.sku ?? meta.product.sku,
      variant_description_snapshot: variantDesc,
      unit_snapshot: meta.product.unit,
      quantity: calc.quantity,
      unit_price: calc.unit_price,
      original_unit_price: meta.originalUnitPrice,
      is_price_overridden: meta.isPriceOverridden,
      item_discount_percentage: calc.item_discount_percentage,
      item_discount_amount: calc.item_discount_amount,
      taxable_amount: calc.taxable_amount,
      gst_rate: calc.gst_rate,
      cgst_amount: calc.cgst_amount,
      sgst_amount: calc.sgst_amount,
      igst_amount: calc.igst_amount,
      total_amount: calc.total_amount,
      specifications_snapshot: buildItemSpecificationsSnapshot(
        meta.product.attributes,
        meta.variant
      ),
    };
  });

  const { data: items, error: itemsErr } = await supabase
    .from("quotation_items")
    .insert(itemRows)
    .select("*");

  if (itemsErr) {
    return { data: null, error: itemsErr.message };
  }

  return {
    data: {
      ...(updated as QuotationRecord),
      items: (items as QuotationItemRecord[]) ?? [],
    },
    error: null,
  };
}

export async function getQuotations(
  supabase: SupabaseClient,
  businessId: string,
  params: {
    search?: string;
    status?: "all" | QuotationDbStatus;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    pageSize?: number;
  } = {}
): Promise<ServiceResult<{ items: QuotationRecord[]; totalCount: number }>> {
  const {
    search = "",
    status = "all",
    dateFrom = "",
    dateTo = "",
    page = 1,
    pageSize = 10,
  } = params;

  let query = supabase
    .from("quotations")
    .select("*", { count: "exact" })
    .eq("business_id", businessId)
    .order("created_at", { ascending: false });

  if (status !== "all") {
    query = query.eq("status", status);
  }
  if (dateFrom) {
    query = query.gte("quotation_date", dateFrom);
  }
  if (dateTo) {
    query = query.lte("quotation_date", dateTo);
  }
  if (search.trim()) {
    const term = search.trim();
    query = query.or(
      `quotation_number.ilike.%${term}%,customer_snapshot->>display_name.ilike.%${term}%,customer_snapshot->>company_name.ilike.%${term}%`
    );
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const { data, count, error } = await query.range(from, to);

  if (error) {
    return { data: null, error: error.message };
  }

  return {
    data: {
      items: (data as QuotationRecord[]) ?? [],
      totalCount: count ?? 0,
    },
    error: null,
  };
}

export async function getQuotationById(
  supabase: SupabaseClient,
  businessId: string,
  quotationId: string
): Promise<ServiceResult<QuotationRecord>> {
  const { data, error } = await supabase
    .from("quotations")
    .select(
      `
      *,
      items:quotation_items(*),
      status_history:quotation_status_history(*)
    `
    )
    .eq("id", quotationId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (error) {
    return { data: null, error: error.message };
  }
  if (!data) {
    return { data: null, error: "Quotation not found." };
  }

  const history = (
    (data.status_history as QuotationStatusHistoryRecord[]) ?? []
  ).sort((a, b) => b.created_at.localeCompare(a.created_at));

  return {
    data: {
      ...(data as QuotationRecord),
      status_history: history,
    },
    error: null,
  };
}

export async function updateQuotationStatus(
  supabase: SupabaseClient,
  businessId: string,
  quotationId: string,
  userId: string,
  nextStatus: QuotationDbStatus,
  note?: string
): Promise<ServiceResult<QuotationRecord>> {
  const { data: existing, error: fetchErr } = await supabase
    .from("quotations")
    .select("*")
    .eq("id", quotationId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { data: null, error: "Quotation not found." };
  }

  const currentStatus = existing.status as QuotationDbStatus;
  if (!isValidStatusTransition(currentStatus, nextStatus)) {
    return {
      data: null,
      error: `Invalid status transition from '${currentStatus}' to '${nextStatus}'.`,
    };
  }

  const { data: updated, error: updErr } = await supabase
    .from("quotations")
    .update({ status: nextStatus })
    .eq("id", quotationId)
    .eq("business_id", businessId)
    .select("*")
    .single();

  if (updErr || !updated) {
    return { data: null, error: updErr?.message ?? "Failed to update status." };
  }

  await supabase.from("quotation_status_history").insert({
    business_id: businessId,
    quotation_id: quotationId,
    from_status: currentStatus,
    to_status: nextStatus,
    note: note || `Status updated from ${currentStatus} to ${nextStatus}.`,
    changed_by: userId,
  });

  await supabase.from("customer_activity").insert({
    business_id: businessId,
    customer_id: existing.customer_id,
    activity_type: "quotation_status_changed",
    description: `Quotation ${existing.quotation_number} marked as ${nextStatus}.`,
    metadata: {
      quotation_id: quotationId,
      from_status: currentStatus,
      to_status: nextStatus,
    },
  });

  return { data: updated as QuotationRecord, error: null };
}

export async function deleteDraftQuotation(
  supabase: SupabaseClient,
  businessId: string,
  quotationId: string
): Promise<ServiceResult<boolean>> {
  const { data: existing, error: fetchErr } = await supabase
    .from("quotations")
    .select("id, status")
    .eq("id", quotationId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { data: null, error: "Quotation not found." };
  }
  if (existing.status !== "draft") {
    return {
      data: null,
      error: "Only draft quotations can be deleted.",
    };
  }

  const { error: delErr } = await supabase
    .from("quotations")
    .delete()
    .eq("id", quotationId)
    .eq("business_id", businessId)
    .eq("status", "draft");

  if (delErr) {
    return { data: null, error: delErr.message };
  }

  return { data: true, error: null };
}

export async function duplicateQuotation(
  supabase: SupabaseClient,
  businessId: string,
  quotationId: string,
  userId: string
): Promise<ServiceResult<QuotationRecord>> {
  const { data: source, error: fetchErr } = await getQuotationById(
    supabase,
    businessId,
    quotationId
  );
  if (fetchErr || !source) {
    return { data: null, error: fetchErr ?? "Source quotation not found." };
  }

  const today = new Date().toISOString().slice(0, 10);
  const validUntilDate = new Date(Date.now() + 15 * 86400000)
    .toISOString()
    .slice(0, 10);

  const { data: cloned, error: cloneErr } = await supabase
    .from("quotations")
    .insert({
      business_id: businessId,
      customer_id: source.customer_id,
      quotation_number: "",
      quotation_date: today,
      valid_until: validUntilDate,
      status: "draft",
      tax_mode: source.tax_mode,
      customer_snapshot: source.customer_snapshot,
      business_snapshot: source.business_snapshot,
      subtotal: source.subtotal,
      item_discount_total: source.item_discount_total,
      customer_discount_percentage: source.customer_discount_percentage,
      customer_discount_amount: source.customer_discount_amount,
      additional_discount: source.additional_discount,
      taxable_amount: source.taxable_amount,
      cgst_amount: source.cgst_amount,
      sgst_amount: source.sgst_amount,
      igst_amount: source.igst_amount,
      total_tax: source.total_tax,
      shipping_charges: source.shipping_charges,
      adjustment_amount: source.adjustment_amount,
      grand_total: source.grand_total,
      notes: source.notes,
      terms_and_conditions: source.terms_and_conditions,
      payment_terms_snapshot: source.payment_terms_snapshot,
      place_of_supply: source.place_of_supply,
      created_by: userId,
    })
    .select("*")
    .single();

  if (cloneErr || !cloned) {
    return { data: null, error: cloneErr?.message ?? "Failed to duplicate quotation." };
  }

  const sourceItems = source.items ?? [];
  if (sourceItems.length > 0) {
    const clonedItems = sourceItems.map((item) => ({
      business_id: businessId,
      quotation_id: cloned.id,
      product_id: item.product_id,
      variant_id: item.variant_id,
      product_name_snapshot: item.product_name_snapshot,
      sku_snapshot: item.sku_snapshot,
      variant_description_snapshot: item.variant_description_snapshot,
      unit_snapshot: item.unit_snapshot,
      quantity: item.quantity,
      unit_price: item.unit_price,
      original_unit_price: item.original_unit_price,
      is_price_overridden: item.is_price_overridden,
      item_discount_percentage: item.item_discount_percentage,
      item_discount_amount: item.item_discount_amount,
      taxable_amount: item.taxable_amount,
      gst_rate: item.gst_rate,
      cgst_amount: item.cgst_amount,
      sgst_amount: item.sgst_amount,
      igst_amount: item.igst_amount,
      total_amount: item.total_amount,
      specifications_snapshot: item.specifications_snapshot,
    }));
    await supabase.from("quotation_items").insert(clonedItems);
  }

  await supabase.from("quotation_status_history").insert({
    business_id: businessId,
    quotation_id: cloned.id,
    from_status: null,
    to_status: "draft",
    note: `Duplicated from ${source.quotation_number}.`,
    changed_by: userId,
  });

  return getQuotationById(supabase, businessId, cloned.id);
}
