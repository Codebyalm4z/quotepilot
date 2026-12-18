# Changelog

All notable changes to QuotePilot will be documented in this file.

## [Unreleased]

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
