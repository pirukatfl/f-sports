---
phase: 02-escalacao
plan: 05
subsystem: team-membership-ui
tags: [nextjs, server-actions, supabase-rls, a11y]
status: complete
requires:
  - "02-03: LineupBoard panel, roster notice region, rosterHead prop"
  - "02-04: ConfirmInline (inline destructive confirmation)"
  - "02-01: delete policy 'dono remove ou jogador sai' and rating cascade (migration written but not yet applied to the live DB; code builds and tests without it)"
provides:
  - "removeMember(teamId, userId) Server Action"
  - "'Remover do time' block in the lineup panel with inline confirmation, success notice and heading focus"
affects: []
tech-stack:
  added: []
  patterns:
    - "Verified delete: .delete().neq('role','owner').select('user_id'); empty result is failure"
    - "Locals copied before await because the selected player disappears after revalidation"
key-files:
  created: []
  modified:
    - src/app/times/[id]/actions.ts
    - src/app/times/[id]/LineupBoard.tsx
decisions:
  - "revalidatePath runs after the delete in every outcome so a stale roster refreshes even when the player already left"
  - "Success notice is set and focus moved to rosterHeadRef inside the same onConfirm success branch (panel unmounts, focus would otherwise fall to body)"
metrics:
  tasks: 2
actuals:
  tokens: 1500
  tasks: 2
  commits: 2
plan_head_before: 1068b891f61854a0945fd0d62b65906339947e4a
plan_head_after: a5a478d
commits: 2
---

# Phase 2 Plan 05: Remover do time Summary

Owner removes a non-owner player from the lineup panel after an inline confirmation, via a verified `removeMember` delete, with an announced "{Nome} saiu do elenco." alert and focus on the roster section heading.

## Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | End-to-end "remover do time" (tracer) | aa59754 | actions.ts, LineupBoard.tsx |
| 2 | Removal feedback, focus, phase suite | a5a478d | LineupBoard.tsx |

## What was built

- `removeMember`: authenticates with `getUser()`, rejects invalid UUIDs and the caller's own id, deletes with `.neq('role', 'owner')` and `.select('user_id')`, always revalidates `/times/{id}`, returns `{ ok: !error && data.length > 0 }`.
- Panel block (hidden when the selected player is the owner) with a 1px `--outline-variant` top border, `ConfirmInline` keyed by `sel.user_id`, copy per UI-SPEC (question, "Manter no time", "Removendo…"). Failure returns "Não foi possível remover {nome}. Tente de novo.", which ConfirmInline shows beside the restored trigger.
- Roster head wrapped in `div[tabIndex=-1]` (`rosterHeadRef`); persistent status region renders `alert ok` for success and `alert` for errors.

## Verification

- `npm test`: 34 pass, 0 fail. `npm run typecheck` and `npm run build` green. All acceptance greps pass.
- Tracer gate: automated verify re-run end-to-end and passed. Human checks (Esc/cancel/confirm, owner row without control, announcement and focus, "Só você" hint) are pending because they need the 02-01 migration applied and a second member.

## Deviations from Plan

None. Plan executed as written. The ledger file under `.git` was not created (shell guard refused the compound command); `plan_head_before` is the known worktree base.

## Known Stubs

None.

## Threat Flags

None. T-02-21/22/23 mitigations are in code (owner-only policy plus role filter, own-id rejection, verified write); the cascade depends on 02-01 being applied.

## Self-Check: PASSED

- src/app/times/[id]/actions.ts, src/app/times/[id]/LineupBoard.tsx: present
- Commits aa59754, a5a478d: present on branch
