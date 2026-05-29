# Plano Aprovação

A full-stack premium study platform for Brazilian students preparing for the **ENCCEJA** exam. Features Google OAuth via Clerk, dashboard with charts, study rooms by subject/level, AI essay correction, simulations, gamification/achievements, daily challenges, and an admin panel. Mobile-first, all UI in Brazilian Portuguese.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/scripts run seed` — seed the database (rooms, questions, achievements, etc.)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + Clerk auth (`@clerk/express`)
- DB: PostgreSQL + Drizzle ORM (`lib/db`)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec at `lib/api-spec/openapi.yaml`)
- Client hooks: `lib/api-client-react` (React Query)
- Zod schemas: `lib/api-zod`
- Build: esbuild (CJS bundle)
- Frontend: React + Vite + Tailwind + shadcn/ui

## Where things live

- `artifacts/api-server/src/routes/` — all API route handlers
- `artifacts/api-server/src/app.ts` — Express app with `clerkMiddleware`
- `artifacts/plano-aprovacao/src/pages/` — all 14 frontend pages
- `artifacts/plano-aprovacao/src/layouts/DashboardLayout.tsx` — sidebar nav
- `lib/db/src/schema/` — all DB table definitions
- `lib/api-spec/openapi.yaml` — OpenAPI spec (source of truth for API types)
- `artifacts/plano-aprovacao/public/logo.svg` — app logo
- `scripts/src/seed.ts` — database seed script

## Architecture decisions

- **Contract-first API**: OpenAPI spec generates React Query hooks and Zod schemas; server validates all inputs/outputs
- **Auth pattern**: `clerkMiddleware()` in `app.ts` + `requireAuth()` per route + `getAuth(req)` to read the auth object; `req.auth` pattern is deprecated — always use `getAuth(req)`
- **Path routing**: App mounts at `/api`; routes do NOT include `/api` prefix themselves
- **Route params**: Always cast `req.params["id"]` as `string` before `parseInt()` to satisfy TypeScript
- **ID types**: Frontend hooks from Orval expect `number` IDs — parse route string params with `parseInt()` before passing to hooks
- **Essay correction**: Rule-based (AI integration pending OpenAI key)
- **Daily challenge**: Returns 404 if no challenge exists for today — handled gracefully in UI

## Product

- **Landing page**: Motivational hero with sign-in/sign-up (Clerk)
- **Onboarding**: Level selection (EF = Ensino Fundamental / EM = Ensino Médio)
- **Dashboard**: Progress charts, streak, recent rooms, quick stats
- **Salas de Estudo** (12 rooms): 5 EF rooms + 7 EM rooms, grouped by subject
- **Conteúdo**: Topic-based study material per room
- **Prática**: Multiple choice questions with instant feedback
- **Simulados**: Full timed simulations with scoring and achievement awards
- **Redação**: Essay submission + automated rule-based correction
- **Progresso**: Charts showing answers and performance over time
- **Conquistas**: Gamification badges/achievements
- **Desafio Diário**: Daily question challenge with points
- **Admin**: User management and stats panel

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- `requireAuth()` from `@clerk/express` is deprecated — still works at runtime but emits a warning. Migrate to `clerkMiddleware() + getAuth()` when convenient.
- TypeScript: `req.params["id"]` is typed as `string | string[]` — always cast as `string` before `parseInt()`
- TypeScript: Orval-generated hooks use `number` IDs for all resource paths
- DB libs are composite and must be built with `pnpm run typecheck:libs` before leaf package typechecks work on fresh checkout
- The `correction` field on Essay is stored as JSONB and not in the generated TypeScript type — access via `(essay as any).correction`

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- See the `clerk-auth` skill for auth configuration details
