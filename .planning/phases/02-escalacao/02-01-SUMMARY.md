---
phase: 02-escalacao
plan: 01
subsystem: database
tags: [supabase, postgres, migration, rls, rpc, lineup]
requires: []
provides:
  - "unique (team_id, number) as team_members_team_number_key, after duplicates are nulled (keeps earliest joined_at)"
  - "owner-only UPDATE restricted to (position, number, slot) via revoke + column grant + with check"
  - "delete policy where the owner cannot leave or be removed"
  - "public.set_lineup_slot(p_team uuid, p_user uuid, p_slot int): invoker-mode atomic slot swap"
  - "peer_ratings composite FKs to team_members on delete cascade"
affects: [02-02, 02-03]
tech-stack:
  added: []
  patterns: ["single transactional migration + notify pgrst after commit", "park-on-bench-first swap so immediate unique constraints never collide"]
key-files:
  created:
    - supabase/migrations/20261211000000_escalacao.sql
    - .planning/phases/02-escalacao/02-verify.sql
  modified: []
key-decisions:
  - "set_lineup_slot is security invoker with search_path '' and an explicit is_team_owner check, so RLS and column grants still apply"
  - "Both team_members unique constraints stay immediate so accept_invite (on conflict do nothing) keeps working"
status: awaiting human migration apply
commits: 1
plan_head_before: ef75ddd1428aa6d8f862b081806f8e5359bad6cc
plan_head_after: cf8badf4e39841fe24b463637ac717033d8ab0fa
actuals:
  tokens: 6000
  tasks: 1
  commits: 1
---

# Phase 2 Plan 01: Lineup rules in the database Summary

One new migration puts every lineup rule in Postgres (unique jersey number per team, owner edits limited to position/number/slot, atomic slot swap RPC, protected owner row, ratings that cascade with membership), plus a copy-paste verification SQL. The migration is NOT applied yet: the human step is pending.

## Status: awaiting human migration apply

Task 1 (tracer) is done and committed (`cf8badf`). Task 2 (`checkpoint:human-action`, `blocking-human`) is pending: the owner must paste `supabase/migrations/20261211000000_escalacao.sql` into the Supabase SQL Editor and run the blocks of `.planning/phases/02-escalacao/02-verify.sql`. Phase verification must not pass until the results below are recorded. Nothing was applied to Supabase by the executor.

Task 1 automated verify passed (required fragments, no "security definer", no "deferrable", dedupe < unique < orphan cleanup < FKs < commit < notify ordering, `request.jwt.claims` present in 02-verify.sql, 9 `rollback;` in 02-verify.sql, init.sql and perfil.sql blob hashes unchanged: `ceabea6b...` and `a7a1c843...`).

### Human action (Supabase Dashboard > SQL Editor > New query, one block at a time)

Prerequisite: a team with the owner and at least one other player (generate an invite link in the app and open it with a second account).

1. Block 0 of `02-verify.sql`: note TEAM_ID, OWNER_ID, MEMBER_ID and two players PLAYER_A and PLAYER_B of the same team.
2. Block 1 (pre-flight, BEFORE the migration): note how many repeated-number rows (1a) and orphan ratings (1b) exist. They will be nulled/deleted (one-way). If you disagree, stop here.
3. Open `supabase/migrations/20261211000000_escalacao.sql`, copy everything, paste into a new query and Run. Expected: "Success. No rows returned".
4. Blocks 2 to 8, replacing the markers with the noted ids. Expected:
   - 2a: 3 constraints; 2b: UPDATE columns = number, position, slot; 2c: "dono escala" with with-check, "dono remove ou jogador sai" with `role <> 'owner'`; 2d: prosecdef = false; 2e: anon = false, authenticated = true
   - 3: PLAYER_A in slot 1, swap done, empty position filled with the slot role
   - 4a: ERROR 42501 forbidden; 4b: 0 rows
   - 5: ERROR 42501 (permission denied)
   - 6: 0 rows
   - 7: ERROR 23505 on team_members_team_number_key
   - 8: 1 row
5. In the app (`npm run dev`), accept a still-valid invite with the second account (or create a new one and accept): joining a team still works.

Resume signal: type "aplicado" and paste the pre-flight and block 2-8 results (and the invite test), or describe the error.

### Recorded results (to be filled after human apply)

- 2026-12-10: user applied `20261211000000_escalacao.sql` in the Supabase SQL Editor ("Success" after a first attempt that ran the verify file before the migration). Check `select prosecdef from pg_proc where proname = 'set_lineup_slot'` returned `false` (function exists, security invoker). Blocks 3–8 of 02-verify.sql not reported; covered by the in-app human checks.

## Deviations from Plan

None - plan executed exactly as written. The migration body is the RESEARCH skeleton transcribed with the planned names and order; the header comments avoid mentioning rejected alternatives.

## Known Stubs

None.

## Threat Flags

None. All threats T-02-01 to T-02-08 are mitigated in the migration file and confirmed only after the human verification above.

## Self-Check: PASSED

- FOUND: supabase/migrations/20261211000000_escalacao.sql
- FOUND: .planning/phases/02-escalacao/02-verify.sql
- FOUND: commit cf8badf
