import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  BusinessSnapshot,
  CustomerRecord,
  CustomerSnapshot,
  OrderDbStatus,
  OrderPriority,
  OrderRecord,
  OrderStatusHistoryRecord,
  ProductPricingTierRecord,
  ProductRecord,
  ProductVariantRecord,
  TaxMode,
} from "@/types/domain";
import type { BusinessRecord } from "@/lib/auth/workspace";
import { resolveWholesaleUnitPrice } from "@/lib/products/pricing";
import {
  formatPaymentTerms,
  getCustomerDisplayName,
} from "@/lib/customers/validation";
import { calculateOrderTotals, roundCurrency } from "./calculations";
import {
  canEditOrderLineItems,
  canEditOrderOperationalDetails,
  isValidOrderPriority,
  isValidOrderStatusTransition,
  validateOrderDateInputs,
} from "./validation";

export interface OrderItemCreateInput {
  product_id: string;
  variant_id?: string | null;
  quantity: number;
  unit_price?: number | null;
  item_discount_percent: number;
  gst_rate: number;
}

export interface OrderCreateInput {
  customer_id: string;
  order_date: string;
  expected_delivery_date?: string | null;
  priority: OrderPriority;
  tax_mode: TaxMode;
  customer_discount_percentage: number;
  additional_discount_total: number;
  shipping_charges: number;
  adjustment_amount: number;
  place_of_supply?: string | null;
  notes?: string | null;
  internal_notes?: string | null;
  items: OrderItemCreateInput[];
}

export interface OrderUpdateInput {
  expected_delivery_date?: string | null;
  actual_delivery_date?: string | null;
  priority?: OrderPriority;
  notes?: string | null;
  internal_notes?: string | null;
  // Line-item & commercial fields only permitted while status === 'pending'
  tax_mode?: TaxMode;
  customer_discount_percentage?: number;
  additional_discount_total?: number;
  shipping_charges?: number;
  adjustment_amount?: number;
  place_of_supply?: string | null;
  items?: OrderItemCreateInput[];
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

async function resolveAndValidateOrderItems(
  supabase: SupabaseClient,
  businessId: string,
  items: OrderItemCreateInput[],
  commercial: {
    customer_discount_percentage: number;
    additional_discount_total: number;
    shipping_charges: number;
    adjustment_amount: number;
    tax_mode: TaxMode;
  }
) {
  if (!items || items.length === 0) {
    return { error: "At least one product item is required.", resolved: null };
  }

  const productIds = Array.from(new Set(items.map((i) => i.product_id)));
  const { data: products, error: prodErr } = await supabase
    .from("products")
    .select(
      `
      *,
      variants:product_variants(*),
      pricing_tiers:product_pricing_tiers(*)
    `
    )
    .eq("business_id", businessId)
    .in("id", productIds);

  if (prodErr || !products) {
    return { error: "Failed to load products for order.", resolved: null };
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

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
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
      itemDiscountPct: Number(item.item_discount_percent) || 0,
      gstRate: Number(item.gst_rate ?? product.gst_rate ?? 18),
    });
  }

  const totals = calculateOrderTotals({
    items: resolvedLineMeta.map((m) => ({
      quantity: m.quantity,
      unit_price: m.appliedUnitPrice,
      item_discount_percentage: m.itemDiscountPct,
      gst_rate: m.gstRate,
    })),
    customer_discount_percentage: commercial.customer_discount_percentage,
    additional_discount: commercial.additional_discount_total,
    shipping_charges: commercial.shipping_charges,
    adjustment_amount: commercial.adjustment_amount,
    tax_mode: commercial.tax_mode,
  });

  return { error: null, resolved: { totals, resolvedLineMeta } };
}

