---
phase: "3"
slug: "habilidades"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-12"
---

# Phase 3 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Node built-in `node:test` + `node:assert/strict` (no install; native TS type stripping, Node 24.18.1) |
| **Config file** | none — `tests/*.test.mjs` import `../src/lib/*.ts` by relative path; `src/lib/ratings.ts` has no imports at all, no enums |
| **Quick run command** | `npm test` (= `node --test "tests/*.test.mjs"`) |
| **Full suite command** | `npm test && npm run typecheck && npm run build` |
| **Estimated runtime** | ~15 seconds (tests <2s, typecheck ~3s, build ~10s) |

---

## Sampling Rate

- **After every task commit:** Run `npm test && npm run typecheck` (each task's `<automated>` chain already includes the relevant part)
- **After every plan wave:** Run `npm test && npm run typecheck && npm run build`
- **Before `/gsd-verify-work`:** Full suite green + migration applied and `03-verify.sql` blocks 2-4 as expected (plan 03-01 Task 3) + the `<human-check>` items of plans 03-02 to 03-04 (two real accounts in one team, phone + keyboard-only desktop)
- **Max feedback latency:** 15 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 3-01-01 | 01 | 1 | HAB-01, HAB-02, HAB-03, HAB-04, HAB-05 | T-03-01..T-03-09 | Select only own peer rows; definer aggregate filtered by membership with search_path ''; security_invoker view; insert/update with check (rater, membership, team sport); 40..99 checks; teams UPDATE only on name; sports read-only; applied migrations untouched | static (content + order + hash) | grep chain + node order check + `git hash-object` (see 03-01-PLAN Task 1) | ❌ created by task | ⬜ pending |
| 3-01-02 | 01 | 1 | HAB-01, HAB-02, HAB-05 | — | N/A (docs) | static | grep chain on REQUIREMENTS.md, PROJECT.md, DESIGN.md | ✅ | ⬜ pending |
| 3-01-03 | 01 | 1 | HAB-01, HAB-02, HAB-03, HAB-04, HAB-05 | T-03-01..T-03-09 | Member sees 0 rows of other raters and >=1 aggregate; outsider 0/0; anon 42501; self 23514; outsider/spoof/wrong sport/move rater 42501; upsert edits; owner cannot change sport | SQL (manual, blocking checkpoint) | `.planning/phases/03-habilidades/03-verify.sql` blocks 1-4 in the Supabase SQL Editor | ❌ created by 3-01-01 | ⬜ pending |
| 3-02-01 | 02 | 1 | HAB-01 | T-03-12..T-03-15 | Action authenticates, parses only the sport's keys, deletes only that sport's rows, maps codes via Map, never echoes DB text | unit-smoke + static + build | inline `node --input-type=module` import check + `npm run typecheck && npm run build` + greps | ❌ created by task | ⬜ pending |
| 3-02-02 | 02 | 1 | HAB-01, HAB-05 | T-03-13 | `parseScore`/`parseRatings` reject crafted input; `ratingError('__proto__')` is generic; `pickTeamId` accepts only listed ids | unit | `node --test tests/ratings.test.mjs && npm run typecheck && npm run build` + greps | ❌ created by task (RED first) | ⬜ pending |
| 3-02-03 | 02 | 1 | HAB-01 | — | N/A (styling) | build + static | greps + node CSS check (no mixed webkit/moz rule) + `npm test && npm run build` | ✅ globals.css | ⬜ pending |
| 3-03-01 | 03 | 2 | HAB-02, HAB-03 | T-03-16..T-03-20 | savePeerRatings: getUser, isUuid, own id rejected, PK onConflict + updated_at, delete for "Não sei", Map copy; page reads only own peer rows; cookie validated | unit + build + static | `npm test && npm run typecheck && npm run build` + greps | ❌ created by task | ⬜ pending |
| 3-03-02 | 03 | 2 | HAB-02 | T-03-18 | Invalid ?time=/?colega= ignored; layout states | build + static | `npm test && npm run typecheck && npm run build` + greps | ✅ after 3-03-01 | ⬜ pending |
| 3-04-01 | 04 | 2 | HAB-04 | T-03-22, T-03-23 | Page reads only aggregates and self ratings; member Pitch unchanged; ficha panel non-modal | build + static | `npm test && npm run typecheck && npm run build` + greps | ❌ created by task | ⬜ pending |
| 3-04-02 | 04 | 2 | HAB-05, HAB-04 | T-03-23 | LineupBoard only in the owner branch; integer overall everywhere | build + static | `npm test && npm run typecheck && npm run build` + greps | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Sampling continuity: wave 1 has 5 implementation tasks with `<automated>` (3-01-01, 3-01-02, 3-02-01..03) plus one blocking human checkpoint (3-01-03); wave 2 has automated verify on every task. No window of 3 consecutive tasks lacks automated verify.

---

## Wave 0 Requirements

- [ ] `tests/ratings.test.mjs` — created RED-first in task 3-02-02 (covers every `src/lib/ratings.ts` export: parsers, error map, mean/overall/fmt, live score, initial values, buildSheet, vote copy, shirt line, colleague label/order/next pending, peer success copy, team pick). Task 3-02-01 runs before it and is verified by an inline Node import check instead, so no task references a missing test file.
- [ ] `.planning/phases/03-habilidades/03-verify.sql` — created in task 3-01-01, consumed by the blocking checkpoint 3-01-03.

Existing infrastructure (`node:test`, `npm test` script, typecheck, build) covers everything else; no framework install.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| DB rules: 40..99 checks and conversion, anonymous select, membership-filtered aggregates, insert/update with check (self, outsider, spoof, wrong sport, rater move), teams sport locked, sports read-only | HAB-01..HAB-05, D-00, D-01, D-08 | No Supabase CLI, psql or Docker in the project; the user applies migrations in the SQL Editor | 03-01 Task 3: pre-flight, paste migration, run 03-verify.sql blocks 2-4 one at a time |
| Self-assessment save / change / "Não sei" delete, keyboard and screen reader on the slider rows | HAB-01 | Needs the hosted DB and assistive technology | 03-02 Task 1 human-checks |
| Range rendering on iOS Safari and Chrome Android (thumb, track, 44px area) | HAB-01, HAB-02 | Engine-specific pseudo-elements | 03-02 Task 3 human-check |
| Rate / change / clear a teammate; "Dê nota a pelo menos uma habilidade." without a POST; anonymity seen from the rated account | HAB-02, HAB-03, D-01 | Needs two accounts, live sessions and RLS | 03-03 Task 1 human-checks |
| /avaliar mobile vs desktop columns, team picker, next pending, focus on the colleague name, TopBar entry | HAB-02 | Viewport and focus behavior | 03-03 Task 2 human-check |
| Ficha for a member (touch, Esc, focus return, own-row action) and for the owner (inside Escalando, before Remover) | HAB-04 | Needs member and owner sessions | 03-04 Task 1 and Task 2 human-checks |
| Integer overall on roster, starters' average, rail and /perfil "Média por time" | HAB-05 | Needs real ratings on the hosted DB | 03-02 Task 2 and 03-04 Task 2 human-checks |
| Accepted limitation: with 1-2 votes an individual score can be inferred from the average (HAB-06 is v2) | D-01 | Product decision, not a defect | Recorded in 03-01-SUMMARY.md; mention in UAT |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies (the only exception is the blocking human-action checkpoint 3-01-03)
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (none used)
- [x] No watch-mode flags
- [ ] Feedback latency < 15s (build-including chains measured at execution)
- [ ] `nyquist_compliant: true` set in frontmatter (by validate-phase)

**Approval:** pending
