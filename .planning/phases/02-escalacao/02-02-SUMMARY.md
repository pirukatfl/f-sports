---
phase: 02-escalacao
plan: 02
subsystem: lineup-ui
tags: [nextjs, server-actions, supabase-rpc, a11y, css]
requires:
  - "02-01: RPC set_lineup_slot (migration not yet applied to the live DB; this plan builds and tests without it)"
provides:
  - "moveToSlot Server Action -> set_lineup_slot RPC"
  - "LineupBoard: owner-only selection board (roster + pitch as selectors/destinations, panel)"
  - "src/lib/lineup.ts pure helpers covered by node:test"
affects: [02-03, 02-04, 02-05]
tech-stack:
  added: []
  patterns:
    - "Owner/member split by server-side conditional on teams.owner_id (no CSS hiding)"
    - "Pure helper module loaded by node --test via type stripping"
key-files:
  created:
    - src/lib/lineup.ts
    - tests/lineup.test.mjs
    - src/app/times/[id]/actions.ts
    - src/app/times/[id]/LineupBoard.tsx
  modified:
    - src/app/times/[id]/page.tsx
    - src/components/RosterPanel.tsx
    - src/components/Pitch.tsx
    - src/app/globals.css
decisions:
  - "No optimistic move: follows UI-SPEC section 3 (approved) instead of RESEARCH Pattern 4; describeMove computes the success copy from the pre-move state and the page redraws from revalidated props"
  - "Pitch role is group when editable, img for members, so buttons stay visible to assistive tech"
metrics:
  tasks: 3
  files: 8
status: complete
actuals:
  tasks: 3
  commits: 4
plan_head_before: ef75ddd1428aa6d8f862b081806f8e5359bad6cc
plan_head_after: 80b114377947cb423c8097840e72f1ca5aee0fa0
commits: 4
completed: 2026-12-10
---

# Phase 2 Plan 02: Escalacao core (select player, pick destination) Summary

Owner picks a player from the roster or the pitch, then a slot 1-5 or the bench from a non-modal panel or straight on the pitch; the move is one `set_lineup_slot` RPC through the `moveToSlot` Server Action and the page revalidates. Members get the unchanged read-only views plus the "Dono" tag, with no edit markup.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 (tracer) | Roster -> panel -> moveToSlot -> RPC -> revalidated page | 6e09fa0 |
| 2 (tdd) RED | node:test cases for every lineup.ts export | b99f67a |
| 2 (tdd) GREEN | Pitch as selector/destination, keyboard (Esc, focus return), accessible names, hints, "player left" notice | 292f953 |
| 3 | Contract visuals: 16-bit cursor, destinations, selected row, pressed options, bottom sheet / sticky strip | 80b1143 |

## Verification

- `npm test` 31 pass / 0 fail (11 in tests/lineup.test.mjs), `npm run typecheck` clean, `npm run build` passes.
- Acceptance greps for all three tasks pass (RPC call with named args, no `error.message`, no `showModal`, member-branch guard lines unchanged, `role="group"` + `role="img"`, `data-slot`, `Escape`, `isConnected`, `z-index: 40` before the desktop `position: sticky`, no shadow/gradient/blur, 2 `clip-path`).
- Tracer gate: the tracer's `<verify>` (inline node check, typecheck, build, greps) re-ran green before expansion.
- Not done here (needs live DB / browser, per plan human-checks): owner flow after 02-01's migration is applied, member HTML check, keyboard + screen reader pass, visuals at 360x740 / iPhone / 1280x800.

## Deviations from Plan

### Recorded in the plan
- No optimistic move (UI-SPEC section 3 over RESEARCH Pattern 4): `applyMove` replaced by `describeMove`.

### Auto-fixed
**1. [Rule 3 - Blocking] `node_modules` missing in the worktree** - ran `npm ci` (lockfile only, no new dependency).

**2. [Rule 1 - Acceptance] Pitch role attributes written as two literal JSX branches** - an attribute spread would not satisfy the acceptance greps for `role="group"` / `role="img"`; behavior is identical.

Otherwise the plan was executed as written. Minor: the Esc handler repeats the small focus-return logic of `close()` because it lives inside an effect closure.

## Known Stubs

None.

## Threat Flags

None beyond the plan's threat model (T-02-09..12 mitigated: `getUser()` inside the action, `isUuid`/`parseSlot` before the query, Map-based fixed pt-BR error copy, server-side owner branch).

## Self-Check: PASSED

- Files: src/lib/lineup.ts, tests/lineup.test.mjs, src/app/times/[id]/actions.ts, src/app/times/[id]/LineupBoard.tsx - FOUND
- Commits 6e09fa0, b99f67a, 292f953, 80b1143 - FOUND in branch history
