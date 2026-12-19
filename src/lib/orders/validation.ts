import type { OrderDbStatus, OrderPriority } from "@/types/domain";

const ALLOWED_ORDER_TRANSITIONS: Record<OrderDbStatus, OrderDbStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["dispatched", "cancelled"],
  dispatched: ["delivered"],
  delivered: [],
  cancelled: [],
};

export function formatOrderNumber(year: number, seq: number): string {
  return `ORD-${year}-${String(seq).padStart(4, "0")}`;
}

export function isValidOrderStatusTransition(
  fromStatus: OrderDbStatus,
  toStatus: OrderDbStatus
): boolean {
  return ALLOWED_ORDER_TRANSITIONS[fromStatus]?.includes(toStatus) ?? false;
}

export function getAllowedNextOrderStatuses(
  currentStatus: OrderDbStatus
): OrderDbStatus[] {
  return ALLOWED_ORDER_TRANSITIONS[currentStatus] ?? [];
}

export function canEditOrderLineItems(status: OrderDbStatus): boolean {
  return status === "pending";
}

export function canEditOrderOperationalDetails(status: OrderDbStatus): boolean {
  return status !== "delivered" && status !== "cancelled";
}

export function isValidOrderPriority(priority: string): priority is OrderPriority {
  return priority === "normal" || priority === "high" || priority === "urgent";
}

export function validateOrderDateInputs(params: {
  order_date: string;
  expected_delivery_date?: string | null;
  actual_delivery_date?: string | null;
}): string | null {
  const { order_date, expected_delivery_date, actual_delivery_date } = params;
  if (!order_date) {
    return "Order date is required.";
  }
  if (expected_delivery_date && expected_delivery_date < order_date) {
    return "Expected delivery date cannot be earlier than order date.";
  }
  if (actual_delivery_date && actual_delivery_date < order_date) {
    return "Actual delivery date cannot be earlier than order date.";
  }
  return null;
}