export async function convertQuotationToOrder(
  supabase: SupabaseClient,
  businessId: string,
  quotationId: string,
  params: {
    expected_delivery_date?: string | null;
    priority?: OrderPriority;
    notes?: string | null;
    internal_notes?: string | null;
  } = {}
): Promise<ServiceResult<{ order: OrderRecord; alreadyExisted: boolean }>> {
  const priority = params.priority ?? "normal";
  if (!isValidOrderPriority(priority)) {
    return { data: null, error: "Invalid order priority." };
  }

  const { data: rpcRes, error: rpcErr } = await supabase.rpc(
    "convert_quotation_to_order",
    {
      p_business_id: businessId,
      p_quotation_id: quotationId,
      p_expected_delivery_date: params.expected_delivery_date || null,
      p_priority: priority,
      p_notes: params.notes?.trim() || null,
      p_internal_notes: params.internal_notes?.trim() || null,
    }
  );

  if (rpcErr || !rpcRes) {
    return {
      data: null,
      error: rpcErr?.message ?? "Failed to convert quotation to order.",
    };
  }

  const payload = rpcRes as { order_id: string; already_existed: boolean };
  const orderRes = await getOrderById(supabase, businessId, payload.order_id);
  if (orderRes.error || !orderRes.data) {
    return { data: null, error: orderRes.error ?? "Order not found." };
  }

  return {
    data: {
      order: orderRes.data,
      alreadyExisted: Boolean(payload.already_existed),
    },
    error: null,
  };
}

export async function createManualOrder(
  supabase: SupabaseClient,
  business: BusinessRecord,
  userId: string,
  input: OrderCreateInput
): Promise<ServiceResult<OrderRecord>> {
  if (!input.customer_id) {
    return { data: null, error: "Customer is required." };
  }
  if (!isValidOrderPriority(input.priority)) {
    return { data: null, error: "Invalid priority." };
  }
  const dateErr = validateOrderDateInputs({
    order_date: input.order_date,
    expected_delivery_date: input.expected_delivery_date,
  });
  if (dateErr) {
    return { data: null, error: dateErr };
  }

  const { data: customer, error: custErr } = await supabase
    .from("customers")
    .select("*")
    .eq("id", input.customer_id)
    .eq("business_id", business.id)
    .maybeSingle();

  if (custErr || !customer) {
    return {
      data: null,
      error: "Selected customer not found in this business.",
    };
  }

  const { error: itemsValErr, resolved } = await resolveAndValidateOrderItems(
    supabase,
    business.id,
    input.items,
    {
      customer_discount_percentage: input.customer_discount_percentage,
      additional_discount_total: input.additional_discount_total,
      shipping_charges: input.shipping_charges,
      adjustment_amount: input.adjustment_amount,
      tax_mode: input.tax_mode,
    }
  );
  if (itemsValErr || !resolved) {
    return { data: null, error: itemsValErr ?? "Invalid order items." };
  }

  const customerSnapshot = buildCustomerSnapshot(customer as CustomerRecord);
  const businessSnapshot = buildBusinessSnapshot(business);
  const { totals, resolvedLineMeta } = resolved;

  const { data: order, error: ordErr } = await supabase
    .from("orders")
    .insert({
      business_id: business.id,
      customer_id: customer.id,
      quotation_id: null,
      order_number: "",
      order_date: input.order_date,
      expected_delivery_date: input.expected_delivery_date || null,
      status: "pending",
      priority: input.priority,
      customer_snapshot: customerSnapshot,
      business_snapshot: businessSnapshot,
      subtotal: totals.subtotal,
      item_discount_total: totals.item_discount_total,
      customer_discount_percentage: totals.customer_discount_percentage,
      customer_discount_total: totals.customer_discount_amount,
      additional_discount_total: totals.additional_discount,
      shipping_charges: totals.shipping_charges,
      adjustment_amount: totals.adjustment_amount,
      taxable_amount: totals.taxable_amount,
      cgst_total: totals.cgst_amount,
      sgst_total: totals.sgst_amount,
      igst_total: totals.igst_amount,
      total_tax: totals.total_tax,
      grand_total: totals.grand_total,
      tax_mode: input.tax_mode,
      place_of_supply:
        input.place_of_supply?.trim() || customerSnapshot.shipping_state || null,
      payment_terms_snapshot: customerSnapshot.payment_terms_label,
      notes: input.notes?.trim() || null,
      internal_notes: input.internal_notes?.trim() || null,
      created_by: userId,
    })
    .select("*")
    .single();

  if (ordErr || !order) {
    return { data: null, error: ordErr?.message ?? "Failed to create order." };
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
      order_id: order.id,
      product_id: meta.product.id,
      variant_id: meta.variant?.id ?? null,
      product_name_snapshot: meta.product.name,
      product_sku_snapshot: meta.variant?.sku ?? meta.product.sku,
      variant_snapshot: variantDesc,
      unit_snapshot: meta.product.unit,
      specifications_snapshot: meta.product.attributes ?? {},
      quantity: calc.quantity,
      original_unit_price: meta.originalUnitPrice,
      unit_price: calc.unit_price,
      is_price_overridden: meta.isPriceOverridden,
      item_discount_percent: calc.item_discount_percentage,
      item_discount_amount: calc.item_discount_amount,
      gst_rate: calc.gst_rate,
      taxable_amount: calc.taxable_amount,
      cgst_amount: calc.cgst_amount,
      sgst_amount: calc.sgst_amount,
      igst_amount: calc.igst_amount,
      line_total: calc.total_amount,
    };
  });

  const { error: insItemsErr } = await supabase
    .from("order_items")
    .insert(itemRows);
  if (insItemsErr) {
    return { data: null, error: insItemsErr.message };
  }

  await supabase.from("order_status_history").insert({
    business_id: business.id,
    order_id: order.id,
    from_status: null,
    to_status: "pending",
    note: "Manual order created.",
    changed_by: userId,
  });

  await supabase.from("customer_activity").insert({
    business_id: business.id,
    customer_id: customer.id,
    activity_type: "order_created",
    description: `Order ${order.order_number} created (INR ${totals.grand_total.toLocaleString("en-IN")}).`,
    metadata: {
      order_id: order.id,
      order_number: order.order_number,
      grand_total: totals.grand_total,
    },
  });

  return getOrderById(supabase, business.id, order.id);
}

