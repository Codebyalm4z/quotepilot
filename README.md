# QuotePilot

AI-powered quotation and order management SaaS for Indian wholesale businesses.

## Overview

QuotePilot is a multi-tenant B2B SaaS platform built for Indian wholesalers to manage product catalogues, variants, wholesale pricing tiers, customers, GST-compliant quotations, orders, and AI-assisted customer enquiry processing in one isolated workspace per business.

## Supported Industries

- **Fashion Wholesale** (MVP categories strictly limited to: `Kurtis`, `Shirts`, `Shoes`)
- **Industrial Wholesale** (`Steel`, `Pipes`, `Valves`, `Fittings`)
- **Textile Wholesale** (`Cotton`, `Silk`, `Polyester`, `Blended`, `Linen`)
- **Electronics Wholesale** (`Components`, `Cables`, `Switchgear`, `Lighting`, `Accessories`)
- **General Wholesale** (configurable custom attributes)

## Core Features

1. **Authentication & Business Onboarding:** Supabase Auth signup, login, logout, password recovery, PKCE callback handling, route protection (`src/proxy.ts`), and atomic business workspace onboarding (`create_business_workspace` RPC).
2. **Product Catalogue & Variants:** Full CRUD, industry-specific + custom attributes, multi-variant SKUs/pricing/stock, quantity-based wholesale pricing tiers, Supabase Storage image uploads (`product-images`), and validated CSV bulk import.
3. **Customer Management:** Individual and business customers, atomic `CUST-XXXX` code generation, Indian mobile/GSTIN syntax/PAN/PIN code validation, billing & shipping addresses, customer-specific discount %, payment terms, and activity timeline.
4. **Quotation Builder & PDF Generation:** 4-step guided builder, server-side paise-safe pricing & GST calculations (CGST+SGST vs IGST, multi-rate & 0% exempt), immutable customer/business/item snapshots, atomic `QP-YYYY-XXXX` numbering, status workflow (`draft -> sent -> accepted/rejected/expired`), and multi-page PDF export via `jsPDF` + `jspdf-autotable` (ASCII-safe `INR ` formatting).
5. **Order Management:** Transactional quotation-to-order conversion (`convert_quotation_to_order` RPC, one order per accepted quotation), manual order creation, atomic `ORD-YYYY-XXXX` numbering, validated status workflow (`pending -> confirmed -> processing -> dispatched -> delivered`, `cancelled`), status-gated editing, customer-facing Order PDF (excluding internal notes), Customer Order History, and live Dashboard metrics.
6. **AI Enquiry Processing:** Server-side Google Gemini integration (`GEMINI_API_KEY`, configurable `GEMINI_MODEL`, default `gemini-3.5-flash-lite`) with PII redaction, prompt-injection delimiter escaping, strict JSON schema validation, deterministic catalogue matching (`exact`/`possible`/`unmatched`), MOQ/stock/pricing warnings, missing-info detection, and prefill integration into the Quotation Builder (human approval required).

## Technology Stack

- **Framework:** Next.js 16.5 (App Router, Turbopack, Cache Components) + TypeScript
- **Styling:** Tailwind CSS v4 + Lucide React
- **Database, Auth & Storage:** Supabase PostgreSQL (RLS + composite tenant foreign keys), Supabase Auth, Supabase Storage
- **AI:** Google Gemini API (server-side REST integration)
- **PDF Generation:** `jsPDF` + `jspdf-autotable`
- **Deployment:** Vercel-compatible

## Project Architecture

```text
src/
  app/
    (auth)/         # Login, signup, forgot-password, reset-password
    (dashboard)/    # Protected workspace pages (/dashboard, /products, /customers, /quotations, /orders, /enquiries, /settings)
    api/            # Authenticated server routes (/api/quotations*, /api/orders*, /api/enquiries*)
    auth/callback/  # Supabase PKCE code exchange
    onboarding/     # New business workspace onboarding
  components/       # Feature UI modals/clients + shared UI primitives
  lib/
    ai/             # Gemini client, privacy redaction, prompts, matching, rate limiter, service
    auth/           # Server-side workspace resolver
    customers/      # Validation, normalization, service
    orders/         # Calculations reuse, validation, PDF, service
    products/       # Industry attributes, pricing tiers, CSV parser
    quotations/     # Paise-safe calculations, GST rules, PDF, service
    supabase/       # Browser, server, and server-only admin clients
  types/            # Shared domain TypeScript interfaces
  proxy.ts          # Next.js 16 session refresh & route protection
supabase/
  migrations/       # Versioned SQL migrations 0001 through 0011
```

