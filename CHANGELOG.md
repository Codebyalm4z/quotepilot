# Changelog

All notable changes to QuotePilot will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions and release dates are intentionally omitted while the project remains in pre-release MVP development.

## [Unreleased]

### Added
- MIT `LICENSE` (`Copyright (c) 2026 Almaz Mansuri`)
- Open-source and technical documentation: `ARCHITECTURE.md`, `ENVIRONMENT.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, and `docs/screenshots/README.md`
- GitHub templates: `.github/ISSUE_TEMPLATE/bug_report.yml`, `.github/ISSUE_TEMPLATE/feature_request.yml`, and `.github/pull_request_template.md`
- Deterministic, collision-safe automatic variant SKU generator (`src/lib/products/sku.ts`) with uppercase normalization, colour abbreviations, duplicate suffixing, and manual override preservation
- Reusable `buildItemSpecificationsSnapshot()` helper (`src/lib/products/attributes.ts`) to merge parent product attributes with selected variant overrides
- `buildQuotationPdfDocument()` export (`src/lib/quotations/pdf.ts`) supporting direct programmatic PDF verification

### Changed
- Redesigned `README.md` with full product overview, supported industries, detailed feature descriptions, architecture summary, directory tree, setup and migration guide, security architecture, limitations, deployment preparation notes, and roadmap
- Redesigned quotation PDF (`src/lib/quotations/pdf.ts`) with QuotePilot corporate styling, top indigo accent bar, balanced `BILL TO` / `SHIP TO` cards (deduplicating identical shipping addresses and hiding empty optional fields), widened non-wrapping `SKU` column, multi-page table headers with `rowPageBreak: "avoid"`, right-aligned financial summary with highlighted `GRAND TOTAL`, optional bank details, multiline Notes and Terms & Conditions, Authorized Signatory layout without orphan trailing pages, and `Page X of Y` running footers
- Upgraded Product Variants and Quantity-Based Wholesale Pricing Tiers forms (`src/components/products/ProductFormModal.tsx`) with exact visible labels, `INR` currency indicators, helper text, `Auto SKU` / `Manual SKU` badges, unlimited final tier highlighting, duplicate variant SKU checks, and responsive layouts
- Tightened `validatePricingTiers()` (`src/lib/products/pricing.ts`) to reject non-integer quantities, negative prices, overlapping ranges, and non-final unlimited tiers
- Updated `DEVELOPMENT_STATUS.md` to reflect completed phases, post-Phase 8 improvements, unimplemented items, and testing limitations

### Fixed
- Quotation item `specifications_snapshot` bug in `createQuotation()` and `updateDraftQuotation()` (`src/lib/quotations/service.ts`) where parent default `size`/`colour` persisted instead of selected variant values
- Next.js 16.5.3 `blocking-prerender-current-time` error via `await io()` in `getAuthenticatedWorkspace()` (`src/lib/auth/workspace.ts`)
- Next.js 16.5.3 `blocking-prerender-dynamic` errors by wrapping `/products`, `/customers`, `/quotations`, `/orders`, `/enquiries`, and `/settings` server loaders in `<Suspense>` boundaries

### Previous Development Phases

#### Phase 8 - Audit, Security Review & Production Readiness Documentation
- Completed static secret scan, migration (`0001`–`0011`) and RLS audit, unit tests across Phases 3–7, live Supabase regression suites, and 26/26 unauthenticated HTTP page and API route guard checks

#### Phase 7 - AI Enquiry Processing
- Added migration `0011_ai_enquiry_processing.sql` (`enquiries` table, composite tenant FKs, `submission_hash`, RLS)
- Added server-side Google Gemini integration (`src/lib/ai/gemini.ts`), PII redaction (`src/lib/ai/privacy.ts`), prompt-injection-hardened prompts (`src/lib/ai/prompts.ts`), strict JSON validation (`src/lib/ai/validation.ts`), per-business rate limiting (`src/lib/ai/rateLimit.ts`), and deterministic catalogue matching (`src/lib/ai/matching.ts`)
- Built `/api/enquiries`, `/api/enquiries/[id]`, `/enquiries` UI, `NewEnquiryModal`, and `EnquiryReviewModal` with `Prepare Quotation Draft` prefill integration

#### Phase 6 - Order Management
- Added migration `0010_order_management.sql` (`business_order_counters`, `orders`, `order_items`, `order_status_history`, atomic `ORD-YYYY-XXXX` numbering, composite tenant FKs, `convert_quotation_to_order` RPC, product-deletion snapshot trigger, RLS)
- Built `/api/orders*`, `/api/quotations/[id]/convert-to-order`, `/orders` dashboard, `OrderDetailModal`, `ManualOrderModal`, `ConvertQuotationModal`, Order PDF export, Customer Order History, and live dashboard order metrics

#### Phase 5 - Quotation Builder & PDF Generation
- Added migrations `0007_quotation_management.sql`, `0008_quotation_tenant_integrity.sql`, and `0009_fix_product_delete_with_variant_snapshot.sql`
- Built multi-step Quotation Builder, Quotations dashboard, Detail modal, status workflow, and B2B PDF generation

#### Phase 4 - Customer Management & Wholesale Terms
- Added migration `0006_customer_management.sql`, validation utilities, service layer, and Customers UI

#### Phase 3 - Multi-Industry Product Catalogue & Variants
- Added migration `0005_product_catalogue.sql`, Product/Variant/Pricing Tier CRUD, Supabase Storage image uploads, and CSV import

#### Phase 2 - Supabase, Authentication & Multi-Tenant Architecture
- Added migrations `0001`–`0004`, Supabase Auth flows, route protection, onboarding RPC, and business settings

#### Phase 1 - Project Initialization & Application Shell
- Initialized Next.js App Router project with TypeScript, Tailwind CSS v4, and responsive B2B dashboard shell
