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

---

## Wave 0 Requirements

- [ ] `tests/mvp.test.mjs` — pure lib `src/lib/mvp.ts`
- [ ] `tests/motion-css.test.mjs` — `--d-confetti` in the token list; falling confetti only under no-preference
- [ ] `.planning/phases/FS-07-mvp-da-partida/07-verify.sql` — block 0, block 1 (exception for `team_player_ratings`), scenario blocks
- [ ] Local probe scripts (session temp, not committed — precedent from 04.3 `prova/`)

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
