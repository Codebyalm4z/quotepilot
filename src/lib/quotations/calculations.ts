import { QuotationDbStatus, TaxMode } from "@/types/domain";

/**
 * Converts a rupee amount to integer paise for deterministic rounding.
 */
export function toPaise(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round((amount + Number.EPSILON) * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function roundCurrency(amount: number): number {
  return fromPaise(toPaise(amount));
}

export function formatInr(amount: number): string {
  return `INR ${roundCurrency(amount).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatQuotationNumber(year: number, seq: number): string {
  return `QP-${year}-${String(seq).padStart(4, "0")}`;
}

/**
 * Determines GST mode from supplier business state and customer place of supply.
 * Returns null mode with an explanation when state information is missing so the UI
 * asks the user rather than guessing intra-state.
 */
export function determineGstMode(
  businessState?: string | null,
  placeOfSupply?: string | null
): { mode: TaxMode | null; missingReason: string | null } {
  const biz = businessState?.trim().toLowerCase() ?? "";
  const pos = placeOfSupply?.trim().toLowerCase() ?? "";

  if (!biz) {
    return {
      mode: null,
      missingReason:
        "Business registration state is missing. Complete it in Settings or select the GST treatment manually.",
    };
  }
  if (!pos) {
    return {
      mode: null,
      missingReason:
        "Place of supply (customer state) is missing. Enter Place of Supply or select the GST treatment manually.",
    };
  }

  return {
    mode: biz === pos ? "cgst_sgst" : "igst",
    missingReason: null,
  };
}

export interface QuotationLineInput {
  quantity: number;
  unit_price: number;
  item_discount_percentage: number;
  gst_rate: number;
}

export interface CalculatedQuotationLine {
  quantity: number;
  unit_price: number;
  gross_amount: number;
  item_discount_percentage: number;
  item_discount_amount: number;
  taxable_amount: number;
  gst_rate: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total_amount: number;
}

export interface CalculatedQuotationTotals {
  lines: CalculatedQuotationLine[];
  subtotal: number;
  item_discount_total: number;
  customer_discount_percentage: number;
  customer_discount_amount: number;
  additional_discount: number;
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total_tax: number;
  shipping_charges: number;
  adjustment_amount: number;
  grand_total: number;
}

export function calculateQuotationTotals(params: {
  items: QuotationLineInput[];
  customer_discount_percentage: number;
  additional_discount: number;
  shipping_charges: number;
  adjustment_amount: number;
  tax_mode: TaxMode;
}): CalculatedQuotationTotals {
  const {
    items,
    customer_discount_percentage,
    additional_discount,
    shipping_charges,
    adjustment_amount,
    tax_mode,
  } = params;

  const custDiscPct = Math.min(100, Math.max(0, roundCurrency(customer_discount_percentage)));
  const addDiscRaw = Math.max(0, roundCurrency(additional_discount));
  const shipping = Math.max(0, roundCurrency(shipping_charges));
  const adjustment = roundCurrency(adjustment_amount);

  const prelimLines = items.map((item) => {
    const qty = Math.max(1, Math.floor(item.quantity));
    const unitPrice = Math.max(0, roundCurrency(item.unit_price));
    const itemDiscPct = Math.min(100, Math.max(0, roundCurrency(item.item_discount_percentage)));
    const gstRate = Math.min(100, Math.max(0, roundCurrency(item.gst_rate)));

    const grossPaise = toPaise(unitPrice) * qty;
    const itemDiscPaise = Math.round((grossPaise * itemDiscPct) / 100);
    const netPaise = Math.max(0, grossPaise - itemDiscPaise);

    return {
      qty,
      unitPrice,
      grossPaise,
      itemDiscPct,
      itemDiscPaise,
      netPaise,
      gstRate,
    };
  });

  const subtotalPaise = prelimLines.reduce((acc, l) => acc + l.grossPaise, 0);
  const itemDiscTotalPaise = prelimLines.reduce((acc, l) => acc + l.itemDiscPaise, 0);
  const afterItemDiscPaise = Math.max(0, subtotalPaise - itemDiscTotalPaise);

  // Customer discount applies once on post-item-discount subtotal (prevents double-discounting)
  const customerDiscPaise = Math.round((afterItemDiscPaise * custDiscPct) / 100);
  const afterCustDiscPaise = Math.max(0, afterItemDiscPaise - customerDiscPaise);

  const addDiscPaise = Math.min(toPaise(addDiscRaw), afterCustDiscPaise);
  const totalQuoteLevelDiscPaise = customerDiscPaise + addDiscPaise;
  const totalTaxablePaise = Math.max(0, afterItemDiscPaise - totalQuoteLevelDiscPaise);

  // Allocate quotation-level discounts proportionally across lines for per-rate GST accuracy
  let allocatedDiscPaise = 0;
  const calculatedLines: CalculatedQuotationLine[] = prelimLines.map((line, idx) => {
    let lineQuoteDiscPaise = 0;
    if (afterItemDiscPaise > 0 && totalQuoteLevelDiscPaise > 0) {
      if (idx === prelimLines.length - 1) {
        lineQuoteDiscPaise = totalQuoteLevelDiscPaise - allocatedDiscPaise;
      } else {
        lineQuoteDiscPaise = Math.round(
          (totalQuoteLevelDiscPaise * line.netPaise) / afterItemDiscPaise
        );
        allocatedDiscPaise += lineQuoteDiscPaise;
      }
    }

    const lineTaxablePaise = Math.max(0, line.netPaise - lineQuoteDiscPaise);
    const lineTaxPaise = Math.round((lineTaxablePaise * line.gstRate) / 100);

    let cgstPaise = 0;
    let sgstPaise = 0;
    let igstPaise = 0;

    if (tax_mode === "cgst_sgst") {
      cgstPaise = Math.floor(lineTaxPaise / 2);
      sgstPaise = lineTaxPaise - cgstPaise;
    } else {
      igstPaise = lineTaxPaise;
    }

    const lineTotalPaise = lineTaxablePaise + lineTaxPaise;

    return {
      quantity: line.qty,
      unit_price: line.unitPrice,
      gross_amount: fromPaise(line.grossPaise),
      item_discount_percentage: line.itemDiscPct,
      item_discount_amount: fromPaise(line.itemDiscPaise),
      taxable_amount: fromPaise(lineTaxablePaise),
      gst_rate: line.gstRate,
      cgst_amount: fromPaise(cgstPaise),
      sgst_amount: fromPaise(sgstPaise),
      igst_amount: fromPaise(igstPaise),
      total_amount: fromPaise(lineTotalPaise),
    };
  });

  const cgstTotalPaise = calculatedLines.reduce((acc, l) => acc + toPaise(l.cgst_amount), 0);
  const sgstTotalPaise = calculatedLines.reduce((acc, l) => acc + toPaise(l.sgst_amount), 0);
  const igstTotalPaise = calculatedLines.reduce((acc, l) => acc + toPaise(l.igst_amount), 0);
  const totalTaxPaise = cgstTotalPaise + sgstTotalPaise + igstTotalPaise;

  const grandTotalPaise = Math.max(
    0,
    totalTaxablePaise + totalTaxPaise + toPaise(shipping) + toPaise(adjustment)
  );

  return {
    lines: calculatedLines,
    subtotal: fromPaise(subtotalPaise),
    item_discount_total: fromPaise(itemDiscTotalPaise),
    customer_discount_percentage: custDiscPct,
    customer_discount_amount: fromPaise(customerDiscPaise),
    additional_discount: fromPaise(addDiscPaise),
    taxable_amount: fromPaise(totalTaxablePaise),
    cgst_amount: fromPaise(cgstTotalPaise),
    sgst_amount: fromPaise(sgstTotalPaise),
    igst_amount: fromPaise(igstTotalPaise),
    total_tax: fromPaise(totalTaxPaise),
    shipping_charges: shipping,
    adjustment_amount: adjustment,
    grand_total: fromPaise(grandTotalPaise),
  };
}

const ALLOWED_STATUS_TRANSITIONS: Record<QuotationDbStatus, QuotationDbStatus[]> = {
  draft: ["sent"],
  sent: ["accepted", "rejected", "expired"],
  accepted: [],
  rejected: [],
  expired: [],
};

export function isValidStatusTransition(
  fromStatus: QuotationDbStatus,
  toStatus: QuotationDbStatus
): boolean {
  return ALLOWED_STATUS_TRANSITIONS[fromStatus]?.includes(toStatus) ?? false;
}

export function isQuotationExpired(
  validUntil: string,
  status: QuotationDbStatus,
  todayIso = new Date().toISOString().slice(0, 10)
): boolean {
  if (status !== "sent") return status === "expired";
  return validUntil < todayIso;
}
