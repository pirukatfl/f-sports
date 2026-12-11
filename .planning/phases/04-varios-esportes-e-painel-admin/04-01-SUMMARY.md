---
phase: 04-varios-esportes-e-painel-admin
plan: 01
subsystem: database
tags: [supabase, postgres, rls, migration, admin, multi-sport]
status: complete
applied: "2026-12-11: usuário aplicou a migration e rodou as outras queries (admin + conferência); resultados detalhados não informados"
requires:
  - supabase/migrations/20261212000000_habilidades.sql (sports, skills.sport, teams.sport)
  - supabase/migrations/20261211000000_escalacao.sql (set_lineup_slot, team_members column grants)
provides:
  - admins table + public.is_admin()
  - sports.active/formation/has_goalkeeper/shape + generated starters
  - positions, sport_slots + sync_sport_slots trigger
  - skills.active + skills_label_len
  - team_members.sport + composite FKs (team sport, position, slot with SET NULL (slot))
  - admin-only RLS/column grants on sports, positions, sport_slots, skills
  - sport_team_counts(), sport_teams_over(text, int), teams_by_sport()
  - active-sport team creation, active-skill peer ratings, set_lineup_slot by sport
  - 04-verify.sql (pre-flight, structure, admin, writes, teams, lineup/ratings)
affects: [04-02, 04-03, 04-04, 04-05]
tech-stack:
  added: []
  patterns:
    - "Admin marker table with select-own RLS and no write grants; security definer is_admin() with search_path ''"
    - "Denormalized team_members.sport + composite FKs for sport-scoped validation"
    - "Generated column for starter count; definer trigger keeps sport_slots in step"
key-files:
  created:
    - supabase/migrations/20261213000000_esportes.sql
    - .planning/phases/04-varios-esportes-e-painel-admin/04-verify.sql
  modified:
    - CLAUDE.md
decisions:
  - "Migration body transcribed verbatim from 04-RESEARCH.md Code Examples §1 (probed on Postgres 16.14); only addition is teams_by_sport() in part 6"
  - "Admin marker is the admins table (no profiles flag); only the SQL Editor writes it"
  - "No delete grant/policy on sports, positions, sport_slots or skills; deactivate instead"
  - "No trigger fallback for Postgres < 15; pre-flight 1a stops the user instead"
metrics:
  duration: "~15 min"
  completed: 2026-12-11
actuals:
  tokens: 8700
  tasks: 2
  commits: 2
plan_head_before: 5c7989ea3e3376cd6dcab6285446daaa5decb099
plan_head_after: c63c0e5edfd5b2c9f8073e2ae10408ed329f3837
---

# Phase 4 Plan 01: Esportes no banco (admin, formação, posições, vagas) Summary

One migration turns the futsal constants into data: an `admins` table with a definer `is_admin()`, sport formation/goalkeeper/shape/active with a generated starter count, per-sport positions and slot suggestions kept in step by a definer trigger, team members validated by composite FKs (slot FK benches with `ON DELETE SET NULL (slot)`), admin-only writes via RLS plus column grants, admin-only counts plus `teams_by_sport()`, active-sport team creation, active-skill ratings and `set_lineup_slot` reading `sport_slots`. A copy-paste `04-verify.sql` covers pre-flight, structure and behaviour. **Not applied yet:** Task 3 (human action) is pending.

## Tasks

| Task | Name | Status | Commit | Files |
| ---- | ---- | ------ | ------ | ----- |
| 1 | Migration esportes + 04-verify.sql (tracer) | done | 9773ad2 | supabase/migrations/20261213000000_esportes.sql, .planning/phases/04-varios-esportes-e-painel-admin/04-verify.sql |
| 2 | CLAUDE.md "Domínio (resumo)" on the multi-sport model | done | c63c0e5 | CLAUDE.md |
| 3 | [BLOCKING] Pre-flight, apply in SQL Editor, mark admin, run 04-verify.sql | **PENDING (human-action)** | — | — |

## Verification

- Task 1 automated chain: passed (all fragments, node order check, verify.sql content, the four applied migrations' blob hashes unchanged: init ceabea6b, perfil a7a1c843, escalacao 2fdfa86f, habilidades 8012a089).
- Task 1 acceptance: `create table public.admins` = 1; `security definer set search_path = ''` = 5; `on delete set null (slot)` = 1; `create function public.teams_by_sport()` = 1; `alter table public.profiles` = 0; delete grant/policy lines = 0; `rollback;` in 04-verify.sql = 28; `SEU_EMAIL_AQUI` = 4 (blocks 0b, 3a and the top notes/comment).
- Diff of the migration body against the RESEARCH §1 draft: identical except the 14 added lines of `teams_by_sport()` after the `sport_teams_over` grants.
- Task 2 automated chain: passed; the "Admin com controle total" rule line and all other lines are byte-identical.
- The SQL was NOT executed here (no Supabase CLI, psql or Docker); the live run is Task 3.

## Task 3 results (applied by user 2026-12-11, "pronto, rodei a migrations e as outras queries"; block outputs not reported)

Awaiting the user. When answered, record here verbatim (never the email): PG version from 1a, pre-flight 1b-1g, migration run result, admin marked (3a/3b), blocks 2a-2i, 3c-3h, 4a-4k, 5a-5c, 6a-6f, futsal team page and lineup check, optional phase-3 blocks 3a-3c.

## Deviations from Plan

None - plan executed exactly as written. (Line endings: new files are committed with LF, as the index stores the applied migrations; `core.autocrlf=true` handles the working copy.)

## Known Stubs

None.

## Threat Flags

None beyond the plan's threat model (T-04-01..T-04-13 are all implemented in the migration; T-04-10 accepted).

## Self-Check: PASSED

- FOUND: supabase/migrations/20261213000000_esportes.sql
- FOUND: .planning/phases/04-varios-esportes-e-painel-admin/04-verify.sql
- FOUND: CLAUDE.md (updated)
- FOUND: commit 9773ad2
- FOUND: commit c63c0e5
