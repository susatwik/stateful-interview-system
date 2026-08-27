# PlaceAI – Placement Co-pilot & Interview System

PlaceAI (formerly Career Compass) is a resume optimization and stateful technical interview preparation platform built with React, TypeScript, Tailwind, Node.js Express, Redis, and Supabase.

## Architecture

- Frontend: React 18, Vite 5, TypeScript, React Router, TanStack Query, Tailwind, shadcn/ui, Framer Motion.
- Backend: Supabase Auth, Postgres, Row Level Security, and Edge Functions.
- AI/analysis layer: deterministic ATS/optimization logic in `supabase/functions/_shared/career-tools.ts`, plus Gemini-backed interview prep with local fallback.

The app flow is:

1. Users authenticate with Supabase email/password or Google OAuth.
2. They upload resume text plus a job description.
3. Dashboard pages call Supabase Edge Functions for ATS analysis, optimization, interview prep, mock interview streaming, and interview feedback.
4. Results are stored in Supabase tables: `profiles`, `analysis_history`, `resume_versions`, and `interview_history`.

## Removed External Credit Dependency

The original project depended on Lovable's hosted AI gateway and `LOVABLE_API_KEY`. That dependency has been removed.

Replacements:

- `analyze-resume`: deterministic ATS keyword and section scoring.
- `optimize-resume`: deterministic section rewrite suggestions.
- `interview-prep`: Gemini-backed interview prep with validated local fallback.
- `mock-interview`: local SSE streaming response generator.
- `interview-feedback`: deterministic scoring and coaching feedback.
- Google auth: now uses native Supabase OAuth instead of Lovable cloud auth.

ATS analysis, optimization, mock interview, and feedback still run without paid AI credits. Interview prep can use Gemini when `GEMINI_API_KEY` is configured in Supabase secrets, and falls back locally if Gemini is unavailable.

## Local Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Copy `.env.example` to `.env` and fill in your Supabase values:

```bash
cp .env.example .env
```

Required variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Gemini should not be exposed in the frontend. Configure it as a Supabase function secret instead:

```bash
supabase secrets set GEMINI_API_KEY=your-gemini-api-key
```

### 3. Run database migrations

Use your Supabase project or a self-hosted/local Supabase instance and apply:

- `supabase/migrations/20260325093349_71bd16c9-761c-4fec-b4c9-5fe8cb2247b1.sql`

### 4. Run the app

```bash
npm run dev
```

### 5. Verification

```bash
npm test
npm run lint
npm run build
```

## Functional Notes

- Resume upload supports local PDF and DOCX parsing in the browser, plus manual paste fallback.
- Upload state is stored in `sessionStorage`, so dashboard flows survive route changes and refreshes better than the original in-memory implementation.
- Interview feedback is now persisted to `interview_history`, enabling the progress dashboard to reflect completed mock interviews.

## Production Readiness Notes

- Keep Supabase anon keys in `.env`, never hardcode them.
- Restrict Google OAuth redirect URLs in Supabase Auth settings.
- Keep RLS enabled on all tables.
- Prefer self-hosted Supabase if you want zero vendor dependence for auth and database as well.
- The current build succeeds, but the main JS bundle is large and should be code-split before a production launch at scale.

## Current Verification Status

- `npm test`: passing
- `npm run lint`: passing with warnings only
- `npm run build`: passing

## Known Remaining Warnings

- Several shadcn/ui files trigger `react-refresh/only-export-components` warnings.
- Some dashboard pages still have `react-hooks/exhaustive-deps` warnings.
- The production bundle is currently larger than Vite's default chunk warning threshold.

These warnings do not block local execution, but they should be addressed in a follow-up performance cleanup.
