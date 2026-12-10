---
phase: 02-escalacao
plan: 03
subsystem: lineup-ui
tags: [nextjs, server-actions, supabase, rls, a11y]
requires:
  - "02-02: LineupBoard panel, lineup.ts helpers, moveToSlot"
  - "02-01: column grants and constraints (migration not yet applied to the live DB; this plan builds and tests without it)"
provides:
  - "setPosition and setNumber Server Actions (PostgREST update + .select('user_id') write check)"
  - "POSITIONS, parsePosition, parseNumber, numberTaken pure helpers"
  - "LineupBoard Posicao group and Numero da camisa form; .input.short"
affects: [02-05]
tech-stack:
  added: []
  patterns:
    - "Shared save(call, okText) helper over useTransition for every panel write"
    - "Empty PostgREST result treated as RLS rejection, not success"
key-files:
  created: []
  modified:
    - src/lib/lineup.ts
    - tests/lineup.test.mjs
    - src/app/times/[id]/actions.ts
    - src/app/times/[id]/LineupBoard.tsx
    - src/app/globals.css
decisions:
  - "Number form uses onSubmit + preventDefault with a plain submit button instead of SubmitButton (useFormStatus does not see a transition-started save, and a form action would reset the field on error)"
  - "Name lookup for a taken number runs only after 23505; no pre-check query"
metrics:
  tasks: 2
  files: 5
status: complete
actuals:
  tasks: 2
  commits: 2
plan_head_before: b78292c2c6d5152201bc2805e3c5a31e0bc781f3
plan_head_after: b6663c98200c49de41c8a681eab5ee27ea62738b
commits: 2
completed: 2026-12-10
---

# Phase 2 Plan 03: Position and jersey number Summary

The owner sets each player's position (GOL/FIX/ALA/PIV, saved on tap) and jersey number (1-99, unique per team, clearable) from the lineup panel, through two Server Actions that write via RLS and verify the write.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 (tracer, tdd) | Posicao group -> setPosition -> .select('user_id') -> revalidated roster | 5b3be62 |
| 2 (tdd) | Numero da camisa form -> setNumber -> 23505 name lookup, range error, clear | b6663c9 |

RED was run before GREEN for both tasks (the new test imports failed with a missing-export SyntaxError, then passed); each task is one commit containing tests and implementation.

## Verification

- `npm test` 34 pass / 0 fail (14 in tests/lineup.test.mjs), `npm run typecheck` clean, `npm run build` passes.
- All acceptance greps for both tasks pass (no `type="number"`, `.neq('user_id'`, `'23505'`, `noValidate`, `inputMode="numeric"`, `.input.short`).
- Tracer gate: Task 1's verify (tests, typecheck, build, greps) re-ran green before Task 2.
- Not done here (needs the live DB after 02-01's migration is applied, plus a phone): position change, number save / duplicate / invalid / clear flows, numeric keyboard, supabase-js `error.code` surfacing for 23505 (RESEARCH assumption A4).

## Deviations from Plan

### Recorded in the plan
- Number form without `SubmitButton` (UI-SPEC section 6 item 6), as described in Decisions.

### Auto-fixed
**1. [Rule 3 - Blocking] `node_modules` missing in the worktree** - ran `npm ci` (lockfile only, no new dependency).

Extra test case (not a deviation): `parseNumber('00')` is undefined (passes the regex, fails the 1..99 range).

Otherwise the plan was executed as written. `move` in LineupBoard now delegates to `save`, with unchanged behavior.

## Known Stubs

None.

## Threat Flags

None beyond the plan's threat model (T-02-13 .select + empty result mapped to the owner-only message; T-02-14 parsers before any query; T-02-16 only the unique constraint decides; T-02-15 lookup uses the owner's JWT inside the team).

## Self-Check: PASSED

- Files: src/lib/lineup.ts, tests/lineup.test.mjs, src/app/times/[id]/actions.ts, src/app/times/[id]/LineupBoard.tsx, src/app/globals.css - FOUND (modified)
- Commits 5b3be62, b6663c9 - FOUND in branch history
