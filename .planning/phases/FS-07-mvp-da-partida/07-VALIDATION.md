---
phase: "7"
slug: "mvp-da-partida"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-19"
---

# Phase 7 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: `07-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | `node:test` + `node:assert/strict` (Node 24 type stripping); local PostgreSQL 16 probe for the migration |
| **Config file** | none — `tests/*.test.mjs` import `../src/lib/*.ts` |
| **Quick run command** | `npm test && npm run typecheck` |
| **Full suite command** | `npm test && npm run typecheck && npm run build` |
| **Estimated runtime** | ~60 seconds (build included) |

---

## Sampling Rate

- **After every task commit:** Run `npm test && npm run typecheck`
- **After every plan wave:** Run `npm test && npm run typecheck && npm run build`
- **Between DB wave and UI wave:** user applies the migration in Supabase and `07-verify.sql` block 1 says "TUDO CERTO" (blocking)
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 120 seconds

---

## Per-Task Verification Map

Filled by the planner from the PLAN.md `<verify>` blocks. Requirement → test map (from research):

| Requirement | Behavior | Test Type | Automated Command | File Exists | Status |
|-------------|----------|-----------|-------------------|-------------|--------|
| MVP-01 | Window `starts_at` → BRT midnight; weekly roll keeps votes; cancel/reschedule resets | DB scenario + verify block | local probe script; `07-verify.sql` | ❌ W0 | ⬜ pending |
| MVP-02 | Self-vote 22023; non-confirmed 42501/22023; change and remove vote | DB scenario | local probe script | ❌ W0 | ⬜ pending |
| MVP-03 | Settle once; tie → all; no votes → none; tally survives leaving team | DB scenario | local probe script | ❌ W0 | ⬜ pending |
| MVP-04 | Secret ballot: own vote only, admin sees all, blocked sees nothing; no 40P01 under race | DB scenario + race | local probe + race script | ❌ W0 | ⬜ pending |
| MVP-05..08 | Texts, counts, deadline, crown selection, notice condition | unit | `node --test tests/mvp.test.mjs` | ❌ W0 | ⬜ pending |
| MVP-09 | Month MVP: crowns, tie-break by votes, tie → all, BRT month | DB scenario | local probe script | ❌ W0 | ⬜ pending |
| MVP-10 | Crown/confetti CSS inside motion kit, `--d-confetti` token | unit (CSS guard) | `node --test tests/motion-css.test.mjs` | ✅ extend | ⬜ pending |
| MVP-11 | `admin_delete_mvp_vote` re-tallies; non-admin 42501 | DB scenario | local probe script | ❌ W0 | ⬜ pending |
| MVP-12 | "conta bloqueada" on new tables; definer functions use helpers; no anon execute | verify block 1 | `07-verify.sql` block 1 | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Planner notes: the vote cannot be removed, only changed (07-01: a null vote is refused with 22023, D-06 asks only for "troca até fechar"); the probe scripts in this phase folder's `prova/` are committed with the migration (07-01).

**Per-task map (from the PLAN.md `<verify>` blocks):**

| Plan / Task | Wave | Requirements | Automated command (summary) |
|-------------|------|--------------|-----------------------------|
| 07-01 T1 (tracer) | 1 | MVP-01, 02, 03, 04 | local portable Postgres: all migrations + `node .planning/phases/FS-07-mvp-da-partida/prova/t-mvp.mjs` tracer path |
| 07-01 T2 | 1 | MVP-01..04, 09, 11 | `node .planning/phases/FS-07-mvp-da-partida/prova/t-mvp.mjs` (full case list) + `node .planning/phases/FS-07-mvp-da-partida/prova/race-mvp.mjs 400` (40P01: 0) |
| 07-01 T3 | 1 | MVP-12 | `07-verify.sql` block 1 on the local server = TUDO CERTO; CLAUDE.md greps |
| 07-02 T1 (tracer) | 1 | MVP-02, 05, 06 | `node --test tests/mvp.test.mjs && npm run typecheck` |
| 07-02 T2 | 1 | MVP-07, 08, 09, 10 | `node --test tests/mvp.test.mjs && npm test && npm run typecheck` |
| 07-02 T3 | 1 | MVP-05..09 | `npm test && npm run typecheck` + rpc-name greps |
| 07-03 T1 (human-action) | 2 | MVP-01..04, 09, 11, 12 | `grep -q "^Migration aplicada: sim" 07-03-SUMMARY.md` |
| 07-04 T1 (tracer) | 3 | MVP-02, 04, 05 | `npm test && npm run typecheck && npm run build` + greps; human-check on hosted DB |
| 07-04 T2 | 3 | MVP-04, 06 | same + notice greps; human-check |
| 07-05 T1 (tracer) | 3 | MVP-04, 09, 11 | `node --test tests/admin-text.test.mjs && npm test && npm run typecheck && npm run build` |
| 07-05 T2 | 3 | MVP-11 | same + action greps; human-check |
| 07-06 T1 (tracer) | 4 | MVP-05, 09 | `npm test && npm run typecheck && npm run build` + component greps |
| 07-06 T2 | 4 | MVP-10 | `node --test tests/motion-css.test.mjs && npm test && ...` (new confetti guard test) |
| 07-06 T3 | 4 | MVP-10 | CLAUDE.md / AGENTS.md / DESIGN.md / app.md greps + `npm test` |
| 07-07 T1 (tracer) | 5 | MVP-08 | `npm test && npm run typecheck && npm run build` + crown greps |
| 07-07 T2 | 5 | MVP-08 | same + roster/admin greps |
| 07-08 T1 (tracer) | 5 | MVP-07 | `npm test && npm run typecheck && npm run build` + /perfil greps |
| 07-08 T2 | 5 | MVP-07 | `node --test tests/admin-text.test.mjs && ...` + CLAUDE.md grep |

---

## Wave 0 Requirements

- [ ] `tests/mvp.test.mjs` — pure lib `src/lib/mvp.ts`
- [ ] `tests/motion-css.test.mjs` — `--d-confetti` in the token list; falling confetti only under no-preference
- [ ] `.planning/phases/FS-07-mvp-da-partida/07-verify.sql` — block 0, block 1 (exception for `team_player_ratings`), scenario blocks
- [ ] Probe scripts in this phase folder's `prova/` (committed, like 04.3 `prova/`; see 07-01)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Vote card, reveal with confetti, crown tilted right on photo | MVP-05..10 | Visual and motion feel | `npm run dev`, open a team with a game today, vote, wait for close (or adjust `starts_at`), check reveal on phone |
| Small crown on pitch (lying and upright) and roster | D-14 | Visual | Phone width and desktop |
| Reduced motion shows only resting confetti | MVP-10 | OS setting | Toggle "reduzir movimento" and reload |
| Migration applied in hosted Supabase | MVP-12 | Needs the user's SQL Editor | Run `07-verify.sql`; block 1 must say "TUDO CERTO" |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
