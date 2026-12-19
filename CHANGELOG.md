# Changelog

All notable changes to QuotePilot will be documented in this file.

## [Unreleased]

### Phase 8 - Final Testing, Security Audit, Documentation & Production Readiness
- Completed full codebase, static secret, environment variable, migration (`0001`–`0011`), RLS, and API guard audit
- Executed all unit test suites across Phases 3–7 (`PASS`)
- Executed full live Supabase regression suites for Phases 3, 4, Migration 0008, 5, 6, and 7 (`PASS`, temporary test records cleaned up)
- Verified 26/26 unauthenticated HTTP page and API route guards (`PASS`)
- Rewrote `README.md` for public GitHub readiness (overview, supported industries, architecture, setup, migrations `0001`–`0011`, verification, security, Vercel deployment, cost considerations, and MVP limitations)
- Updated `DEVELOPMENT_STATUS.md` with the complete Phase 8 audit report

### Phase 7 - AI Enquiry Processing
- Added SQL migration `0011_ai_enquiry_processing.sql` with `enquiries` table, composite tenant FKs (`customer_id`, `quotation_id`), `submission_hash`, indexes, `updated_at` trigger, explicit grants, and strict RLS policies
- Added server-side Google Gemini integration (`src/lib/ai/gemini.ts`) configurable via `GEMINI_API_KEY` and `GEMINI_MODEL`, with graceful HTTP 429/404/missing-key/timeout handling
- Implemented PII redaction (`src/lib/ai/privacy.ts`), prompt-injection-hardened prompts (`src/lib/ai/prompts.ts`), strict JSON schema validator (`src/lib/ai/validation.ts`), per-business rate limiting (`src/lib/ai/rateLimit.ts`), and deterministic catalogue matching (`src/lib/ai/matching.ts`)
- Built `/api/enquiries` and `/api/enquiries/[id]` server routes and updated `POST /api/quotations` to link converted enquiries and prevent duplicate conversion
- Built `/enquiries` AI Enquiries dashboard, `NewEnquiryModal`, and `EnquiryReviewModal` with editable requirements, `Exact`/`Possible`/`Unmatched` catalogue matches, MOQ/pricing/stock warnings, and `Prepare Quotation Draft` prefill integration into `QuotationBuilderModal`

### Phase 6 - Order Management
- Added SQL migration `0010_order_management.sql` with `business_order_counters`, `orders`, `order_items`, `order_status_history`, atomic `ORD-YYYY-XXXX` numbering, composite tenant FKs, `convert_quotation_to_order` transactional RPC, product-deletion snapshot preservation trigger, and strict RLS policies
- Built `/api/orders*`, `/api/quotations/[id]/convert-to-order`, `/orders` dashboard, `OrderDetailModal`, `ManualOrderModal`, `ConvertQuotationModal`, Order PDF export, Customer Order History, and live Dashboard order metrics

### Phase 5 - Quotation Builder & Professional PDF Generation
- Added SQL migrations `0007_quotation_management.sql`, `0008_quotation_tenant_integrity.sql`, and `0009_fix_product_delete_with_variant_snapshot.sql`
- Built 4-step Quotation Builder modal, Preview, Quotations dashboard, Detail modal, and multi-page B2B PDF generation

### Phase 4 - Customer Management & Wholesale Terms
- Added SQL migration `0006_customer_management.sql`, validation, service layer, and Customers UI

### Phase 3 - Multi-Industry Product Catalogue & Variants
- Added SQL migration `0005_product_catalogue.sql`, Product/Variant/Pricing Tier CRUD, Storage images, and CSV import

### Phase 2 - Supabase, Authentication & Multi-Tenant Architecture
- Added SQL migrations `0001`–`0004`, Supabase Auth, route protection, onboarding, and settings

### Phase 1 - Project Initialization & Application Shell
- Initialized Next.js App Router project with TypeScript, Tailwind CSS, and B2B dashboard shell