export async function getOrders(
  supabase: SupabaseClient,
  businessId: string,
  params: {
    search?: string;
    status?: "all" | OrderDbStatus;
    priority?: "all" | OrderPriority;
    dateFrom?: string;
    dateTo?: string;
    sort?: "newest" | "oldest" | "highest_value";
    page?: number;
    pageSize?: number;
  } = {}
): Promise<ServiceResult<{ items: OrderRecord[]; totalCount: number }>> {
  const {
    search = "",
    status = "all",
    priority = "all",
    dateFrom = "",
    dateTo = "",
    sort = "newest",
    page = 1,
    pageSize = 10,
  } = params;

  let query = supabase
    .from("orders")
    .select(
      `
      *,
      items:order_items(id),
      quotation:quotations(quotation_number)
    `,
      { count: "exact" }
    )
    .eq("business_id", businessId);

  if (sort === "oldest") {
    query = query.order("created_at", { ascending: true });
  } else if (sort === "highest_value") {
    query = query.order("grand_total", { ascending: false });
  } else {
    query = query.order("created_at", { ascending: false });
  }

  if (status !== "all") query = query.eq("status", status);
  if (priority !== "all") query = query.eq("priority", priority);
  if (dateFrom) query = query.gte("order_date", dateFrom);
  if (dateTo) query = query.lte("order_date", dateTo);
  if (search.trim()) {
    const term = search.trim();
    query = query.or(
      `order_number.ilike.%${term}%,customer_snapshot->>display_name.ilike.%${term}%,customer_snapshot->>company_name.ilike.%${term}%`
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
      items: (data as OrderRecord[]) ?? [],
      totalCount: count ?? 0,
    },
    error: null,
  };
}

