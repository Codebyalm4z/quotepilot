# Architecture

This document describes the implemented architecture of QuotePilot based on the current codebase (`src/`) and PostgreSQL migrations (`supabase/migrations/0001`–`0011`).

## 1. Next.js Application Architecture

QuotePilot uses **Next.js 16.5.3 App Router** with Turbopack, TypeScript (`strict: true`), Tailwind CSS v4, `cacheComponents: true`, and `partialPrefetching: true` (`next.config.ts`).

### Route Groups

| Group / Path | Purpose | Rendering & Protection |
| --- | --- | --- |
| `/` | Public landing page | Static (`○`) |
| `/(auth)/login`, `/signup`, `/forgot-password`, `/reset-password` | Authentication flows | Static (`○`); signed-in users redirected to `/dashboard` by `src/proxy.ts` (except `/reset-password`) |
| `/auth/callback` | Exchanges Supabase auth code for session | Dynamic route handler (`ƒ`) |
| `/onboarding` | Initial business workspace setup | Partial Prerender (`◐`) with `<Suspense>` around `OnboardingGate` |
| `/(dashboard)/layout.tsx` | Shared `AppShell` and sidebar | Wraps `AuthenticatedShell` in `<Suspense>` |
| `/(dashboard)/dashboard` | Live metrics, recent quotations, recent orders | Partial Prerender (`◐`) with `<Suspense>` around `DashboardData` |
| `/(dashboard)/products`, `/customers`, `/quotations`, `/orders`, `/enquiries`, `/settings` | Core SaaS modules | Partial Prerender (`◐`); each wraps its async server loader in `<Suspense fallback={<TableSkeleton ... />}>` |
| `/api/*` | Server-authoritative REST handlers | Dynamic (`ƒ`), authenticated via `getAuthenticatedWorkspace()` |

### Cache Components & Instant Navigation Pattern

Because `cacheComponents: true` and `partialPrefetching: true` are enabled in `next.config.ts`, calling `supabase.auth.getUser()` after `await cookies()` can trigger a `Date.now()` read inside `@supabase/auth-js` during runtime prerendering. To satisfy Next.js 16.5.3 without disabling Cache Components or Partial Prefetching:

