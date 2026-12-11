---
phase: 04-varios-esportes-e-painel-admin
plan: 02
subsystem: campinho-escalacao
status: complete
tags: [esportes, formation, pitch, lineup, css, ESP-05]
requires:
  - "04-01 migration (sports.formation/has_goalkeeper/shape/starters, positions, sport_slots, skills.active, 22023/23503 from the DB): code only, live checks deferred"
provides:
  - "src/lib/formation.ts: MAX_STARTERS, parseFormation, startersOf, checkFormation, formationIssue, FORMATION_COPY, formationError, columnsOf, formationSpots, isDense, depthOf, formationText, countLabel, pitchLabel, previewLabel, sportConfig"
  - "SportConfig, PitchShape types; Position = string"
  - "Generic Pitch with props lines, goalkeeper, shape, suggest, players, selectedId, onPick, disabled, preview, label"
  - "Data-driven lineup.ts (spotLabel/destLabel take the slot's sigla or null; 22023/23503 copy)"
  - "Phase-4 CSS: select.input, .pitch.campo, .pitch .goal, .pitch.dense + --depth, .entry(.off), .slots"
affects: [04-03, 04-04, 04-05]
tech-stack:
  added: []
  patterns:
    - "SportConfig built once per team page from sports + positions + sport_slots and passed to client islands"
    - "Format-only parsing in actions; the database decides the real slot range and position membership"
key-files:
  created:
    - src/lib/formation.ts
    - tests/formation.test.mjs
  modified:
    - src/lib/types.ts
    - src/lib/lineup.ts
    - tests/lineup.test.mjs
    - src/components/Pitch.tsx
    - src/app/times/[id]/page.tsx
    - src/app/times/[id]/LineupBoard.tsx
    - src/app/times/[id]/actions.ts
    - src/components/RosterPanel.tsx
    - src/app/globals.css
    - src/app/login/page.tsx
decisions:
  - "Pitch y spacing uses min(56, 78/(n-1)) (RESEARCH Pitfall 9); futsal spots [[8,50],[28.7,50],[49.3,22],[49.3,78],[70,50]]"
  - "SportConfig.slots = 1..sports.starters; suggest keeps a sport_slots sigla only when it is an ACTIVE position"
  - "The team page throws 'time: leitura do esporte falhou' when the sport cannot be read; it never falls back to futsal"
  - "The login illustration passes the futsal drawing explicitly (lines [1,2,1], goleiro, quadra, no suggestions); there is no team or sport on that page"
  - "The formation label keeps the old markup ('label muted', no inner .num) so futsal looks identical"
metrics:
  duration: "~35 min"
  completed: 2026-12-11
actuals:
  tokens: 12500
  tasks: 3
  commits: 3
plan_head_before: 5c7989ea3e3376cd6dcab6285446daaa5decb099
plan_head_after: 945746d8260749053192afa2eb1830de0b587ded
---

# Phase 4 Plan 02: Campinho e escalação pelo esporte do time Summary

The team page now builds a `SportConfig` from `sports`, `positions` and `sport_slots`. The pitch computes its spots with `formationSpots(lines, goalkeeper)`, draws a quadra or a campo, and turns dense for full formations. The owner's lineup panel takes its destinations and position buttons from the sport. `lineup.ts` has no futsal constants left. The new DB codes 22023 and 23503 come back as fixed pt-BR text and refresh the page. Futsal renders as before: 5 spots in 1-2-1 + goleiro, the same quadra markings, "Formação 1-2-1" and "5v5 // n escalados".

## Tasks

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Tracer: team page draws its sport (formation.ts, generic Pitch, SportConfig) | aab9256 | src/lib/formation.ts, tests/formation.test.mjs, src/lib/types.ts, src/components/Pitch.tsx, src/app/times/[id]/page.tsx, src/app/times/[id]/LineupBoard.tsx, src/app/login/page.tsx |
| 2 | Data-driven lineup (no futsal constants, 22023/23503) | 4dd2441 | src/lib/lineup.ts, tests/lineup.test.mjs, src/components/Pitch.tsx, src/app/times/[id]/LineupBoard.tsx, src/app/times/[id]/actions.ts |
| 3 | Phase-4 CSS contract + stale RosterPanel comment | 945746d | src/app/globals.css, src/components/RosterPanel.tsx |

## What changed

- **formation.ts** is pure: it has only `import type`, and Node loads it directly in tests. It contains the RESEARCH §3 code verbatim, plus `depthOf`, `formationIssue` (checks vazia, caracteres, linha, linhas, titulares, in that order), `FORMATION_COPY` (a Map, so `'__proto__'` gives undefined), `formationError`, `formationText`, `countLabel` (singular "1 titular"), `pitchLabel`, `previewLabel` and `sportConfig`. A test checks that `checkFormation === null` exactly when `formationIssue !== null` over 18 samples × goalkeeper true/false.
- **Pitch**:
  - Spots come from `formationSpots`, with slot n = index + 1.
  - It adds `.campo` and `.dense`, and sets `--depth` when dense. `.goal.l`/`.goal.r` are drawn only on campo.
  - An empty target dot shows the suggested sigla, or the slot number in `span.num` when there is no suggestion.
  - Preview mode: `role="img"`, all spots `.spot.empty`, and the pill "Vaga {n}".
  - Read-only aria-label: `pitchLabel(...)`. Editable mode keeps "Campinho: titulares".
