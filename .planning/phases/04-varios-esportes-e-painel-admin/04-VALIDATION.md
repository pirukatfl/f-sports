---
phase: "4"
slug: "varios-esportes-e-painel-admin"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-11"
---

# Phase 4 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Node built-in `node:test` + `node:assert/strict` (no install; native TS type stripping, Node 24.18.1) |
| **Config file** | none — `tests/*.test.mjs` import `../src/lib/*.ts` by relative path; tested modules (`formation.ts`, `lineup.ts`, `sports.ts`, `ratings.ts`) have no `@/` imports, only `import type`, no enums |
| **Quick run command** | `npm test` (= `node --test "tests/*.test.mjs"`) |
| **Full suite command** | `npm test && npm run typecheck && npm run build` |
| **Database checks** | `.planning/phases/04-varios-esportes-e-painel-admin/04-verify.sql`, run by the user in the Supabase SQL Editor after the migration (no Supabase CLI, psql or Docker on this machine) |
| **Estimated runtime** | ~15 seconds (tests <2s, typecheck ~3s, build ~10s) |

---

## Sampling Rate

- **After every task commit:** Run `npm test && npm run typecheck` (each task's `<automated>` chain already includes the relevant part)
- **After every plan wave:** Run `npm test && npm run typecheck && npm run build`
- **Before `/gsd-verify-work`:** Full suite green + migration applied, pre-flight passed (Postgres >= 15) and every `04-verify.sql` block as expected (plan 04-01 Task 3) + the `<human-check>` items of plans 04-02 to 04-05 (admin account + one non-admin account, phone width + keyboard-only desktop)
- **Max feedback latency:** 15 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 4-01-01 | 01 | 1 | ESP-01, ESP-02, ESP-03, ESP-04, ESP-05 | T-04-01..T-04-13 | `is_admin()` definer with `search_path ''`, execute revoked from public/anon; admin-only insert/update policies + column grants, no delete grant; composite FKs keep slot/position inside the team's sport; slot FK `on delete set null (slot)`; definer counts gated by `is_admin()`; active-sport team creation; active-skill ratings; applied migrations untouched | static | grep chain on the migration and `04-verify.sql` + node block-order check + `git hash-object` of the 4 applied migrations | ❌ created by task | ⬜ pending |
| 4-01-02 | 01 | 1 | ESP-01..ESP-05 | — | N/A (docs; keeps the user's "Admin com controle total" line byte-identical) | static | grep chain on CLAUDE.md | ✅ | ⬜ pending |
| 4-01-03 | 01 | 1 | ESP-01..ESP-05 | T-04-01..T-04-13 | Non-admin writes 42501 / 0 rows; admin writes succeed; shrink benches via FK; inactive sport refused at team creation; inactive skill refused at rating; set_lineup_slot 22023 / 23503; anon cannot call the definer functions | manual (SQL Editor) | `04-verify.sql` block 1 (pre-flight, before applying) and blocks 2-6 (after; 3a admin marking is the only real write, every test write sits in `begin … rollback;`) | ❌ created by 4-01-01 | ⬜ pending |
| 4-02-01 | 02 | 1 | ESP-05 | T-04-14 | Team page reads the sport with the user's client; no futsal fallback; only active skills | unit + static + build-adjacent | `node --test tests/formation.test.mjs && npm run typecheck` + greps + inline formationSpots/4-4-2 check | ❌ created by task | ⬜ pending |
| 4-02-02 | 02 | 1 | ESP-05 | T-04-14, T-04-15, T-04-16 | Format-only parsers then DB decides (22023/23503); Map error copy, `__proto__` generic; editor stays owner-only | unit | `npm test && npm run typecheck` + negative greps (no fixed slot map/lists) | ✅ (tests rewritten) | ⬜ pending |
| 4-02-03 | 02 | 1 | ESP-05 | — | N/A (styling; no shadow/gradient/blur) | static + build | greps on globals.css + `npm test && npm run build` | ✅ | ⬜ pending |
| 4-03-01 | 03 | 2 | ESP-01, ESP-02 | T-04-17, T-04-18, T-04-20, T-04-21 | `requireAdmin()` (404) in every page and action; no layout gate; no service role; no upsert; slug key allow-list | unit-smoke + static + build | `npm run typecheck` + greps + export-count == requireAdmin-count + inline sportKey/adminErro check + `npm run build` | ❌ created by task | ⬜ pending |
| 4-03-02 | 03 | 2 | ESP-02 | T-04-18, T-04-19 | Activation re-checked on the server; 0-row update = 42501; `?ok=`/`?erro=` via Maps | unit | `node --test tests/sports.test.mjs && npm test && npm run typecheck` + greps | ❌ created by task | ⬜ pending |
| 4-03-03 | 03 | 2 | ESP-01 | — | N/A (navigation) | static + build | greps + `npm test && npm run typecheck && npm run build` | ✅ | ⬜ pending |
| 4-04-01 | 04 | 2 | ESP-04 | T-04-22, T-04-23 | Sport key format check + RLS active-sport policy (42501 → fixed copy); raw `?erro=` never rendered | static + build | `npm run typecheck` + greps + `npm run build` | ✅ | ⬜ pending |
| 4-04-02 | 04 | 2 | ESP-05, ESP-01 | T-04-24, T-04-25 | Only active skills parsed/cleared; admin entry only when `is_admin()` is true | static + build | greps (4 active filters, admin entry, skills read before averages) + `npm test && npm run typecheck && npm run build` | ✅ | ⬜ pending |
| 4-05-01 | 05 | 3 | ESP-02 | T-04-26, T-04-27, T-04-28, T-04-29, T-04-30 | Shrink refused without confirmation when `sport_teams_over > 0`; suggestions only from active positions; no upsert/delete; requireAdmin first | static + build | `npm test && npm run typecheck` + greps + export-count == requireAdmin-count + `npm run build` | ❌ created by task | ⬜ pending |
| 4-05-02 | 05 | 3 | ESP-03 | T-04-26, T-04-27, T-04-29, T-04-30 | Kind via Map, entry key allow-list, limit 12, last-active guard, no delete | static + build | `npm test && npm run typecheck` + greps + export-count == requireAdmin-count + `npm run build` | ❌ created by task | ⬜ pending |
| 4-05-03 | 05 | 3 | ESP-03 | T-04-26, T-04-27 | dir ∈ {-1, 1}; only changed rows updated; 0-row = 42501 | static + build | `npm test && npm run typecheck` + greps + `npm run build` | ✅ after 4-05-02 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Sampling continuity: wave 1 has 5 implementation tasks with `<automated>` (4-01-01, 4-01-02, 4-02-01..03) plus one blocking human checkpoint (4-01-03); waves 2 and 3 have automated verify on every task. No window of 3 consecutive tasks lacks automated verify.

---

## Wave 0 Requirements

- [ ] `tests/formation.test.mjs` — created RED-first in task 4-02-01 (every `src/lib/formation.ts` export: parse, starters, issue/copy, columns, spots incl. futsal regression coordinates, density/depth, labels, `sportConfig` with inactive positions).
- [ ] `tests/lineup.test.mjs` — rewritten RED-first in task 4-02-02 (no fixed constants exported; parsers 1..15 and 2-4 letters; 22023/23503 copy; role-aware `spotLabel`/`destLabel`; unchanged helpers keep their cases).
- [ ] `tests/sports.test.mjs` — created RED-first in task 4-03-02 (every `src/lib/sports.ts` export, including the helpers 4-05 uses: `skillKey`, `isEntryKey`, `parseShort`, `renumberSuggestions`, `moveOrder` tie-break, copy Maps with `__proto__`).
- [ ] `.planning/phases/04-varios-esportes-e-painel-admin/04-verify.sql` — created in task 4-01-01, consumed by the blocking checkpoint 4-01-03.

Existing infrastructure (`node:test`, `npm test` script, typecheck, build) covers everything else; no framework install.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Pre-flight (Postgres >= 15, current constraints/policies, futsal data), migration apply, admin marking by email placeholder, `04-verify.sql` blocks; optional phase-3 `03-verify.sql` anonymity blocks | ESP-01..ESP-05 | No Supabase CLI/psql/Docker; the user applies migrations in the SQL Editor | 04-01 Task 3 (blocking human-action) |
| Futsal regression: same pitch, same lineup flow, same accessible names for owner and member | ESP-05 | Needs the hosted DB and a real team | 04-02 Task 1 and Task 2 human-checks |
| Campo pitch, dense formation and 12+ destinations at 360x740 (UI-SPEC backstops) | ESP-05, D-06 | Visual layout on a phone viewport | 04-02 Task 3 human-check (after 04-05 creates a second sport) |
| Non-admin gets 404 on /admin and /admin/esportes/{key}; no Admin section in /perfil | ESP-01 | Needs a second, non-admin account | 04-03 Task 1 and 04-04 Task 2 human-checks |
| Create sport, rename, activation checklist, deactivate, last-active warning, Times por esporte | ESP-02 | Needs the admin session and hosted DB | 04-03 Task 1 and Task 2 human-checks |
| Create a team choosing the sport; inactive sport refused between opening and submitting | ESP-04 | Needs two tabs and an admin toggle | 04-04 Task 1 human-check |
| Deactivated skill disappears from /perfil, /avaliar and the ficha; notes return on reactivation | ESP-03, ESP-05 | Needs real ratings | 04-04 Task 2 and 04-05 Task 2 human-checks |
| Formation editor: live count, preview, error on blur, goalkeeper renumbering, shrink confirmation benching players across teams | ESP-02, D-02, D-03 | Interaction + DB trigger effect on real teams | 04-05 Task 1 human-check |
| Positions/skills add, rename, deactivate/reactivate, limit, duplicates, reorder with focus and announcements | ESP-03 | Keyboard and screen reader behavior | 04-05 Task 2 and Task 3 human-checks |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies (the only exception is the blocking human-action checkpoint 4-01-03)
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [ ] Feedback latency < 15s (build-including chains measured at execution)
- [ ] `nyquist_compliant: true` set in frontmatter (by validate-phase)

**Approval:** pending
