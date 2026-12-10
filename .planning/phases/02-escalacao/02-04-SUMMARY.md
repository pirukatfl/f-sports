---
phase: 02-escalacao
plan: 04
subsystem: team-membership-ui
tags: [nextjs, server-actions, supabase-rls, a11y]
status: complete
requires:
  - "02-02: member/owner split in src/app/times/[id]/page.tsx, isUuid in src/lib/lineup.ts"
  - "02-01: team_members delete policy (migration not yet applied to the live DB; code builds and tests without it)"
provides:
  - "ConfirmInline: reusable inline destructive confirmation (for 02-05 'Remover do time')"
  - "leaveTeam Server Action (deletes only the session user's own non-owner row)"
  - "/times ?ok=saiu success alert; member 'no starters yet' hint"
affects: [02-05]
tech-stack:
  added: []
  patterns:
    - "Inline confirm swap with focus on the safe button, Esc with stopPropagation, focus returned to the trigger on every exit"
    - "Server Action returns an error object on failure and redirects on success (revalidatePath before redirect)"
key-files:
  created:
    - src/components/ConfirmInline.tsx
    - src/app/times/[id]/LeaveTeam.tsx
  modified:
    - src/app/times/actions.ts
    - src/app/times/[id]/page.tsx
    - src/app/times/page.tsx
decisions:
  - "Followed UI-SPEC section 10 (delete fs_last_team cookie when it equals the team left) over RESEARCH Pitfall 8, as recorded in the plan"
  - "ConfirmInline returns focus to the trigger on cancel, Esc and error (fixes the WR-07 gaps of PhotoControls without touching PhotoControls)"
metrics:
  tasks: 2
  commits_note: "see actuals"
actuals:
  tokens: 6000
  tasks: 2
  commits: 2
plan_head_before: b78292c2c6d5152201bc2805e3c5a31e0bc781f3
plan_head_after: 61de4a440d1ea54ee1d19f416f702e39be678ae4
commits: 2
completed: 2026-12-10
---

# Phase 2 Plan 04: Sair do time Summary

Members leave a team through an inline confirmation (no modal, no native confirm) and land on /times with "Você saiu do {time}."; the owner never sees the control and `leaveTeam` cannot delete the owner row.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 (tracer) | Leave flow end to end: ConfirmInline, LeaveTeam, leaveTeam, rail button | 71628ae |
| 2 | /times success alert for ?ok=saiu and member no-starters hint | 61de4a4 |

## What was built

- `src/components/ConfirmInline.tsx`: trigger button swaps for a `role="group"` with the question, a confirm button (shows the pending label while busy) and a cancel button that receives focus on open. Esc closes it (when not busy) and calls `stopPropagation` so the lineup board's document-level Esc (02-05) does not also fire. Focus goes back to the trigger on cancel, Esc and error; errors render in a `p.alert role="alert"` under the button.
- `leaveTeam(teamId)` in `src/app/times/actions.ts`: validates the session user and `isUuid(teamId)`, reads the team name before the delete (RLS hides the team afterwards), deletes with `.eq('user_id', user.id).neq('role', 'owner').select('user_id')` and fails on error or empty result. On success it deletes `fs_last_team` when it equals the team, calls `revalidatePath('/', 'layout')`, then `redirect('/times?ok=saiu&time=...')`.
- `LeaveTeam.tsx` wires copy and `leaveTeam` into `ConfirmInline`; rendered in the "Sua ficha neste time" rail card only when `!isOwner`.
- `/times` renders `p.alert.ok` only for the exact code `saiu` (time label cut to 40 code points, falls back to "time"); `?ok=__proto__` renders nothing.
- Members with zero starters read "O dono ainda não escalou os titulares." under the unchanged `<Pitch players={players} />`.

## Verification

- `npm run typecheck`, `npm run build`, `npm test` (31/31) green after Task 2; Task 1 automated verify passed before its commit.
- Not exercised against a live database: the 02-01 migration is not applied yet, and the human checks need two real accounts (member leave with Esc / cancel / confirm paths, owner has no control, /times messages, bottom-nav Campinho after leaving).

## Deviations from Plan

None - plan executed exactly as written. (The cookie cleanup over RESEARCH Pitfall 8 was already recorded in the plan.)

## Threat Flags

None. T-02-17 and T-02-18 are mitigated by the `neq('role', 'owner')` and `eq('user_id', user.id)` filters; T-02-20 by the cookie cleanup.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: src/components/ConfirmInline.tsx, src/app/times/[id]/LeaveTeam.tsx
- FOUND commits: 71628ae, 61de4a4
