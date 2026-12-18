# Changelog

All notable changes to QuotePilot will be documented in this file.

## [Unreleased]

### Phase 5 - Quotation Builder & Professional PDF Generation
- Added SQL migration `0007_quotation_management.sql` with `quotations`, `quotation_items`, `quotation_status_history`, `business_quotation_counters`, atomic `QP-YYYY-XXXX` numbering trigger/RPC, strict RLS policies, and explicit table/function grants
- Implemented decimal-safe paise rounding, quantity-based pricing integration, item/customer/additional discount calculation (preventing double-discounting), and configurable intra-state (CGST + SGST) vs inter-state (IGST) GST calculations in `src/lib/quotations/calculations.ts`
- Built server-side quotation service layer (`src/lib/quotations/service.ts`) and authenticated API routes (`/api/quotations`, `/api/quotations/[id]`) with server-side total recalculation and immutable customer/business/item snapshots
- Implemented multi-page B2B PDF generation (`src/lib/quotations/pdf.ts`) via `jsPDF` + `jspdf-autotable` using saved quotation snapshots
- Built 4-step Quotation Builder modal, Quotation Preview, Quotations Management dashboard (search, status/date filters, pagination), Quotation Detail modal (status transitions, duplicate, delete draft, PDF export), and live Dashboard quotation metrics

### Phase 4 - Customer Management & Wholesale Terms
- Added SQL migration `0006_customer_management.sql` with `customers`, `customer_activity`, `business_customer_counters`, atomic `next_customer_code` sequence generator, constraints, indexes, RLS policies, and explicit table/function grants
- Added customer domain types (`CustomerRecord`, `CustomerActivityRecord`, `PaymentTerms`)
- Implemented Indian mobile, email, GSTIN syntax, PAN syntax, PIN code, discount, and payment terms validation and normalization in `src/lib/customers/validation.ts`
- Implemented business-scoped customer service layer (`src/lib/customers/service.ts`) with CRUD, status updates, safe deletion, search, filters, pagination, and activity logging
- Built Customers dashboard UI (`CustomersClient.tsx`, `CustomerFormModal.tsx`, `CustomerDetailModal.tsx`) with individual/business conditional fields, billing/shipping address handling, and empty quotation/order history placeholders

### Phase 3 - Multi-Industry Product Catalogue & Variants
- Added SQL migration `0005_product_catalogue.sql` with `products`, `product_variants`, `product_pricing_tiers`, `product-images` storage bucket, indexes, strict RLS policies, and explicit table grants
- Enforced Fashion category constraints (`Kurtis`, `Shirts`, `Shoes` only) at both UI and database levels
- Built industry-specific attribute architecture for Fashion, Industrial, Textile, Electronics, and General wholesale
- Implemented full Product CRUD, Variant editor, Quantity-based wholesale pricing tier editor, and Product Detail view
- Added Supabase Storage product image upload, preview, deletion, and file type/size validation
- Added CSV template download, upload validation, row-level error preview, and bulk import

### Phase 2 - Supabase, Authentication & Multi-Tenant Architecture
- Added versioned SQL migrations (`0001_initial_multi_tenant_schema.sql`, `0002_rls_and_onboarding.sql`, `0003_storage_buckets.sql`, `0004_table_grants.sql`)
- Designed multi-tenant tables (`profiles`, `businesses`, `business_memberships`, `business_settings`) with strict Row Level Security
- Added atomic `create_business_workspace` PostgreSQL RPC for onboarding
- Implemented Supabase browser, server, and server-only admin client helpers
- Added `src/proxy.ts` route protection and `/auth/callback` PKCE code exchange
- Wired real Supabase signup, login, logout, password recovery, business onboarding, and settings persistence

### Phase 1 - Project Initialization & Application Shell
- Initialized Next.js App Router project with TypeScript and Tailwind CSS
- Configured environment template (`.env.example`), `.gitignore`, `README.md`, and `DEVELOPMENT_STATUS.md`
- Built responsive B2B SaaS dashboard shell, sidebar navigation, and top header
- Created main module layouts for Dashboard, Products, Customers, Quotations, Orders, AI Enquiries, and Settings
