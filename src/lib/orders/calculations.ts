// Reuse Phase 5 decimal-safe paise calculations for orders to avoid duplicating logic
export {
  calculateQuotationTotals as calculateOrderTotals,
  determineGstMode,
  formatInr,
  roundCurrency,
  toPaise,
  fromPaise,
} from "@/lib/quotations/calculations";
