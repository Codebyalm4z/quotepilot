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
  if (tiers.length === 0) return null;

  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    if (!Number.isFinite(t.min_qty) || !Number.isInteger(t.min_qty) || t.min_qty < 1) {
      return `Tier ${i + 1}: Minimum quantity must be a whole number greater than 0.`;
    }
    if (
      t.max_qty !== null &&
      (!Number.isFinite(t.max_qty) || !Number.isInteger(t.max_qty) || t.max_qty < t.min_qty)
    ) {
      return `Tier ${i + 1}: Maximum quantity must be greater than or equal to minimum quantity.`;
    }
    if (!Number.isFinite(t.unit_price) || t.unit_price < 0) {
      return `Tier ${i + 1}: Unit price cannot be negative.`;
    }
  }

  // Group by scope (product-level vs variant-specific) so scopes don't falsely collide
  const byScope = new Map<string, { tier: PricingTierInput; index: number }[]>();
  tiers.forEach((tier, index) => {
    const scopeKey = tier.variant_id ?? "__product__";
    const list = byScope.get(scopeKey) ?? [];
    list.push({ tier, index });
    byScope.set(scopeKey, list);
  });

  for (const entries of byScope.values()) {
    const sorted = [...entries].sort((a, b) => a.tier.min_qty - b.tier.min_qty);
    for (let i = 0; i < sorted.length; i++) {
      const curr = sorted[i];
      if (curr.tier.max_qty === null && i < sorted.length - 1) {
        return `Tier ${curr.index + 1}: Only the final pricing tier can have an unlimited (blank) maximum quantity.`;
      }
      if (i > 0) {
        const prev = sorted[i - 1];
        if (prev.tier.max_qty === null || curr.tier.min_qty <= prev.tier.max_qty) {
          return `Tier ${curr.index + 1}: Quantity range (${curr.tier.min_qty}–${curr.tier.max_qty ?? "Unlimited"}) overlaps with Tier ${prev.index + 1} (${prev.tier.min_qty}–${prev.tier.max_qty ?? "Unlimited"}).`;
        }
      }
    }
  }

  return null;
}
