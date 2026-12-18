# Changelog

All notable changes to QuotePilot will be documented in this file.

## [Unreleased]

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
