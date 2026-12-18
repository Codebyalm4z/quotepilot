export interface PricingTierInput {
  min_qty: number;
  max_qty: number | null;
  unit_price: number;
  variant_id?: string | null;
}

/**
 * Resolves the effective wholesale unit price from supplier-defined pricing tiers.
 * Variant-specific tiers take precedence over product-level tiers when variantId is supplied.
 */
export function resolveWholesaleUnitPrice(params: {
  basePrice: number;
  variantPrice?: number | null;
  tiers: PricingTierInput[];
  quantity: number;
  variantId?: string | null;
}): number {
  const { basePrice, variantPrice, tiers, quantity, variantId } = params;
  const fallbackPrice = variantPrice ?? basePrice;

  const matchingTiers = tiers.filter((tier) => {
    const scopeMatches = variantId
      ? tier.variant_id === variantId || !tier.variant_id
      : !tier.variant_id;
    const minOk = quantity >= tier.min_qty;
    const maxOk = tier.max_qty === null || quantity <= tier.max_qty;
    return scopeMatches && minOk && maxOk;
  });

  if (matchingTiers.length === 0) {
    return fallbackPrice;
  }

  // Prefer variant-specific tier first, then highest min_qty
  matchingTiers.sort((a, b) => {
    const aVar = variantId && a.variant_id === variantId ? 1 : 0;
    const bVar = variantId && b.variant_id === variantId ? 1 : 0;
    if (aVar !== bVar) return bVar - aVar;
    return b.min_qty - a.min_qty;
  });

  return matchingTiers[0].unit_price;
}

export function validatePricingTiers(tiers: PricingTierInput[]): string | null {
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    if (!Number.isFinite(t.min_qty) || t.min_qty < 1) {
      return `Tier ${i + 1}: Minimum quantity must be at least 1.`;
    }
    if (t.max_qty !== null && (!Number.isFinite(t.max_qty) || t.max_qty < t.min_qty)) {
      return `Tier ${i + 1}: Maximum quantity must be >= minimum quantity.`;
    }
    if (!Number.isFinite(t.unit_price) || t.unit_price < 0) {
      return `Tier ${i + 1}: Unit price must be 0 or greater.`;
    }
  }
  return null;
}
