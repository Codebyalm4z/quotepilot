# QuotePilot Development Status

## Current Status
Pre-release MVP (`0.1.0` in `package.json`). Core Modules 1–8 are implemented and verified across database, RLS, unit, API guard, and build checks. Cloud deployment and SaaS subscription billing are **pending** and have not been configured.

## Development Phase Summary

| Phase | Scope | Status |
| --- | --- | --- |
| Phase 1 | Project Initialization & Application Shell | Complete |
| Phase 2 | Supabase, Authentication, Onboarding, Settings & Multi-Tenant RLS (`0001`–`0004`) | Complete & live-verified |
| Phase 3 | Multi-Industry Product Catalogue, Variants, Pricing Tiers, Storage & CSV (`0005`) | Complete & live-verified |
| Phase 4 | Customer Management, Validation, Atomic Codes & Wholesale Terms (`0006`) | Complete & live-verified |
| Phase 5 | Quotation Builder, GST Engine, Snapshots, Composite FKs & PDF (`0007`–`0009`) | Complete & live-verified |
| Phase 6 | Order Management, Conversion RPC, Status Workflow & Order PDF (`0010`) | Complete & live-verified |
| Phase 7 | AI Enquiry Processing (Gemini REST API, PII Redaction, Matching) (`0011`) | Complete & live-verified |
| Phase 8 | Audit, Security Review, HTTP Guards & Documentation | Complete |
| Post-Phase 8 | Next.js 16.5.3 `io()`/`<Suspense>` fix, variant snapshot fix, PDF redesign, Auto SKU & form UX upgrades, open-source repository documentation | Implemented locally (pending commit/push approval) |

## What Is Implemented

- Authentication (signup, login, logout, password recovery/reset) and protected routes via `src/proxy.ts`
- Transactional workspace onboarding (`create_business_workspace`) and business settings (`owner`/`admin` editable, `staff` read-only)
- Multi-tenant PostgreSQL schema across 11 ordered migrations (`0001`–`0011`) with RLS and composite `(business_id, ...)` foreign keys
- Multi-industry product catalogue (`fashion`: Kurtis, Shirts, Shoes; `industrial`: Steel, Pipes, Valves, Fittings; `textile`; `electronics`; `general`)
- Labeled Product Variants form with collision-safe automatic SKU generation, manual SKU override, and existing SKU preservation
- Labeled Quantity-Based Wholesale Pricing Tiers form with strict overlap/integer/final-unlimited validation
- Product image uploads (`product-images`) and business logos (`business-logos`)
- CSV import template, validation, row-level error preview, and confirmation
- Customer directory with `CUST-XXXX` atomic codes, GSTIN/PAN/PIN/mobile validation, billing/shipping addresses, wholesale discount, payment terms, activity timeline, and quotation/order history
- Quotation Builder with `QP-YYYY-XXXX` atomic numbering, supplier-price tier resolution, integer-paise discounts/CGST+SGST/IGST math, status workflow, duplicate/edit-draft support, and variant-override `specifications_snapshot`
- Redesigned corporate quotation PDF with multi-page table headers, `SKU` non-wrapping layout, hidden empty optional fields, deduplicated shipping address, highlighted `GRAND TOTAL`, Notes/Terms, Authorized Signatory, and `Page X of Y` footers
- Order Management with transactional `convert_quotation_to_order` RPC, `ORD-YYYY-XXXX` numbering, manual order creation, status workflow, status-based editing restrictions, internal notes excluded from Order PDF, and snapshot-preserving delete triggers
- AI Enquiry Processing via server-side Google Gemini API (`gemini-3.5-flash-lite` default), PII redaction, prompt-injection-hardened prompts, strict JSON schema validation, duplicate `submission_hash`, in-memory rate limiting, and deterministic catalogue matching

## What Is Not Yet Implemented

- Live production deployment (for example, Vercel hosting and production Supabase environment)
- SaaS subscription plans, usage metering, and billing
- Team member invitation and staff management UI (roles `owner`, `admin`, and `staff` exist in SQL only)
- Dedicated `/analytics` route (dashboard metrics live at `/dashboard`)
- Online payment processing, WhatsApp Business API integration, and automated email sending
- Shared distributed rate limiter for multi-instance AI enquiry deployments (currently in-memory per server process)
- Committed automated test runner scripts (`package.json` contains `dev`, `build`, `start`, and `lint` only)
- Wiring `buildItemSpecificationsSnapshot()` into manual order creation (`src/lib/orders/service.ts` still copies parent `product.attributes` directly)
- Live GSTN GSTIN verification (current validation checks 15-character Indian syntax only)
- Actual application screenshots inside `docs/screenshots/`

