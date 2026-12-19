# QuotePilot

AI-powered quotation and order management SaaS for Indian wholesale businesses.

## Overview

QuotePilot is a multi-tenant B2B SaaS platform built for Indian wholesalers across Fashion (Kurtis, Shirts, Shoes), Industrial (Steel, Pipes, Valves, Fittings), Textile, Electronics, and General wholesale industries.

## Tech Stack

- **Framework:** Next.js (App Router) + TypeScript
- **Styling:** Tailwind CSS
- **Database & Auth:** Supabase PostgreSQL, Supabase Auth, Supabase Storage
- **AI:** Google Gemini API (server-side enquiry extraction & catalogue matching)
- **PDF Generation:** jsPDF
- **Deployment:** Vercel-compatible

## Core Modules

1. Authentication & Business Onboarding (Multi-tenant with RLS)
2. Product Catalogue, Variants & Industry-Specific Attributes
3. Customer Management & Wholesale Pricing Tiers
4. Quotation Builder, GST Calculations & PDF Export
5. Order Management
6. AI Enquiry Processing (Human-in-the-loop approval)
7. Dashboard & Business Settings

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
3. Copy `.env.example` to `.env.local` and fill in your Supabase and Gemini credentials:
   ```bash
   cp .env.example .env.local
   ```
4. Apply the SQL migrations in `supabase/migrations/` in order inside your Supabase SQL Editor:
   - `supabase/migrations/0001_initial_multi_tenant_schema.sql`
   - `supabase/migrations/0002_rls_and_onboarding.sql`
   - `supabase/migrations/0003_storage_buckets.sql`
   - `supabase/migrations/0004_table_grants.sql`
   - `supabase/migrations/0005_product_catalogue.sql`
   - `supabase/migrations/0006_customer_management.sql`
   - `supabase/migrations/0007_quotation_management.sql`
   - `supabase/migrations/0008_quotation_tenant_integrity.sql`
   - `supabase/migrations/0009_fix_product_delete_with_variant_snapshot.sql`
   - `supabase/migrations/0010_order_management.sql`
   - `supabase/migrations/0011_ai_enquiry_processing.sql`
5. In your Supabase Dashboard under **Authentication -> URL Configuration**, add:
   - Site URL: `http://localhost:3000`
   - Redirect URL: `http://localhost:3000/auth/callback`
6. Run the development server:
   ```bash
   npm run dev
   ```
7. Open `http://localhost:3000` in your browser.
