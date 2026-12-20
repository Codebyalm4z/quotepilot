# QuotePilot

**Wholesale Business Management, Simplified.**

[![License: MIT](https://img.shields.io/badge/License-MIT-4F46E5.svg)](./LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16.5.3-0F172A.svg)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6.svg)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4.svg)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%7C%20Auth%20%7C%20Storage-3ECF8E.svg)](https://supabase.com/)

QuotePilot is a multi-tenant B2B wholesale business management platform built for Indian wholesalers, manufacturers, distributors, and suppliers. It unifies product catalogues, variant management, quantity-based wholesale pricing, customer management, GST-aware quotations, professional PDF generation, order tracking, and AI-assisted customer enquiry processing in one tenant-isolated workspace.

---

## Table of Contents

- [Overview](#overview)
- [Problems Addressed](#problems-addressed)
- [Supported Industries](#supported-industries)
- [Core Features](#core-features)
- [Technology Stack](#technology-stack)
- [Architecture Overview](#architecture-overview)
- [Repository Structure](#repository-structure)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Environment Variables](#environment-variables)
- [Supabase Setup and Migrations](#supabase-setup-and-migrations)
- [Gemini API Configuration](#gemini-api-configuration)
- [Development Commands](#development-commands)
- [Verification and Testing](#verification-and-testing)
- [Security Architecture](#security-architecture)
- [Screenshots](#screenshots)
- [Current Limitations](#current-limitations)
- [Deployment Preparation](#deployment-preparation)
- [Roadmap](#roadmap)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [License](#license)
- [Maintainer](#maintainer)

---

## Overview

Wholesale businesses typically receive enquiries across WhatsApp, email, and phone calls while maintaining pricing sheets, stock attributes, customer terms, and GST invoices in disconnected spreadsheets. QuotePilot replaces that fragmented workflow with a structured, database-backed system where every business operates inside its own isolated workspace enforced by PostgreSQL Row Level Security (RLS) and composite tenant foreign keys.

Every financial value — wholesale tier pricing, item discounts, customer discounts, GST splits, and grand totals — is derived from supplier-defined database records and recalculated server-side using integer-paise arithmetic. AI extraction accelerates data entry from pasted enquiries, while human review and approval remain mandatory before saving a quotation.

---

## Problems Addressed

| Operational Challenge | QuotePilot Approach |
| --- | --- |
| Fragmented product sheets with inconsistent sizes, colours, and technical specs | Structured multi-industry catalogue with configurable attributes, variants, and automatic SKU generation |
| Manual tier lookups and accidental discounting errors | Supplier-defined quantity-based pricing tiers and customer-specific discount terms applied deterministically |
| Re-typing customer enquiries from WhatsApp or email | Server-side Gemini extraction with PII redaction, strict schema validation, and catalogue matching |
| Unreliable spreadsheet quotations and broken tax math | Multi-step quotation builder with configurable CGST/SGST and IGST calculation and immutable snapshots |
| Historical quotes changing when products or customers are edited | Point-in-time snapshots for business, customer, product, variant, pricing, and tax details |
| Losing track of accepted quotes and fulfillment stages | Transactional one-click quotation-to-order conversion with enforced status workflow and history |
| Risk of data leakage between business accounts | Multi-tenant PostgreSQL RLS, composite `(business_id, ...)` foreign keys, and authenticated workspace resolution |

---

## Supported Industries

QuotePilot supports five wholesale verticals without hardcoding fashion attributes across unrelated industries:

| Industry | Categories | Key Attributes |
| --- | --- | --- |
| Fashion Wholesale | Kurtis, Shirts, Shoes | Design/Pattern, Material, Default Size, Default Colour (plus variant overrides) |
| Industrial Wholesale | Steel, Pipes, Valves, Fittings | Material, Grade, Diameter, Dimensions, Specifications |
| Textile Wholesale | Cotton, Silk, Polyester, Blended, Linen | Fabric Type, Material, Width, Colour |
| Electronics Wholesale | Components, Cables, Switchgear, Lighting, Accessories | Model Number, Technical Specifications |
| General Wholesale | General Merchandise, Packaging, Hardware, Supplies | Configurable custom key-value attributes |

Fashion categories in the MVP are intentionally scoped to **Kurtis**, **Shirts**, and **Shoes**.

---

## Core Features

### Authentication and Business Onboarding
- Signup, login, logout, password recovery, and password reset powered by Supabase Auth.
- Request-time session refresh and route protection via Next.js 16 proxy (`src/proxy.ts`).
- Guided onboarding workspace creation via the transactional `create_business_workspace` RPC, capturing business profile, industry, GSTIN, address, bank details, and default GST settings.
- Implemented workspace roles in `public.business_memberships`: `owner`, `admin`, and `staff`.

### Multi-Tenant Architecture
- Every business record is scoped by `business_id` and isolated through RLS policies (`is_business_member`, `is_business_admin`).
- Composite foreign keys enforce tenant integrity directly in PostgreSQL so cross-tenant references are rejected even if application services are bypassed.
- Next.js 16.5.3 Cache Components and Partial Prefetching are preserved using `await io()` in `src/lib/auth/workspace.ts` inside page-level `<Suspense>` boundaries.

### Product Catalogue and Variants
- Full product CRUD with active/inactive status, search, industry/category filters, pagination, and product detail views.
- Industry-specific attribute fields plus arbitrary custom attributes.
- Multi-variant support with visible field labels (`Variant Name`, `Variant SKU`, `Size`, `Colour`, `Variant Price (INR)`, `Stock Quantity`), variant-level price and stock, and safe deletion confirmation for saved variants.
- Product image upload, preview, and removal backed by the `product-images` Supabase Storage bucket (JPG, PNG, WEBP up to 5 MB each).
- CSV import template download, column and row validation, preview with row-level errors, and confirmation before import.

### Automatic SKU Generation
- Deterministic, uppercase, collision-safe variant SKU generation in `src/lib/products/sku.ts` combining parent SKU, size, and abbreviated colour codes (for example, `SHIRT-001` + `L` + `Black` becomes `SHIRT-001-L-BLK`).
- Special characters and whitespace are normalized cleanly; duplicate attribute combinations receive sequential suffixes (`-2`, `-3`, ...).
- Manual SKU editing is supported at any time; once edited, auto-regeneration stops for that row. Existing saved variant SKUs are preserved on edit.

### Quantity-Based Wholesale Pricing
- Supplier-defined pricing tiers with labeled fields (`Minimum Quantity`, `Maximum Quantity`, `Unit Price (INR)`), visible `INR` prefixes, and a clear blank-for-unlimited final tier indicator.
- Validation rejects non-integer quantities, negative prices, overlapping ranges, and non-final unlimited tiers.
- Quantity tier resolution (`src/lib/products/pricing.ts`) automatically picks the applicable variant-specific or product-level tier price during quotation and order creation.

### Customer Management
- Individual and business customer profiles with database-safe atomic customer codes (`CUST-0001`, ...).
- Validation and normalization for Indian mobile numbers, email addresses, 15-character GSTIN syntax, PAN format, and 6-digit PIN codes.
- Separate billing and shipping addresses with `shipping_same_as_billing` support.
- Customer-specific discount percentages and payment terms (`advance`, `7_days`, `15_days`, `30_days`, `custom`).
- Customer activity timeline plus live quotation and order history views.
- Safe deletion rules prevent deleting customers referenced by quotations or orders.

### Quotation Builder
- Multi-step builder for customer selection, product and variant selection, pricing/discounts, GST configuration, delivery charges, adjustments, notes, and terms.
- Atomic sequential numbering per business per year (`QP-YYYY-XXXX`).
- Status workflow enforced server-side (`draft`, `sent`, `accepted`, `rejected`, `expired`) with audit history in `quotation_status_history`.
- Draft editing, draft deletion, and quotation duplication into new drafts.
- Immutable point-in-time snapshots for business, customer, product, variant specifications (`buildItemSpecificationsSnapshot` ensures selected variant `size`, `colour`, and `design` override parent defaults while preserving non-overridden parent attributes), pricing, and tax details.

### GST Calculations
- Supports configurable item-level GST rates including 0%, 5%, 12%, 18%, and 28%.
- Supports intra-state (`CGST` + `SGST`) and inter-state (`IGST`) tax modes based on business state and place of supply.
- Uses integer-paise rounding (`src/lib/quotations/calculations.ts`) for deterministic totals across item discounts, customer discounts, additional discounts, taxable values, tax splits, shipping charges, adjustments, and grand totals.
- Prompts explicitly when state information is missing instead of guessing tax treatment.

### Corporate PDF Generation
- Client-side PDF export powered by `jsPDF` and `jspdf-autotable` (`src/lib/quotations/pdf.ts` and `src/lib/orders/pdf.ts`).
- Quotation PDF layout features a QuotePilot-inspired restrained indigo accent, optional business logo, balanced `BILL TO` and `SHIP TO` cards (deduplicating identical addresses and hiding empty optional fields), a multi-page product table with repeated headers and `rowPageBreak: "avoid"`, right-aligned financial summary with highlighted `GRAND TOTAL`, optional bank details, multiline Notes and Terms & Conditions, Authorized Signatory block, and `Page X of Y` running footers.
- Always renders persisted snapshot totals rather than recomputing values inside the PDF renderer.
- Uses ASCII-safe `INR ` formatting to avoid broken currency glyphs in standard Helvetica PDF fonts.

### Order Management
- Transactional quotation-to-order conversion via the `convert_quotation_to_order` PostgreSQL RPC with row locking and duplicate-conversion protection (accepted quotations only; one order per quotation).
- Manual order creation with server-side price, discount, and GST recalculation.
- Atomic sequential order numbering per business per year (`ORD-YYYY-XXXX`).
- Status workflow (`pending`, `confirmed`, `processing`, `dispatched`, `delivered`, `cancelled`) with status history and status-based editing restrictions enforced server-side.
- Priority levels (`normal`, `high`, `urgent`), internal notes excluded from customer-facing PDFs, and Order PDF generation.
- Referential safety prevents deleting customers or quotations linked to orders and blocks deleting historical orders directly; deleting a product clears `product_id` and `variant_id` references via trigger while preserving item snapshots.

### AI Enquiry Processing and Catalogue Matching
- Manual paste-based workflow at `/enquiries` for WhatsApp messages, email enquiries, or free-text requests.
- Server-side integration with the Google Gemini REST API (`src/lib/ai/gemini.ts`) using `GEMINI_API_KEY` and configurable `GEMINI_MODEL` (defaults to `gemini-3.5-flash-lite`).
- PII redaction (`src/lib/ai/privacy.ts`) removes emails, Indian phone numbers, GSTINs, and long numeric sequences before contacting Gemini.
- Prompt-injection-hardened prompts, strict JSON schema validation (`src/lib/ai/validation.ts`), per-business in-memory rate limiting, and SHA-256 duplicate submission handling.
- Deterministic catalogue matching (`src/lib/ai/matching.ts`) classifies items as exact, possible, or unmatched strictly against the authenticated business's real products and variants.
- AI never invents prices, stock, discounts, GST rates, or specifications. Missing details and MOQ issues are flagged for human review before preparing a quotation draft.

### Business Settings
- Manage business profile, logo upload (`business-logos` bucket), GSTIN, address, bank details, default GST rate, default tax mode, quotation/order prefixes, quotation validity days, terms, and footer notes.
- Edit controls are restricted to `owner` and `admin` roles; `staff` accounts have read-only access to settings.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16.5.3 (App Router, Turbopack, Cache Components, Partial Prefetching) |
| UI Library | React 19.3.1, Lucide React |
| Language | TypeScript 5 (`strict: true`) |
| Styling | Tailwind CSS v4 (`@tailwindcss/turbopack`) |
| Database | Supabase PostgreSQL with Row Level Security (11 versioned migrations) |
| Authentication | Supabase Auth (`@supabase/ssr`, `@supabase/supabase-js`) |
| File Storage | Supabase Storage (`product-images`, `business-logos`) |
| AI Integration | Google Gemini REST API (server-side only, configurable model) |
| PDF Generation | `jsPDF` 4.2.1 and `jspdf-autotable` 5.0.9 |
| Linting | ESLint 10 (`eslint-config-next`) |
| Deployment Target | Vercel-compatible Next.js build |

---

## Architecture Overview

QuotePilot follows a server-authoritative Next.js App Router architecture backed by Supabase PostgreSQL:

1. **Edge/Request Proxy (`src/proxy.ts`):** Refreshes Supabase SSR auth cookies, redirects unauthenticated visitors away from protected routes to `/login?next=...`, and redirects signed-in users away from auth routes to `/dashboard`.
2. **Workspace Resolution (`src/lib/auth/workspace.ts`):** Calls `await io()` to satisfy Next.js 16.5.3 Partial Prefetching inside page-level `<Suspense>` boundaries, validates the authenticated user via `supabase.auth.getUser()`, and resolves the active `business_id`, `business`, `settings`, and `role`.
3. **Database Isolation (`supabase/migrations/0001`–`0011`):** RLS is enabled on all tenant tables. Composite foreign keys prevent cross-tenant references across quotations, orders, enquiries, and line items.
4. **API Routes (`src/app/api/`):** Authenticated handlers resolve `business_id` from the server session and recalculate financial totals using shared integer-paise modules.
5. **External AI & PDF Services:** Gemini API calls run exclusively in server-side modules; quotation and order PDFs render in the browser directly from saved database snapshots.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for sequence flows, entity relationships, and endpoint details.

---

## Repository Structure

<details>
<summary>Expand directory tree</summary>

```text
QuotePilot/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.yml
│   │   └── feature_request.yml
│   └── pull_request_template.md
├── docs/
│   └── screenshots/
│       └── README.md
├── public/
├── src/
│   ├── app/
│   │   ├── (auth)/                  # login, signup, forgot-password, reset-password
│   │   ├── (dashboard)/             # dashboard, products, customers, quotations,
│   │   │                            # orders, enquiries, settings (+ shared layout)
│   │   ├── api/                     # enquiries, orders, quotations route handlers
│   │   ├── auth/callback/route.ts   # Supabase OAuth/email confirmation callback
│   │   ├── onboarding/page.tsx      # Initial business workspace setup
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx                 # Public landing page
│   ├── components/
│   │   ├── customers/               # Customer list, form, detail modals
│   │   ├── enquiries/               # AI enquiries list, new enquiry, review modals
│   │   ├── layout/                  # AppShell, SidebarNav
│   │   ├── onboarding/              # OnboardingForm
│   │   ├── orders/                  # Orders list, detail, manual, convert modals
│   │   ├── products/                # Products list, form, detail, CSV import modals
│   │   ├── quotations/              # Quotations list, builder, detail modals
│   │   ├── settings/                # SettingsForm
│   │   └── ui/                      # EmptyState, ErrorState, PageHeader, Skeleton,
│   │                                # StatusBadge, ToastProvider
│   ├── lib/
│   │   ├── ai/                      # gemini, extraction, matching, privacy, prompts,
│   │   │                            # rateLimit, service, types, validation
│   │   ├── auth/workspace.ts        # Authenticated tenant context resolver
│   │   ├── customers/               # service, validation
│   │   ├── orders/                  # calculations, pdf, service, validation
│   │   ├── products/                # attributes, csv, pricing, sku
│   │   ├── quotations/              # calculations, pdf, service
│   │   └── supabase/                # admin, client, env, server helpers
│   ├── types/domain.ts              # Shared TypeScript domain interfaces & constants
│   └── proxy.ts                     # Next.js 16 session refresh and route guard
├── supabase/
│   └── migrations/                  # Ordered SQL migrations 0001 through 0011
├── .env.example
├── .gitignore
├── ARCHITECTURE.md
├── CHANGELOG.md
├── CODE_OF_CONDUCT.md
├── CONTRIBUTING.md
├── DEVELOPMENT_STATUS.md
├── ENVIRONMENT.md
├── LICENSE
├── SECURITY.md
├── eslint.config.mjs
├── next.config.ts
├── package.json
└── tsconfig.json
```

</details>

---

## Prerequisites

- **Node.js** 20 or newer (recommended LTS)
- **npm** 10 or newer
- **Git**
- A **Supabase** project (free tier works for local development and evaluation)
- A **Google AI Studio** account for a Gemini API key (optional — required only for AI Enquiry Processing)

---

## Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/Codebyalm4z/quotepilot.git
   cd quotepilot
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env.local` and fill in your local credentials:
   ```bash
   cp .env.example .env.local
   ```

   On Windows PowerShell:
   ```powershell
   Copy-Item .env.example .env.local
   ```

4. Apply the Supabase SQL migrations described below, then start the development server:
   ```bash
   npm run dev
   ```

5. Open `http://localhost:3000`.

---

## Environment Variables

Configure variables in `.env.local` using `.env.example` as the template. Never commit `.env.local` or share live keys.

| Variable | Required | Scope | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Public & Server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public & Server | Supabase anonymous/publishable key (subject to RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server helper only | Server only | Used only by `src/lib/supabase/admin.ts` (not imported by app routes) |
| `GEMINI_API_KEY` | Optional (for AI) | Server only | Google Gemini API key used by `src/lib/ai/gemini.ts` |
| `GEMINI_MODEL` | Optional | Server only | Overrides default model (`gemini-3.5-flash-lite`) |
| `NEXT_PUBLIC_APP_URL` | Optional | Config placeholder | Listed in `.env.example` for future deployment configuration |

See [ENVIRONMENT.md](./ENVIRONMENT.md) for complete documentation of every variable.

---

## Supabase Setup and Migrations

1. Create a new project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. Copy your Project URL and Publishable/Anon Key into `.env.local`.
3. Open **SQL Editor** in your Supabase Dashboard and execute each migration file in `supabase/migrations/` in exact numerical order:

<details>
<summary>Expand ordered SQL migrations (0001–0011)</summary>

| Order | File | Purpose |
| --- | --- | --- |
| 1 | `supabase/migrations/0001_initial_multi_tenant_schema.sql` | `businesses`, `profiles`, `business_memberships`, `business_settings`, triggers |
| 2 | `supabase/migrations/0002_rls_and_onboarding.sql` | RLS enablement, `is_business_member`, `is_business_admin`, `create_business_workspace` RPC |
| 3 | `supabase/migrations/0003_storage_buckets.sql` | `product-images` and `business-logos` buckets and storage policies |
| 4 | `supabase/migrations/0004_table_grants.sql` | Explicit table privileges for authenticated roles |
| 5 | `supabase/migrations/0005_product_catalogue.sql` | `products`, `product_variants`, `product_pricing_tiers`, RLS and indexes |
| 6 | `supabase/migrations/0006_customer_management.sql` | `business_customer_counters`, `customers`, `customer_activity`, atomic `CUST-XXXX` codes |
| 7 | `supabase/migrations/0007_quotation_management.sql` | `business_quotation_counters`, `quotations`, `quotation_items`, `quotation_status_history` |
| 8 | `supabase/migrations/0008_quotation_tenant_integrity.sql` | Composite `(business_id, ...)` unique constraints and foreign keys for quotations |
| 9 | `supabase/migrations/0009_fix_product_delete_with_variant_snapshot.sql` | `BEFORE DELETE` trigger clearing product/variant refs while preserving snapshots |
| 10 | `supabase/migrations/0010_order_management.sql` | `business_order_counters`, `orders`, `order_items`, `order_status_history`, `convert_quotation_to_order` RPC |
| 11 | `supabase/migrations/0011_ai_enquiry_processing.sql` | `enquiries` table, composite tenant FKs, duplicate `submission_hash`, RLS |

</details>

4. In **Authentication -> URL Configuration**, configure:
   - **Site URL:** `http://localhost:3000` (replace with your deployed URL in production)
   - **Redirect URL:** `http://localhost:3000/auth/callback`

---

## Gemini API Configuration

1. Generate an API key in [Google AI Studio](https://aistudio.google.com/).
2. Add it to `.env.local` under `GEMINI_API_KEY`.
3. Optionally set `GEMINI_MODEL` (defaults to `gemini-3.5-flash-lite`; verify free-tier model availability in your Google AI Studio project, as older models such as `gemini-2.5-flash` may be unavailable to new projects).
4. Restart `npm run dev`.

If `GEMINI_API_KEY` is omitted, the rest of QuotePilot continues operating normally, and the AI Enquiries screen displays a configuration notice rather than crashing. Review Google AI Studio's current free-tier data-use terms and rate limits before processing real customer enquiries.

---

## Development Commands

```bash
npm run dev      # Start Next.js 16 development server (http://localhost:3000)
npm run lint     # Run ESLint across the project
npx tsc --noEmit # Run TypeScript type checking without emitting files
npm run build    # Create optimized production build
npm run start    # Start production server after build
```

---

## Verification and Testing

This repository currently does not bundle a committed test runner script in `package.json`. Verification is performed through:

- Static quality checks (`npm run lint`, `npx tsc --noEmit`, `npm run build`).
- Automated unit, live Supabase RLS/tenant-isolation, HTTP route-guard, and PDF snapshot regression tests executed during development (results are recorded transparently in [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md)).
- Visual inspection of generated quotation PDFs (single-page single-variant, multi-variant IGST with empty optional fields, and multi-page 28-item layout).

Interactive browser QA across desktop and mobile viewports remains pending manual execution; see [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md) for the exact breakdown.

---

## Security Architecture

- **Row Level Security (RLS):** Enabled on every multi-tenant table in `public` using `is_business_member(business_id)` and `is_business_admin(business_id)`.
- **Database-Level Tenant Integrity:** Composite `(business_id, ...)` foreign keys prevent cross-tenant references across quotations, quotation items, orders, order items, and enquiries even if application code is bypassed.
- **Server-Side Authority:** API routes resolve `business_id` from the authenticated session and recalculate financial totals server-side with integer-paise math.
- **Secret Isolation:** `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are strictly server-only. `.env*` files are excluded by `.gitignore` (except `.env.example`).
- **AI Safety:** Enquiry text is treated as untrusted input, PII is redacted before calling Gemini, outputs are validated against strict schemas, and AI never generates prices, stock, discounts, or GST rates.
- **Storage Policy Trade-off:** `product-images` and `business-logos` allow public `SELECT` access so thumbnails render via public URLs, while `INSERT` and `DELETE` remain tenant-isolated.

Report vulnerabilities according to [SECURITY.md](./SECURITY.md).

---

## Screenshots

Screenshots are not yet embedded in this README. See [docs/screenshots/README.md](./docs/screenshots/README.md) for the capture checklist and guidelines for adding verified screenshots.

---

## Current Limitations

- **Deployment and billing:** Live cloud deployment and subscription billing are not yet configured.
- **Workspace roles:** Only `owner`, `admin`, and `staff` roles exist in `public.business_memberships`; team invitation and staff management UI is not included in the current MVP.
- **Payments and messaging:** Online payment processing, WhatsApp Business API integration, and automated email sending are out of scope for the MVP.
- **GST disclaimer:** GSTIN validation checks 15-character Indian syntax only (not live GSTN registration status). Software calculations do not constitute legal tax compliance advice.
- **PDF currency glyph:** PDFs use ASCII-safe `INR ` formatting instead of `₹` for reliable rendering with standard Helvetica PDF fonts.
- **Rate limiting:** In-memory AI rate limiting is scoped to a single server process.
- **Interactive browser QA:** Automated headless browser QA and mobile viewport visual checks have not been executed yet; manual testing in a live browser is recommended before customer onboarding.
- **Historical order snapshots:** `buildItemSpecificationsSnapshot` is wired into quotations; manual orders can adopt the same helper in a follow-up update.

---

## Deployment Preparation

QuotePilot is structured as a Vercel-compatible Next.js App Router application. It has **not** been deployed yet. When you are ready to deploy:

1. Push the approved branch to GitHub.
2. Import the repository into Vercel (or another Node.js host supporting Next.js 16).
3. Configure the environment variables listed in [ENVIRONMENT.md](./ENVIRONMENT.md) inside the host's secret manager.
4. Confirm all 11 Supabase SQL migrations have been applied to the target database.
5. Add the production domain's `/auth/callback` URL to **Supabase Dashboard -> Authentication -> URL Configuration**.
6. Review free-tier limits before onboarding external users (Supabase free-tier project pausing and SMTP email rate limits; Gemini free-tier RPM/RPD quotas and data-use terms).

---

## Roadmap

- Complete manual interactive browser and mobile viewport QA across all workflows.
- Add team member invitation and role management UI for `owner`, `admin`, and `staff` accounts.
- Reuse `buildItemSpecificationsSnapshot` inside manual order creation.
- Add a committed automated test suite (for example, Vitest/Playwright) integrated into CI.
- Replace in-memory AI rate limiting with shared storage for multi-instance deployments.
- Add optional email/WhatsApp quotation sharing once SMTP or messaging providers are configured.
- Add SaaS subscription plans and billing when preparing for commercial launch.

---

## Documentation

| Document | Contents |
| --- | --- |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System architecture, auth flow, database schema, API routes, AI and PDF pipelines |
| [ENVIRONMENT.md](./ENVIRONMENT.md) | Complete reference of environment variables used in source code and templates |
| [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md) | Phase history, verified checks, unimplemented items, and testing limitations |
| [CHANGELOG.md](./CHANGELOG.md) | Keep a Changelog version history |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | Contribution workflow, branch/commit conventions, and PR expectations |
| [SECURITY.md](./SECURITY.md) | Vulnerability reporting, secret handling, and multi-tenant security expectations |
| [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) | Contributor Covenant Code of Conduct |

---

## Contributing

Contributions, bug reports, and feature proposals are welcome. Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) before opening an issue or pull request.

---

## License

QuotePilot is released under the [MIT License](./LICENSE), Copyright (c) 2026 Almaz Mansuri.

The MIT License permits commercial use, modification, distribution, and private use subject to the license conditions (retaining the copyright and permission notice).

---

## Maintainer

**Almaz Mansuri** — [github.com/Codebyalm4z](https://github.com/Codebyalm4z)

---

Built to bring structured catalogues, transparent wholesale pricing, GST-aware quotations, and disciplined order workflows to Indian wholesale businesses.
