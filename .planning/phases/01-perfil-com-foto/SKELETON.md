# Walking Skeleton — F-sports

**Phase:** 1
**Generated:** 2026-12-10

> This repo is NOT a new scaffold. A working Next.js 16 + Supabase app already exists (login, teams, invite links, team page with pitch and roster, PWA shell). Phase 1 does **not** re-scaffold anything. This document records the existing architecture as the backbone every later slice builds on, and names this phase's thinnest end-to-end slice.

## Capability Proven End-to-End

A signed-in player opens `/perfil` ("Meu perfil"), saves a new display name through a Server Action, and sees that name in the TopBar and in the team roster at `/times/[id]` (plan 01-01, tracer task).

Path exercised: browser form (`src/app/perfil/page.tsx`) -> Server Action `updateName` (`src/app/perfil/actions.ts`) -> `cleanName` rule (`src/lib/profile.ts`) -> Supabase Postgres `profiles.name` under the existing RLS policy "edita o próprio perfil" -> `revalidatePath('/', 'layout')` -> TopBar (`src/components/TopBar.tsx`) and roster (`src/components/RosterPanel.tsx`) re-render from `profiles`.

## Architectural Decisions

All rows below already exist in the codebase and are inherited unchanged. Phase 1 adds no framework, library, service or dependency.

| Decision | Choice | Rationale |
|---|---|---|
| Framework | Next.js 16.5 App Router under `src/`, React 19, TypeScript strict | Already in place. Server Components and Server Actions by default; `'use client'` only for browser interaction (CLAUDE.md). Next 16 differs from training data: read `node_modules/next/dist/docs/` before coding (AGENTS.md) |
| Data layer | Supabase Postgres via `@supabase/ssr` clients (`@/lib/supabase/server` on the server, `@/lib/supabase/client` in the browser); no ORM | Already in place. Authorization lives in the DB (RLS). Schema changes only through NEW files in `supabase/migrations/`; applied migrations are never edited |
| File storage | Supabase Storage public bucket `avatars`, objects at `avatars/<user_id>/...`, folder-scoped RLS | Already in place (init migration). Phase 1 uses the fixed object `avatars/<user_id>/avatar.webp` (D-04) and adds bucket size/MIME limits |
| Auth | Supabase Auth (Google OAuth + email/password), session cookies refreshed in `src/proxy.ts` -> `src/lib/supabase/proxy.ts`; private by default, public list `PUBLIC` | Already in place. `/perfil` is private with no proxy change. Never the service role in the app |
| Styling | Plain CSS in `src/app/globals.css` following `docs/DESIGN.md`; fonts Archivo + Geist Mono via `next/font` | Already in place. No Tailwind, no UI kit. Phase 1 may add only the classes listed in `01-UI-SPEC.md` |
| Testing | Built-in `node --test "tests/*.test.mjs"` importing pure `src/lib/*.ts` modules by relative path (Node 24 type stripping); `npm run typecheck`; `npm run build` | No test dependency (CLAUDE.md "sem dependências novas"). Plan 01-01 adds the `npm test` script. Tested modules avoid `@/` imports and non-erasable TS |
| Deployment target | Local full-stack run: `npm run dev` against the hosted Supabase project in `.env.local`; production on Vercel is Phase 4 (PWA-03) | Migrations are applied by a human in the Supabase SQL Editor (no Supabase CLI, psql or Docker on this machine) |
| Directory layout | Routes in `src/app/<route>/` (page + colocated `actions.ts` and route-specific client components), shared components in `src/components/`, pure helpers in `src/lib/` | Matches the existing `src/app/times/` pattern |

## Stack Touched in Phase 1

- [x] Project scaffold (framework, build, lint, test runner) — exists; plan 01-01 adds only the `"test"` script to `package.json`
- [x] Routing — new private route `/perfil` (plan 01-01)
- [x] Database — real write: `profiles.name` (01-01) and `profiles.avatar_url` (01-04); real read: TopBar, roster, pitch, `/perfil`; schema rule via new migration `20261210000000_perfil.sql` (01-02, human-applied)
- [x] UI — name form with pending state (01-01), photo upload/remove controls (01-04), mobile bottom bar (01-05)
- [x] Deployment — documented local full-stack run: `npm run dev`, sign in, edit the name at `/perfil`, open `/times/[id]`

## Out of Scope (Deferred to Later Slices)

- Viewing another player's profile; tapping a player stays inert (D-10)
- Nickname, jersey, position and dominant foot on the global profile (D-01; jersey/position are per team, Phase 2)
- Self-rating section and "Média por time" on `/perfil` (Phase 3); the "Avaliar" tab stays disabled with "em breve" (D-09)
- Skill scale 40–99 (D-11, Phase 3)
- Player avatars on the `/times` team list (orchestrator decision 2: the user's own photo in the TopBar on `/times` plus avatars in the team page roster/pitch satisfy "lista de times")
- PWA install polish, offline screen and Vercel production (Phase 4)

## Subsequent Slice Plan

Each later phase adds one vertical slice on top of this skeleton without altering its architectural decisions:

- Phase 2: Owner sets position, number and starters (slots 1–5) with a game-menu interaction; members see the result on the pitch
- Phase 3: Self-rating and peer ratings per team, both scores per skill on the player card; enables the "Avaliar" tab
- Phase 4: Installable PWA with icons and offline screen, published on Vercel with production Supabase