## Verification Summary

### Verified Checks (Phase 8 Baseline)
- **Static Secret & Credential Scan:** PASS (zero hardcoded keys, JWTs, or `sb_secret_` strings in `src/` or `supabase/`; `.env*` ignored by `.gitignore`)
- **Service-Role & Gemini Key Isolation:** PASS (`SUPABASE_SERVICE_ROLE_KEY` isolated to unused `src/lib/supabase/admin.ts`; `GEMINI_API_KEY` isolated to server-side `src/lib/ai/gemini.ts`)
- **Unit Suites (Phases 3–7):** PASS (pricing tiers, CSV validation, customer validation, GST/rounding/numbering/transitions, order rules, AI privacy/schema/matching/rate limiting)
- **Live Supabase Regressions (Phases 3, 4, Migration 0008, 5, 6, 7):** PASS (multi-tenant RLS, composite FK attacks blocked, deletion rules, concurrent numbering & conversion, snapshot immutability, live Gemini `gemini-3.5-flash-lite` extraction)
- **Unauthenticated HTTP & API Guards:** PASS (`26/26` — public routes `200`, protected pages `307 -> /login?next=...`, protected API routes `401`)

### Verified Checks (Post-Phase 8 Upgrades)
- **Next.js 16.5.3 `io()` & `<Suspense>` Fixes:** PASS (`blocking-prerender-current-time` and `blocking-prerender-dynamic` resolved; all 8 authenticated routes compile as Partial Prerender `◐`)
- **Variant Specification Snapshot & Automatic SKU Tests:** PASS (`size: M` parent overridden by `size: L` variant while keeping `material`/`design`; `SHIRT-001-M-BLK`, `SHIRT-001-L-BLK`, `SHIRT-001-XL-BLK`, `KURTI-025-L-RED`, collision suffix `-2`)
- **Pricing Tier Validation & Resolution Tests:** PASS (`10..49 -> 450`, `50..99 -> 420`, `100..null -> 390`; overlapping, negative, non-integer, and non-final unlimited tiers rejected)
- **Sample Quotation PDFs (Visually Inspected via Rendered Page Images):** PASS
  - `Sample A`: 1 page (`Size: L`, `INR 25,200.00` taxable, `INR 630.00` CGST/SGST, `INR 26,460.00` grand total)
  - `Sample B`: 1 page (mixed GST `0%`/`5%`/`12%`/`18%`, IGST, no `"Not provided"`, `SHIRT-001-XL-BLK` on one line)
  - `Sample C`: 4 pages (28 items, repeated headers, `Page X of 4` running footers)

## Known Testing Limitations

- **Interactive Browser QA:** `NOT TESTED` — Chrome remote debugging was unavailable in this environment. Manual visual walkthroughs of authenticated pages (especially the upgraded Product Variants and Pricing Tiers forms and mobile layouts at 375px, 390px, 768px, and 1366px) are recommended before commercial onboarding.
- **Storage Policy Trade-off:** `product-images` and `business-logos` allow public `SELECT` for thumbnail rendering via public URLs, while `INSERT` and `DELETE` remain tenant-isolated.
- **Post-Phase 8 Live DB Run:** The Post-Phase 8 code changes (`attributes.ts`, `sku.ts`, `pricing.ts`, `pdf.ts`, `service.ts`, `ProductFormModal.tsx`, `workspace.ts`, dashboard `<Suspense>` wrappers) were verified via unit tests, PDF rendering, static checks, and dev server route checks; a fresh live Supabase UI save test via the updated `ProductFormModal` has not been executed in a browser.
- **Key Rotation Reminder:** If any API key was previously shared outside `.env.local`, rotate it in Google AI Studio / Supabase Dashboard before any public demo.

## Role Architecture Note

The database enforces three workspace roles in `public.business_memberships`: `owner`, `admin`, and `staff`. No `manager`, `kitchen`, or `waiter` roles exist in this application.