- **/times/[id]**:
  - Loads `sports` (`.single()`), positions (ordered by sort, then key) and `sport_slots` (ordered by slot).
  - Skills are filtered with `.eq('active', true)` and ordered by sort, then key.
  - Shows "Formação {formation}", the tag `{T}v{T} // {n} escalados` and a `tag-soft` with the sport name.
- **LineupBoard**:
  - Destinations: `sport.slots.map`, labeled `{n} · {SIGLA}` or just `{n}`, with aria-label `destLabel(..., role)`.
  - Positions: `sport.positions.map`, with text = sigla and aria-label `{SIGLA}, {nome}`.
  - A deactivated position presses no button; `nowLine` still shows it.
- **lineup.ts**:
  - `parsePosition` checks only the format `^[A-Z]{2,4}$`.
  - `parseSlot` accepts 1..15 or null.
  - ERRORS gains 22023 and 23503.
  - `spotLabel`/`destLabel` take `role: string | null` and leave the position out when it is null.
- **actions.ts**: `moveToSlot` revalidates and returns the 22023 text. `setPosition` does the same for 23503. The P0002 branch is unchanged.
- **globals.css**: only the UI-SPEC allowlist was added. The quadra rules are byte-identical, and there are no shadows, gradients or blur.

## Verification

- `npm test`: 71 pass, 0 fail (formation 12, lineup 16, the rest unchanged).
- `npm run typecheck`: clean.
- `npm run build`: green.
- Every `<automated>` verify block of Tasks 1–3 passes, including the inline futsal-spots and 4-4-2 starter check, the negative greps for `SLOT_POSITION`, `export const SLOTS|POSITIONS`, `v <= 5`, "Formação 1-2-1", "5v5" and `'GOL' | 'FIX'`, and the CSS greps.
- RED evidence before each GREEN:
  - `tests/formation.test.mjs` failed at first because the module did not exist yet.
  - The rewritten `tests/lineup.test.mjs` had 7 assertion failures (removed exports still present, parseSlot 6/15, 22023/23503, labels without a role, parsePosition format) before `lineup.ts` changed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Login page Pitch call**
- **Found during:** Task 1
- **Issue:** `src/app/login/page.tsx` renders `<Pitch players={[]} />` as a decorative illustration. The plan did not list it. With the new required props (`lines`, `goalkeeper`, `shape`, `suggest`), typecheck would fail.
- **Fix:** The illustration passes `lines={[1, 2, 1]} goalkeeper shape="quadra" suggest={{}}` explicitly, with a comment explaining why. That page has no team and no sport, and its caption already says "Modo: 5v5 quadra" (marketing copy is out of scope per RESEARCH). This is not a coordinate map or a slot/position list.
- **Files modified:** src/app/login/page.tsx
- **Commit:** aab9256

**2. [Tooling] Build inside the worktree**
- The `node_modules` junction resolves outside the worktree, so Turbopack refused to build ("Could not find the Next.js package"). For the build run only, `turbopack.root` was set to the main checkout in `next.config.ts`. The file was restored with `git checkout -- next.config.ts` before committing and was never committed.

### Process note
- TDD for Task 2 ran RED, then GREEN, but went into one commit per task, as the orchestrator asked ("commit each task atomically"). There are no separate `test(...)` commits. The plan type is `execute`, so the plan-level TDD gate does not apply.

## Deferred (live DB, after 04-01 is applied)
- Until 04-01's migration is applied, `/times/[id]` throws `time: leitura do esporte falhou`. The `sports` columns, `positions` and `sport_slots` don't exist yet, so this is expected.
- Human checks from the plan:
  - The futsal page looks the same for owner and member.
  - The panel shows "1 · GOL" … "5 · PIV" + Banco and GOL/FIX/ALA/PIV.
  - Move, swap, bench, position and number work.
  - The screen-reader names match phase 2.
- The campo/dense visual backstops wait for 04-05.

## Known Stubs
None.

## Threat Flags
None. No new endpoint or trust boundary. T-04-14 and T-04-15 are mitigated as planned: format-only parsing, the DB decides, and SQLSTATE goes through a Map to fixed text, with `'__proto__'` giving the generic text (unit-tested). T-04-16 is unchanged: LineupBoard is rendered only in the isOwner branch. T-04-SC: no packages were installed.

## Self-Check: PASSED
- FOUND: src/lib/formation.ts, tests/formation.test.mjs, src/lib/types.ts, src/lib/lineup.ts, src/components/Pitch.tsx, src/app/globals.css
- FOUND commits: aab9256, 4dd2441, 945746d (ancestors of HEAD)
