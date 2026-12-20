# Security Policy

## Reporting a Vulnerability

Please do **not** report security vulnerabilities, exposed credentials, tenant-isolation bugs, or exploit details in public GitHub issues, pull requests, or discussions.

Currently, no dedicated security email address is published for this repository. To report a vulnerability privately:

1. Check the repository's **Security** tab on GitHub (`https://github.com/Codebyalm4z/quotepilot/security`) and use **Report a vulnerability** (GitHub Private Vulnerability Reporting) if enabled.
2. If private vulnerability reporting is not enabled on the repository, open a minimal public issue titled `Private security contact request` **without** describing the vulnerability, reproduction steps, affected files, or any secrets, asking the maintainer (`@Codebyalm4z`) to enable private reporting or provide a private channel.

When submitting a private report, please include:

- A description of the vulnerability and potential impact (for example, cross-tenant data access, auth bypass, or secret exposure).
- Steps to reproduce using synthetic test accounts only.
- Affected routes, migrations, or modules.
- Suggested remediation if known.

## Credential and Secret Handling

- Never post API keys, Supabase service-role keys, JWTs, database passwords, or `.env.local` contents in issues, pull requests, comments, or screenshots.
- If a secret is accidentally committed or pasted into an external tool, rotate/revoke it immediately in the issuing console (Supabase Dashboard or Google AI Studio) and update `.env.local` directly. Removing a secret from the latest commit alone does not erase it from Git history.

## Environment Variable Safety

- Keep all local secrets in `.env.local`, which is ignored by `.gitignore`.
- Commit only placeholder values in `.env.example`.
- Variables prefixed with `NEXT_PUBLIC_` are bundled into browser JavaScript. Only `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and the optional `NEXT_PUBLIC_APP_URL` placeholder should use that prefix.
- `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` must remain server-only and must never be referenced in `"use client"` components or returned in API responses.

## Multi-Tenant and RLS Security Expectations

Contributors and operators deploying QuotePilot must preserve the following invariants:

1. **Row Level Security (RLS):** Must remain enabled on all tenant tables in `public` (`profiles`, `businesses`, `business_memberships`, `business_settings`, `products`, `product_variants`, `product_pricing_tiers`, `customers`, `customer_activity`, `business_customer_counters`, `quotations`, `quotation_items`, `quotation_status_history`, `business_quotation_counters`, `orders`, `order_items`, `order_status_history`, `business_order_counters`, and `enquiries`).
2. **Composite Tenant Foreign Keys:** Cross-table relationships (for example, quotation to customer, line item to product/variant, enquiry to customer/quotation) must enforce matching `business_id` at the PostgreSQL constraint level.
3. **Server-Side Authorization & Totals:** API handlers must validate authentication via `getAuthenticatedWorkspace()` and recompute prices, discounts, GST, and grand totals server-side rather than trusting client payloads.
4. **AI Data Boundaries:** Customer enquiry text must be treated as untrusted input. PII redaction (`src/lib/ai/privacy.ts`) runs prior to calling Gemini, and model output must pass strict schema validation (`src/lib/ai/validation.ts`) before being displayed or stored.
5. **Storage Access Model:** `product-images` and `business-logos` currently allow public `SELECT` access so thumbnails load via public URLs, while `INSERT` and `DELETE` are restricted by tenant membership/admin policies. Do not store private or confidential documents in those buckets.

## Supported Scope

QuotePilot is currently an actively developed open-source MVP (`0.1.0` / pre-release) on the `main` branch. Security fixes are applied to `main`; there are no separate LTS or versioned release branches yet.
