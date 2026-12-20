# Contributing to QuotePilot

Thank you for your interest in contributing to QuotePilot. This document outlines how to report issues, propose improvements, set up a local development environment, and submit pull requests.

Please note that all participants are expected to follow our [Code of Conduct](./CODE_OF_CONDUCT.md).

## Reporting Bugs

Before opening a new issue, check existing issues to avoid duplicates. When submitting a bug report, use the **Bug Report** issue template (`.github/ISSUE_TEMPLATE/bug_report.yml`) and include:

- A concise summary of the problem.
- Clear steps to reproduce the issue.
- Expected behavior versus actual behavior.
- Relevant environment details (Node.js version, browser, OS).
- Redacted screenshots or logs where helpful.

Never include real customer data, GSTINs, API keys, passwords, service-role keys, or session cookies in issues or logs.

## Suggesting Features

Use the **Feature Request** issue template (`.github/ISSUE_TEMPLATE/feature_request.yml`) to describe:

- The wholesale business problem being solved.
- The proposed solution or workflow.
- Expected value for wholesalers, distributors, or suppliers.
- Any relevant constraints (multi-tenancy, GST accuracy, performance, or mobile layout).

## Development Setup

1. Fork the repository and clone your fork:
   ```bash
   git clone https://github.com/<your-username>/quotepilot.git
   cd quotepilot
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env.local` and configure your own development Supabase project and optional Gemini API key. See [ENVIRONMENT.md](./ENVIRONMENT.md).
4. Apply the SQL migrations in `supabase/migrations/` in exact order (`0001` through `0011`) to your development Supabase database.
5. Start the development server:
   ```bash
   npm run dev
   ```

## Branch Naming Conventions

Create a focused branch from `main` for each change:

- `feat/<short-description>` — new features or modules
- `fix/<short-description>` — bug fixes
- `docs/<short-description>` — documentation-only changes
- `security/<short-description>` — security hardening or RLS improvements
- `refactor/<short-description>` — code restructuring without changing behavior
- `chore/<short-description>` — tooling, dependencies, or repository maintenance

## Commit Message Conventions

Use clear, imperative Conventional Commit messages:

- `feat: add variant SKU collision check`
- `fix: override parent default size in quotation snapshot`
- `docs: document environment variables`
- `security: enforce composite foreign keys on order items`
- `chore: update eslint configuration`

Keep commits scoped to a single logical change.

## Pull Request Expectations

When opening a pull request against `main`:

- Fill out the pull request template (`.github/pull_request_template.md`).
- Keep changes minimal and focused on the issue or task.
- Update relevant documentation (`README.md`, `CHANGELOG.md`, `ARCHITECTURE.md`, `ENVIRONMENT.md`, `DEVELOPMENT_STATUS.md`) when behavior, migrations, or configuration change.
- Do **not** modify already-applied SQL migrations (`0001`–`0011`). Always add a new numbered migration (`0012_...sql`, etc.) for schema changes.
- Do **not** commit `.env.local`, real secrets, generated PDF artifacts, or one-off temporary test scripts.

## Code Quality Expectations

Before requesting review, run and pass all checks locally:

```bash
npm run lint
npx tsc --noEmit
npm run build
```

Additional guidelines:

- Follow TypeScript `strict` mode; avoid unnecessary `any` types.
- Preserve Next.js 16.5.3 Cache Components and Partial Prefetching compatibility (`await io()` inside `<Suspense>` boundaries where request-time auth is read).
- Keep monetary calculations in server-trusted integer-paise modules; do not compute financial totals inside PDF renderers or trust client-submitted totals.
- Match existing Tailwind CSS v4 design tokens and responsive layout conventions.

## Security Expectations

All contributions must uphold QuotePilot's multi-tenant security model:

- Never disable, weaken, or bypass PostgreSQL Row Level Security (RLS).
- Never import `src/lib/supabase/admin.ts` or reference `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` in client components.
- Always derive `business_id` from the authenticated workspace context (`getAuthenticatedWorkspace()`), never from untrusted client payloads.
- Treat customer enquiry text, CSV files, and external inputs as untrusted.
- For vulnerability reports, follow [SECURITY.md](./SECURITY.md) instead of opening a public issue.
