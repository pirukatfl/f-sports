---
phase: "2"
slug: "escalacao"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-10"
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Node built-in `node:test` + `node:assert/strict` (no install; native TS type stripping, Node 24.18.1) |
| **Config file** | none — `tests/*.test.mjs` import `../src/lib/*.ts` by relative path; tested modules have no `@/` imports, no enums, only `import type` from other files |
| **Quick run command** | `npm test` (= `node --test "tests/*.test.mjs"`) |
| **Full suite command** | `npm test && npm run typecheck && npm run build` |
| **Estimated runtime** | ~15 seconds (tests <2s, typecheck ~3s, build ~10s) |

---

## Sampling Rate

- **After every task commit:** Run `npm test && npm run typecheck` (each task's `<automated>` chain already includes the relevant part)
- **After every plan wave:** Run `npm test && npm run typecheck && npm run build`
- **Before `/gsd-verify-work`:** Full suite green + migration applied and `02-verify.sql` blocks 2-8 as expected (plan 02-01 Task 2) + the `<human-check>` items of plans 02-02 to 02-05 (phone + keyboard-only desktop + member account)
- **Max feedback latency:** 15 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 2-01-01 | 01 | 1 | ESC-01, ESC-02, ESC-03, ESC-05, ESC-06 | T-02-01..T-02-08 | Migration has column grants, with check, owner-safe delete, invoker-mode function, cascade FKs; never the definer mode or commit-time constraints; applied migrations untouched | static (content + order + hash) | grep chain + node order check + `git hash-object` (see 02-01-PLAN Task 1) | ❌ created by task | ⬜ pending |
| 2-01-02 | 01 | 1 | ESC-01, ESC-02, ESC-03, ESC-05, ESC-06 | T-02-01..T-02-07 | Member RPC → 42501, member UPDATE → 0 rows, owner role change → 42501, owner self-delete → 0 rows, duplicate number → 23505, invites still work | SQL (manual, blocking checkpoint) | `.planning/phases/02-escalacao/02-verify.sql` blocks 1-8 in the Supabase SQL Editor | ❌ created by 2-01-01 | ⬜ pending |
| 2-02-01 | 02 | 1 | ESC-03, ESC-05 | T-02-09, T-02-10, T-02-11 | Action authenticates, validates, maps codes via Map, never echoes DB text; members get no LineupBoard | unit-smoke + static + build | inline `node --input-type=module` import check + `npm run typecheck && npm run build` + greps | ❌ created by task | ⬜ pending |
| 2-02-02 | 02 | 1 | ESC-03, ESC-04 | T-02-12 | `parseSlot`/`isUuid` reject crafted input; `lineupError('__proto__')` is generic | unit | `node --test tests/lineup.test.mjs && npm run typecheck` + greps | ❌ created by task (RED first) | ⬜ pending |
| 2-02-03 | 02 | 1 | ESC-04 | — | N/A (styling) | build + static | `npm run build` + greps + node CSS order check | ✅ globals.css | ⬜ pending |
| 2-03-01 | 03 | 2 | ESC-01 | T-02-13, T-02-14 | Empty `.select('user_id')` result → "Só o dono…"; `parsePosition` rejects prototype keys | unit + build | `node --test tests/lineup.test.mjs && npm run typecheck && npm run build` + greps | ✅ after 2-02-02 | ⬜ pending |
| 2-03-02 | 03 | 2 | ESC-02 | T-02-14, T-02-16 | `parseNumber` ASCII 1-99 only; unique constraint decides races; 23505 → named conflict | unit + build | `node --test tests/lineup.test.mjs && npm run typecheck && npm run build` + greps | ✅ after 2-02-02 | ⬜ pending |
| 2-04-01 | 04 | 2 | ESC-06, ESC-05 | T-02-17, T-02-18, T-02-20 | leaveTeam deletes only the session user's non-owner row; revalidate before redirect; cookie cleanup | build + static | `npm run typecheck && npm run build` + greps + node order check | ❌ created by task | ⬜ pending |
| 2-04-02 | 04 | 2 | ESC-05 | T-02-19 | Only `ok === 'saiu'` renders, text escaped and cut to 40 | build + static | `npm run typecheck && npm run build` + greps | ✅ | ⬜ pending |
| 2-05-01 | 05 | 3 | ESC-06 | T-02-21, T-02-22, T-02-23 | removeMember refuses own id, filters non-owner, verifies write | build + static | `npm run typecheck && npm run build` + greps | ✅ after 2-02-01 | ⬜ pending |
| 2-05-02 | 05 | 3 | ESC-06 | — | Announced success, focus on roster heading | full suite | `npm test && npm run typecheck && npm run build` + greps | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Sampling continuity: wave 1 has 4 implementation tasks with `<automated>` (2-01-01, 2-02-01..03) plus one blocking human checkpoint (2-01-02); waves 2 and 3 have automated verify on every task. No window of 3 consecutive tasks lacks automated verify.

---

## Wave 0 Requirements

- [ ] `tests/lineup.test.mjs` — created RED-first in task 2-02-02 (covers ESC-03/ESC-04 helpers and the error map); extended in 2-03-01/2-03-02 (ESC-01/ESC-02 parsers). Task 2-02-01 runs before it and is verified by an inline Node import check instead, so no task references a missing test file.
- [ ] `.planning/phases/02-escalacao/02-verify.sql` — created in task 2-01-01, consumed by the blocking checkpoint 2-01-02.

Existing infrastructure (`node:test`, `npm test` script, typecheck, build) covers everything else; no framework install.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| DB rules: column grants, with check, owner-safe delete, set_lineup_slot swap and position fill, unique number, rating cascade, invites still work | ESC-01, ESC-02, ESC-03, ESC-05, ESC-06 | No Supabase CLI, psql or Docker in the project; the user applies migrations in the SQL Editor | 02-01 Task 2: pre-flight, paste migration, run 02-verify.sql blocks 2-8 one at a time, accept an invite |
| Select-then-target by touch on a real phone; bottom sheet over the bottom nav with safe area | ESC-03, ESC-04 | Touch, viewport and safe-area behavior | 02-02 Task 1 and Task 3 human-checks (360x740 and iPhone) |
| Keyboard-only flow: Enter/Space, Esc cancel, focus to panel h2, focus return, live announcements | ESC-04 | Focus and assistive-technology behavior | 02-02 Task 2 and 02-05 Task 2 human-checks (NVDA or VoiceOver) |
| Member HTML has no edit markup; Dono tag; no "Sair do time" for the owner | ESC-05 | Needs two real accounts and live sessions | 02-02 Task 1 and 02-04 Task 1 human-checks |
| Position/number save, duplicate number message with the other player's name, range error, clear | ESC-01, ESC-02 | Needs the hosted DB (unique constraint, supabase-js error.code — RESEARCH A4) | 02-03 Task 1 and Task 2 human-checks |
| Leave and remove with Esc/cancel/confirm; /times message; success alert above the roster | ESC-06 | Needs live sessions and the hosted DB | 02-04 Task 1/2 and 02-05 Task 1/2 human-checks |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies (the only exception is the blocking human-action checkpoint 2-01-02)
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (none used)
- [x] No watch-mode flags
- [ ] Feedback latency < 15s (build-including chains measured at execution)
- [ ] `nyquist_compliant: true` set in frontmatter (by validate-phase)

**Approval:** pending