export async function getOrderById(
  supabase: SupabaseClient,
  businessId: string,
  orderId: string
): Promise<ServiceResult<OrderRecord>> {
  const { data, error } = await supabase
    .from("orders")
    .select(
      `
      *,
      items:order_items(*),
      status_history:order_status_history(*),
      quotation:quotations(quotation_number)
    `
    )
    .eq("id", orderId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (error) {
    return { data: null, error: error.message };
  }
  if (!data) {
    return { data: null, error: "Order not found." };
  }

  const history = (
    (data.status_history as OrderStatusHistoryRecord[]) ?? []
  ).sort((a, b) => b.created_at.localeCompare(a.created_at));

  return {
    data: {
      ...(data as OrderRecord),
      status_history: history,
    },
    error: null,
  };
}

export async function getOrdersByCustomerId(
  supabase: SupabaseClient,
  businessId: string,
  customerId: string
): Promise<ServiceResult<OrderRecord[]>> {
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, order_date, expected_delivery_date, status, priority, grand_total"
    )
    .eq("business_id", businessId)
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return { data: null, error: error.message };
  }

  return { data: (data as OrderRecord[]) ?? [], error: null };
}

export async function updateOrder(
  supabase: SupabaseClient,
  business: BusinessRecord,
  orderId: string,
  input: OrderUpdateInput
): Promise<ServiceResult<OrderRecord>> {
  const { data: existing, error: fetchErr } = await supabase
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .eq("business_id", business.id)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { data: null, error: "Order not found." };
  }

  const currentStatus = existing.status as OrderDbStatus;
  if (!canEditOrderOperationalDetails(currentStatus)) {
    return {
      data: null,
      error: `Orders in '${currentStatus}' status are read-only.`,
    };
  }

  if (input.priority && !isValidOrderPriority(input.priority)) {
    return { data: null, error: "Invalid priority." };
  }

  const dateErr = validateOrderDateInputs({
    order_date: existing.order_date,
    expected_delivery_date:
      input.expected_delivery_date !== undefined
        ? input.expected_delivery_date
        : existing.expected_delivery_date,
    actual_delivery_date:
      input.actual_delivery_date !== undefined
        ? input.actual_delivery_date
        : existing.actual_delivery_date,
  });
  if (dateErr) {
    return { data: null, error: dateErr };
  }

  const updateFields: Record<string, unknown> = {};
  if (input.expected_delivery_date !== undefined) {
    updateFields.expected_delivery_date = input.expected_delivery_date || null;
  }
  if (input.actual_delivery_date !== undefined) {
    updateFields.actual_delivery_date = input.actual_delivery_date || null;
  }
  if (input.priority !== undefined) {
    updateFields.priority = input.priority;
  }
  if (input.notes !== undefined) {
    updateFields.notes = input.notes?.trim() || null;
  }
  if (input.internal_notes !== undefined) {
    updateFields.internal_notes = input.internal_notes?.trim() || null;
  }

  const attemptingCommercialEdit = input.items !== undefined;
  if (attemptingCommercialEdit && !canEditOrderLineItems(currentStatus)) {
    return {
      data: null,
      error:
        "Commercial line items and pricing can only be edited while the order is Pending.",
    };
  }

  if (attemptingCommercialEdit && input.items) {
    const taxMode = (input.tax_mode ?? existing.tax_mode) as TaxMode;
    const custDisc =
      input.customer_discount_percentage ??
      Number(existing.customer_discount_percentage);
    const addDisc =
      input.additional_discount_total ??
      Number(existing.additional_discount_total);
    const shipping =
      input.shipping_charges ?? Number(existing.shipping_charges);
    const adjustment =
      input.adjustment_amount ?? Number(existing.adjustment_amount);

    const { error: itemsValErr, resolved } = await resolveAndValidateOrderItems(
      supabase,
      business.id,
      input.items,
      {
        customer_discount_percentage: custDisc,
        additional_discount_total: addDisc,
        shipping_charges: shipping,
        adjustment_amount: adjustment,
        tax_mode: taxMode,
      }
    );
    if (itemsValErr || !resolved) {
      return { data: null, error: itemsValErr ?? "Invalid order items." };
    }

    const { totals, resolvedLineMeta } = resolved;
    Object.assign(updateFields, {
      subtotal: totals.subtotal,
      item_discount_total: totals.item_discount_total,
      customer_discount_percentage: totals.customer_discount_percentage,
      customer_discount_total: totals.customer_discount_amount,
      additional_discount_total: totals.additional_discount,
      shipping_charges: totals.shipping_charges,
      adjustment_amount: totals.adjustment_amount,
      taxable_amount: totals.taxable_amount,
      cgst_total: totals.cgst_amount,
      sgst_total: totals.sgst_amount,
      igst_total: totals.igst_amount,
      total_tax: totals.total_tax,
      grand_total: totals.grand_total,
      tax_mode: taxMode,
      place_of_supply:
        input.place_of_supply !== undefined
          ? input.place_of_supply?.trim() || null
          : existing.place_of_supply,
    });

    await supabase
      .from("order_items")
      .delete()
      .eq("order_id", orderId)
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
        order_id: orderId,
        product_id: meta.product.id,
        variant_id: meta.variant?.id ?? null,
        product_name_snapshot: meta.product.name,
        product_sku_snapshot: meta.variant?.sku ?? meta.product.sku,
        variant_snapshot: variantDesc,
        unit_snapshot: meta.product.unit,
        specifications_snapshot: meta.product.attributes ?? {},
        quantity: calc.quantity,
        original_unit_price: meta.originalUnitPrice,
        unit_price: calc.unit_price,
        is_price_overridden: meta.isPriceOverridden,
        item_discount_percent: calc.item_discount_percentage,
        item_discount_amount: calc.item_discount_amount,
        gst_rate: calc.gst_rate,
        taxable_amount: calc.taxable_amount,
        cgst_amount: calc.cgst_amount,
        sgst_amount: calc.sgst_amount,
        igst_amount: calc.igst_amount,
        line_total: calc.total_amount,
      };
    });

    const { error: insErr } = await supabase
      .from("order_items")
      .insert(itemRows);
    if (insErr) {
      return { data: null, error: insErr.message };
    }
  }

  if (Object.keys(updateFields).length > 0) {
    const { error: updErr } = await supabase
      .from("orders")
      .update(updateFields)
      .eq("id", orderId)
      .eq("business_id", business.id);
    if (updErr) {
      return { data: null, error: updErr.message };
    }
  }

  return getOrderById(supabase, business.id, orderId);
}