## Local Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/Codebyalm4z/quotepilot.git
   cd quotepilot
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env.local` and configure your credentials (never commit `.env.local`):
   ```bash
   cp .env.example .env.local
   ```
   Required variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never exposed to browser)
   - `GEMINI_API_KEY` (server-side only; obtain from Google AI Studio)
   - `GEMINI_MODEL` (optional; defaults to `gemini-3.5-flash-lite`)
   - `NEXT_PUBLIC_APP_URL` (`http://localhost:3000` locally)
4. Apply the SQL migrations in `supabase/migrations/` in exact order inside your **Supabase Dashboard → SQL Editor**:
   1. `0001_initial_multi_tenant_schema.sql`
   2. `0002_rls_and_onboarding.sql`
   3. `0003_storage_buckets.sql`
   4. `0004_table_grants.sql`
   5. `0005_product_catalogue.sql`
   6. `0006_customer_management.sql`
   7. `0007_quotation_management.sql`
   8. `0008_quotation_tenant_integrity.sql`
   9. `0009_fix_product_delete_with_variant_snapshot.sql`
   10. `0010_order_management.sql`
   11. `0011_ai_enquiry_processing.sql`
5. In **Supabase Dashboard → Authentication → URL Configuration**, add:
   - Site URL: `http://localhost:3000` (or your Vercel URL in production)
   - Redirect URL: `http://localhost:3000/auth/callback`
6. Start the development server:
   ```bash
   npm run dev
   ```
7. Open `http://localhost:3000`.

## Verification Commands

```bash
npm run lint
npx tsc --noEmit
npm run build
```

## Security Considerations

- **Multi-Tenant Isolation:** Row Level Security (RLS) is enabled on all tenant tables using `public.is_business_member(business_id)` and `public.is_business_admin(business_id)`.
- **Database-Level Referential Integrity:** Composite `(business_id, ...)` foreign keys prevent cross-tenant references across quotations, quotation items, orders, order items, and enquiries even on direct SQL/PostgREST access.
- **Server-Side Authority:** All API routes resolve `business_id` from the authenticated workspace session and recalculate financial totals server-side using integer-paise math.
- **Secret Protection:** `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` are strictly server-only and excluded via `.gitignore`.
- **AI Privacy:** Customer enquiry text has emails, Indian phone numbers, GSTINs, and long numeric sequences redacted server-side before calling Gemini. Always review Google AI Studio's current free-tier data-use terms before sending confidential production data.
- **Storage Note:** The `product-images` and `business-logos` buckets allow public `SELECT` for rendering thumbnails via public URLs, while `INSERT`/`DELETE` remain tenant-isolated.

## Deployment (Vercel)

1. Import `https://github.com/Codebyalm4z/quotepilot` into Vercel.
2. Add the same environment variables from `.env.example` in Vercel Project Settings (Production & Preview).
3. Update `NEXT_PUBLIC_APP_URL` and Supabase Auth Redirect URLs (`https://<your-domain>/auth/callback`).
4. Deploy.

## Free-Tier Limits & Cost Considerations

- **Supabase Free Tier:** Suitable for MVP demos and small pilots (500 MB database, 1 GB storage, limited monthly egress; projects may pause after inactivity; built-in SMTP email rate-limits signup confirmations). Upgrade to Pro (~$25/mo) for production workloads, backups, and no auto-pausing.
- **Google Gemini API Free Tier:** No credit card required in Google AI Studio for eligible Flash/Flash-Lite models (e.g. `gemini-3.5-flash-lite`), subject to per-project RPM/RPD quotas and free-tier data-use terms. Linking billing switches to paid token metering.
- **Vercel Hobby Tier:** Suitable for demos and non-commercial evaluation; commercial SaaS teams typically upgrade to Pro (~$20/mo/seat) for higher bandwidth and SLA.
- **Custom Domain:** Optional (~$10–$15/year).

## Current MVP Limitations

- Implemented workspace roles are `owner`, `admin`, and `staff` (team invitation UI is not included in the initial MVP).
- Online payment processing, WhatsApp Business API integration, and automated email sending are intentionally out of scope for the MVP.
- GSTIN validation verifies Indian 15-character syntax only (not live GSTN registration status); software GST calculations do not constitute legal tax compliance advice.
- PDFs use ASCII-safe `INR ` currency formatting instead of the Unicode `₹` symbol for reliable rendering in standard Helvetica PDF fonts.
- In-memory AI rate limiting is scoped to a single server instance.