- `getAuthenticatedWorkspace()` (`src/lib/auth/workspace.ts`) calls `await io()` from `next/cache` before creating the Supabase server client.
- Every Server Component that calls `getAuthenticatedWorkspace()` runs inside a `<Suspense>` boundary (`AuthenticatedShell`, `OnboardingGate`, and each dashboard page's inner async content component).
- In API Route Handlers, `io()` resolves immediately.

## 2. Authentication Flow

1. **Request Proxy (`src/proxy.ts`):** Runs on matched routes using `@supabase/ssr` (`createServerClient`). It refreshes session cookies and checks `supabase.auth.getUser()`.
   - Unauthenticated access to `/dashboard`, `/products`, `/customers`, `/quotations`, `/orders`, `/enquiries`, `/settings`, or `/onboarding` redirects to `/login?next=<pathname>`.
   - Authenticated access to `/login`, `/signup`, or `/forgot-password` redirects to `/dashboard`.
2. **Email / Auth Callback (`src/app/auth/callback/route.ts`):** Calls `supabase.auth.exchangeCodeForSession(code)` and redirects to a validated relative `next` path (defaulting to `/dashboard`).
3. **Database Trigger (`handle_new_user` in `0001`):** Automatically creates a row in `public.profiles` when a new Supabase Auth user signs up.
4. **Onboarding (`create_business_workspace` RPC in `0002`):** Atomically creates the `businesses` row, `business_memberships` row (role `owner`), `business_settings` row, and sets `profiles.default_business_id`.

## 3. Multi-Tenant Business Workspace Model

`getAuthenticatedWorkspace()` resolves the active tenant context on the server:

1. Authenticates the user with `supabase.auth.getUser()`.
2. Loads `public.profiles` for `user.id`.
3. Resolves `targetBusinessId` from `profile.default_business_id` if an `active` row exists in `public.business_memberships`; otherwise falls back to the user's earliest active membership.
4. Returns `{ user, profile, business: null, settings: null, role: null }` if the user has no business yet (triggering redirect to `/onboarding`).
5. Fetches `businesses` and `business_settings` scoped to `targetBusinessId` and returns the workspace context.

Implemented roles in `public.business_memberships` are strictly `owner`, `admin`, and `staff` (`check (role in ('owner', 'admin', 'staff'))`). Settings edits are restricted to `owner` and `admin`.

## 4. Supabase Database Architecture

Schema evolution is managed through 11 ordered SQL files in `supabase/migrations/`:

| Migration | Tables / Key Objects |
| --- | --- |
| `0001_initial_multi_tenant_schema.sql` | `businesses`, `profiles`, `business_memberships`, `business_settings`, `handle_updated_at()`, `handle_new_user()` |
| `0002_rls_and_onboarding.sql` | RLS enablement, `is_business_member()`, `is_business_admin()`, `create_business_workspace()` |
| `0003_storage_buckets.sql` | `product-images` and `business-logos` buckets and storage RLS policies |
| `0004_table_grants.sql` | Explicit PostgreSQL table grants for authenticated users |
| `0005_product_catalogue.sql` | `products`, `product_variants`, `product_pricing_tiers` |
| `0006_customer_management.sql` | `business_customer_counters`, `customers`, `customer_activity`, `next_customer_code()`, `assign_customer_code_if_empty()` |
| `0007_quotation_management.sql` | `business_quotation_counters`, `quotations`, `quotation_items`, `quotation_status_history`, `next_quotation_number()`, `assign_quotation_number_if_empty()` |
| `0008_quotation_tenant_integrity.sql` | Composite `(business_id, ...)` unique constraints and foreign keys for quotations, quotation items, and status history |
| `0009_fix_product_delete_with_variant_snapshot.sql` | `clear_quotation_item_refs_on_product_delete()` `BEFORE DELETE` trigger |
| `0010_order_management.sql` | `business_order_counters`, `orders`, `order_items`, `order_status_history`, `next_order_number()`, `clear_order_item_refs_on_product_delete()`, `convert_quotation_to_order()` RPC |
| `0011_ai_enquiry_processing.sql` | `enquiries` table with composite tenant FKs (`customer_id`, `quotation_id`) and `submission_hash` |

### Core Entity Relationships

- `businesses` owns all tenant data via `business_id`.
- `products` has many `product_variants` and many `product_pricing_tiers`.
- `customers` has many `customer_activity` records, many `quotations`, and many `orders`. Deletion is restricted (`RESTRICT`) when quotations or orders reference the customer.
- `quotations` has many `quotation_items` and `quotation_status_history` rows. Deletion of a quotation is restricted (`RESTRICT`) when an order references it.
- `orders` optionally links to one `quotation_id` (enforced one order per accepted quotation). `order_items` and `order_status_history` belong to `orders`. Historical orders cannot be deleted by authenticated users.
- `enquiries` optionally references `customer_id` and `quotation_id` within the same business.

### Snapshot Preservation on Product / Variant Deletion

Line items store point-in-time snapshots (`product_name_snapshot`, `sku_snapshot`, `variant_description_snapshot` / `variant_snapshot`, `unit_snapshot`, `specifications_snapshot`, prices, discounts, and taxes). Because composite foreign keys combine `ON DELETE SET NULL` with `chk_variant_requires_product`, `BEFORE DELETE ON public.products` triggers (`0009` and `0010`) clear both `product_id` and `variant_id` before deletion completes, leaving `business_id`, parent IDs, and historical snapshots intact.

## 5. RLS and Tenant Isolation

- RLS is enabled on every business-related table listed above.
- Helper functions `public.is_business_member(target_business_id)` and `public.is_business_admin(target_business_id)` gate `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies.
- Composite foreign keys (`(business_id, id)` and `(business_id, product_id, id)`) guarantee at the database layer that a quotation, order, enquiry, or line item cannot reference another business's records or a variant belonging to a different product.
- Atomic counters (`business_customer_counters`, `business_quotation_counters`, `business_order_counters`) isolate sequences per business (and per year for `QP-YYYY-XXXX` and `ORD-YYYY-XXXX`).
- Supabase Storage policies allow public `SELECT` on `product-images` and `business-logos` for thumbnail display via public URLs, while `INSERT` and `DELETE` require business membership/admin rights.
- `src/lib/supabase/admin.ts` uses `SUPABASE_SERVICE_ROLE_KEY` and throws if invoked in a browser; it is not imported by any app route or client component.

## 6. Quotation, Order, and Product Pipelines

### Product Variants & SKU Generation
- Industry attributes are defined in `src/lib/products/attributes.ts` (`fashion`, `industrial`, `textile`, `electronics`, `general`).
- `generateVariantSku()` (`src/lib/products/sku.ts`) produces deterministic uppercase SKUs (for example, `SHIRT-001-L-BLK`) with collision suffixing (`-2`, `-3`, ...). Manual overrides are preserved in `ProductFormModal.tsx`.
- `validatePricingTiers()` (`src/lib/products/pricing.ts`) rejects non-integer quantities, negative prices, overlapping ranges, and non-final unlimited tiers.
- `resolveWholesaleUnitPrice()` selects variant-specific tiers ahead of product-level tiers, then highest `min_qty`.

### Quotations & Snapshot Merging
- `src/lib/quotations/service.ts` loads customer and product/variant records scoped to `business.id`, resolves supplier-defined prices, flags manual overrides (`is_price_overridden`), and computes totals via `calculateQuotationTotals()` (`src/lib/quotations/calculations.ts`) using integer paise (`toPaise` / `fromPaise`).
- `buildItemSpecificationsSnapshot()` (`src/lib/products/attributes.ts`) merges parent attributes with selected variant `size`, `colour`, `design`, and custom variant attributes so variant values always override parent defaults.
- Status transitions are validated server-side and recorded in `quotation_status_history`.

### Orders & Conversion RPC
- `convert_quotation_to_order` (`0010`) runs transactionally inside PostgreSQL: locks the quotation row, verifies business membership and `accepted` status, returns an existing order if already converted (preventing duplicates under concurrency), copies snapshots and financials, assigns `ORD-YYYY-XXXX`, and writes the initial `pending` status history entry.
- Manual orders (`src/lib/orders/service.ts`) follow the same server-side recalculation and validation model (`src/lib/orders/validation.ts`, `src/lib/orders/calculations.ts`).
- Status-based editing restrictions (`pending` editable; `confirmed`/`processing` operational updates; `dispatched` delivery updates; `delivered`/`cancelled` read-only) are enforced server-side.

## 7. AI Enquiry Processing Flow

```text
User pastes enquiry (/enquiries)
  -> POST /api/enquiries (authenticated via getAuthenticatedWorkspace)
  -> Per-business in-memory rate limiter (src/lib/ai/rateLimit.ts)
  -> Duplicate submission check via SHA-256 submission_hash
  -> PII redaction (src/lib/ai/privacy.ts)
  -> Prompt-injection-hardened prompt (src/lib/ai/prompts.ts)
  -> Google Gemini REST API call (src/lib/ai/gemini.ts, server-only)
  -> Strict JSON schema validation & hallucinated field stripping (src/lib/ai/validation.ts)
  -> Deterministic matching against business's real Supabase catalogue (src/lib/ai/matching.ts)
  -> Tier price / MOQ / missing info checks (src/lib/ai/service.ts)
  -> Persist structured record in public.enquiries
  -> Human review in EnquiryReviewModal -> optional prefill into QuotationBuilderModal
  -> POST /api/quotations links enquiry_id (preventing duplicate conversion)
```

Gemini never receives another tenant's catalogue and never decides prices, stock, discounts, GST rates, or specifications.

## 8. PDF Generation Flow

- **Quotation PDF (`src/lib/quotations/pdf.ts`):** Exports `buildQuotationPdfDocument()` (returns `jsPDF` instance for direct inspection/testing) and `generateQuotationPdf()` (triggers browser download). Uses `jspdf-autotable` with `showHead: "everyPage"`, `rowPageBreak: "avoid"`, right-aligned financial summary reading persisted quotation fields, conditional `CGST`/`SGST` or `IGST`, optional bank details, Notes and Terms & Conditions, Authorized Signatory block, and `Page X of Y` running footers.
- **Order PDF (`src/lib/orders/pdf.ts`):** Generates customer-facing order PDFs from saved snapshots and excludes `internal_notes`.
- Both modules format currency with ASCII-safe `INR ` to avoid broken glyphs in standard Helvetica PDF fonts.

## 9. API Route Structure

| Method & Route | Purpose |
| --- | --- |
| `GET /auth/callback` | Exchange Supabase auth code for session |
| `GET /api/quotations` | List/search/filter quotations for active business |
| `POST /api/quotations` | Create draft quotation (server-side recalculation; optional enquiry linking) |
| `GET /api/quotations/[id]` | Retrieve quotation with items and status history |
| `PATCH /api/quotations/[id]` | Update draft quotation or perform validated status transition |
| `POST /api/quotations/[id]` | Duplicate quotation into a new draft (where routed) |
| `DELETE /api/quotations/[id]` | Delete draft quotation |
| `POST /api/quotations/[id]/convert-to-order` | Convert accepted quotation to order via `convert_quotation_to_order` RPC |
| `GET /api/orders` | List/search/filter orders for active business |
| `POST /api/orders` | Create manual order (server-side recalculation) |
| `GET /api/orders/[id]` | Retrieve order with items, source quotation link, and status history |
| `PATCH /api/orders/[id]` | Update order subject to status-based editing rules |
| `PATCH /api/orders/[id]/status` | Perform validated order status transition and record history |
| `GET /api/enquiries` | List/search/filter AI enquiries for active business |
| `POST /api/enquiries` | Run AI extraction, catalogue matching, and persist enquiry |
| `GET /api/enquiries/[id]` | Retrieve single enquiry |
| `PATCH /api/enquiries/[id]` | Save human-reviewed extraction edits |
| `DELETE /api/enquiries/[id]` | Delete non-converted enquiry |

All `/api/*` handlers return `401` when unauthenticated and scope all queries and mutations to `workspace.business.id`.