export async function updateOrderStatus(
  supabase: SupabaseClient,
  businessId: string,
  orderId: string,
  userId: string,
  nextStatus: OrderDbStatus,
  note?: string
): Promise<ServiceResult<OrderRecord>> {
  const { data: existing, error: fetchErr } = await supabase
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { data: null, error: "Order not found." };
  }

  const currentStatus = existing.status as OrderDbStatus;
  if (!isValidOrderStatusTransition(currentStatus, nextStatus)) {
    return {
      data: null,
      error: `Invalid order status transition from '${currentStatus}' to '${nextStatus}'.`,
    };
  }

  const updateData: Record<string, unknown> = { status: nextStatus };
  if (nextStatus === "delivered" && !existing.actual_delivery_date) {
    updateData.actual_delivery_date = new Date().toISOString().slice(0, 10);
  }

  const { error: updErr } = await supabase
    .from("orders")
    .update(updateData)
    .eq("id", orderId)
    .eq("business_id", businessId);

  if (updErr) {
    return { data: null, error: updErr.message };
  }

  await supabase.from("order_status_history").insert({
    business_id: businessId,
    order_id: orderId,
    from_status: currentStatus,
    to_status: nextStatus,
    note: note?.trim() || `Status updated from ${currentStatus} to ${nextStatus}.`,
    changed_by: userId,
  });

  await supabase.from("customer_activity").insert({
    business_id: businessId,
    customer_id: existing.customer_id,
    activity_type: "order_status_changed",
    description: `Order ${existing.order_number} marked as ${nextStatus}.`,
    metadata: {
      order_id: orderId,
      from_status: currentStatus,
      to_status: nextStatus,
    },
  });

  return getOrderById(supabase, businessId, orderId);
}
