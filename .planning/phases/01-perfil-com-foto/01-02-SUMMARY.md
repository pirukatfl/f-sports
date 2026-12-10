---
phase: 01-perfil-com-foto
plan: 02
subsystem: database
tags: [supabase, postgres, migration, storage, signup]
requires: []
provides:
  - "profiles_name_len check (2..40) after the migration is applied"
  - "sanitizing handle_new_user() (fallback 'Jogador', never e-mail derived)"
  - "avatars bucket limits: 5 MB, image/webp|jpeg|png"
  - "sign-up name input guard minLength 2 / maxLength 40"
affects: [01-01, 01-04]
tech-stack:
  added: []
  patterns: ["single transactional migration: function replace -> backfill -> constraint"]
key-files:
  created:
    - supabase/migrations/20261210000000_perfil.sql
  modified:
    - src/app/login/page.tsx
key-decisions:
  - "Fallback name is the literal 'Jogador', never part of the e-mail (privacy)"
  - "Trim uses E' \\t\\r\\n' so tabs/newlines are stripped, not only spaces"
status: awaiting human migration apply
commits: 1
plan_head_before: 48949a7355a3d8028177934824f5dcac216c0556
plan_head_after: 6c445da
actuals:
  tokens: 2500
  tasks: 1
  commits: 1
---

# Phase 1 Plan 02: Name rule in DB + bucket limits Summary

New migration enforces display name 2..40 chars (backfill first, sanitizing sign-up trigger, check, drop of empty default) and limits the avatars bucket; sign-up name input is guarded natively. Migration NOT applied yet: human step pending.

## Status: awaiting human migration apply

Task 1 (tracer) done and committed. Task 2 (`checkpoint:human-action`, `blocking-human`) is pending: the owner must paste `supabase/migrations/20261210000000_perfil.sql` into the Supabase SQL Editor. Phase verification must not pass until the results below are recorded.

### Human action (Supabase Dashboard > SQL Editor > New query)

1. Paste the whole file and Run. Expected: "Success. No rows returned". If only the `update storage.buckets` block errors, delete it, re-run, and set 5 MB + image/webp, image/jpeg, image/png in Storage > avatars > Edit bucket.
2. Run and note each result:
   - a. `select count(*) from public.profiles where char_length(name) not between 2 and 40;` -> 0
   - b. `select conname, pg_get_constraintdef(oid) from pg_constraint where conname = 'profiles_name_len';` -> 1 row, CHECK (char_length(name) >= 2 AND char_length(name) <= 40)
   - c. `select tgname from pg_trigger where tgname = 'on_auth_user_created';` -> 1 row
   - d. `select position('Jogador' in pg_get_functiondef('public.handle_new_user'::regproc)) > 0;` -> true
   - e. `select column_default from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'name';` -> null
   - f. `select file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars';` -> 5242880 | {image/webp,image/jpeg,image/png}
   - g. `begin; update public.profiles set name = 'a' where id = (select id from public.profiles limit 1); rollback;` -> ERROR 23514 (profiles_name_len)
3. In the app (`npm run dev`) create a new account with name "Teste Cadastro", then `select name from public.profiles order by created_at desc limit 1;` -> "Teste Cadastro".

Resume signal: type "aplicado" with results of a-g and step 3, or describe the error.

### Recorded results (to be filled after human apply)

Pending.

## Task Commits

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Name rule end-to-end + bucket limits | 6c445da | supabase/migrations/20261210000000_perfil.sql, src/app/login/page.tsx |
| 2 | Apply migration (human) | pending | - |

## Verification performed (Task 1)

Automated chain passed: required SQL fragments present, no `split_part`, function replacement precedes backfill precedes `add constraint`, init migration blob hash unchanged (ceabea6b2f0c072a741f5877a30d34b868880a5c), sign-up guard present, `npm run typecheck` clean. SQL itself was not executed locally (no Supabase CLI/psql/Docker).

## Deviations from Plan

None - plan executed exactly as written. Note: `minLength`/`maxLength` were placed right before `placeholder` (after `name`), since `className` precedes `name` in the existing markup; the required grep pattern matches.

## Known Stubs

None.

## Threat Flags

None.

## Self-Check: PASSED

- supabase/migrations/20261210000000_perfil.sql: FOUND
- src/app/login/page.tsx guard: FOUND
- commit 6c445da: FOUND
