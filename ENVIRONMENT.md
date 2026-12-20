# Environment Variables

This document lists every environment variable present in `.env.example` and referenced in `src/`. Never commit `.env.local` or paste live secret values into issues, pull requests, logs, or documentation.

## Variable Reference

| Name | Required | Scope | Default | Where Used | Purpose |
| --- | --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Browser & Server | None | `src/lib/supabase/env.ts`, `src/proxy.ts` | Project URL for your Supabase instance (for example, `https://<project-ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Browser & Server | None | `src/lib/supabase/env.ts`, `src/proxy.ts` | Supabase anonymous/publishable key. All database access with this key is governed by PostgreSQL Row Level Security (RLS). |
| `SUPABASE_SERVICE_ROLE_KEY` | Server helper only | Server only | None | `src/lib/supabase/admin.ts` | Elevated Supabase service-role key that bypasses RLS. Currently only read inside `createAdminClient()`, which throws if called in a browser and is **not** imported by any application route or component. |
| `GEMINI_API_KEY` | Optional (required for AI Enquiries) | Server only | None | `src/lib/ai/gemini.ts` | Google AI Studio API key used exclusively on the server to call the Gemini `generateContent` endpoint. When omitted, AI Enquiries reports a configuration notice (`503`) without breaking other modules. |
| `GEMINI_MODEL` | Optional | Server only | `gemini-3.5-flash-lite` | `src/lib/ai/gemini.ts` | Configures the Gemini text model name. Verify availability on your Google AI Studio project before overriding (some older models such as `gemini-2.5-flash` may return HTTP `404` for new projects). |
| `NEXT_PUBLIC_APP_URL` | Optional | Template placeholder | `http://localhost:3000` | `.env.example` only (not currently read via `process.env` in `src/`) | Included in `.env.example` for future deployment URL configuration. Auth callback redirects currently derive the origin from the incoming request URL (`src/app/auth/callback/route.ts`). |

## Local Setup

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
   On Windows PowerShell:
   ```powershell
   Copy-Item .env.example .env.local
   ```
2. Populate values directly inside `.env.local`.
3. Restart `npm run dev` after changing environment variables so Next.js picks up the updated values.

## Rules for Contributors

- `.gitignore` excludes `.env*` while keeping `!.env.example`.
- Only add placeholder strings to `.env.example`.
- Do not prefix server secrets (`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`) with `NEXT_PUBLIC_`.
- Never log `process.env` or API key values in server output, error messages, or tests.
- When deploying to a host such as Vercel, set these variables inside the host's encrypted environment settings rather than committing them.
