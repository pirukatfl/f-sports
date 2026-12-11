---
phase: 04-varios-esportes-e-painel-admin
plan: 04
subsystem: times-avaliacao-perfil
status: complete
tags: [esportes, criar-time, habilidades-ativas, admin-entry, ESP-04, ESP-05, ESP-01]
requires:
  - "04-01 migration (applied 2026-12-11): policy 'cria time próprio' requires an active sport (42501), skills.active, rpc is_admin()"
  - "04-02: select.input CSS"
  - "src/lib/ratings.ts isSportKey"
provides:
  - "createTeam(name, sport) with fixed error codes ?erro=criar|esporte"
  - "/times sport select (active sports, futsal default), sport name per team in the list"
  - "/avaliar and /perfil (pages and actions) on active skills only"
  - "/perfil 'Média por time' counting only active skills"
  - "/perfil Admin section (only when rpc('is_admin') is true) linking to /admin"
affects: [04-05]
tech-stack:
  added: []
  patterns:
    - "URL error codes rendered only through a Map of fixed codes"
    - "Active-skill filter in the query (.eq('active', true), order sort then key); aggregate rows filtered by the active key set"
key-files:
  created: []
  modified:
    - src/app/times/actions.ts
    - src/app/times/page.tsx
    - src/app/avaliar/page.tsx
    - src/app/avaliar/actions.ts
    - src/app/perfil/page.tsx
    - src/app/perfil/actions.ts
decisions:
  - "The sport select always shows, even with one active sport; with none, an alert replaces it and 'Criar time' is disabled"
  - "createTeam: a malformed sport key and RLS 42501 both go to ?erro=esporte; any other error to ?erro=criar"
  - "/perfil reads rpc('is_admin') directly (no import of 04-03's src/lib/admin.ts); admin = no error and data === true"
  - "'Média por time' is computed after the skills read and keeps only aggregate rows whose skill is in the active key set (skill keys are unique across sports)"
metrics:
  duration: "~20 min"
  completed: 2026-12-11
actuals:
  tokens: 3600
  tasks: 2
  commits: 2
plan_head_before: 32aef033685a94c84a7f1ef96b29b92563ce66de
plan_head_after: df2e295dad5a4dc07fac527a4f4a51d10ce28f27
---

# Phase 4 Plan 04: Esporte ao criar time, habilidades ativas e entrada do admin Summary

When creating a team on `/times`, the owner picks the sport from a select of active sports. Futsal is preselected, and the help line says "O esporte não muda depois.". `createTeam` checks the key format and inserts `{ name, sport }`. An unknown or inactive sport (RLS 42501) comes back as the fixed text "Esse esporte não está mais disponível. Escolha outro.". The list shows each team's sport under its name. `/avaliar` and `/perfil` show and save only active skills, and "Média por time" ignores deactivated ones. Admins get an "Admin · Abrir painel admin" section at the end of `/perfil`.

## Tasks

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Tracer: owner creates a team choosing the sport (select, createTeam, fixed error codes, sport in list) | 4aec865 | src/app/times/actions.ts, src/app/times/page.tsx |
| 2 | Active skills in /avaliar and /perfil (lists, saves, team averages) + Admin entry in /perfil | df2e295 | src/app/avaliar/page.tsx, src/app/avaliar/actions.ts, src/app/perfil/page.tsx, src/app/perfil/actions.ts |

## What changed

- **createTeam** (`src/app/times/actions.ts`):
  - `name` is the trimmed form value.
  - If `sport` is not a string or fails `isSportKey`, it redirects to `/times?erro=esporte` before any query.
  - The insert is `{ name, sport }`. Error `'42501'` goes to `?erro=esporte`, any other error to `?erro=criar`, and success to `/times/{id}`.
  - `createInvite` and `leaveTeam` are untouched.
- **/times** (`src/app/times/page.tsx`):
  - Teams (`id, name, sport`) and all sports (ordered by sort, then key) are read in parallel.
  - The error alert comes only from `ERRORS.get(erro)` with the codes `criar` and `esporte`. The raw value is never rendered, and an array `erro` is ignored. `?ok=saiu` is unchanged.
  - In the list, the left side is `div.stack-xs` with the name and `span.label.muted` with the sport label (or the key if the label is missing). The right side still says "Abrir campinho".
  - In the create card, the "Esporte" field (`select.input name="sport" required`) comes between the title and "Nome do time".
    - Options read "{label} · {N} titulares", or "1 titular" for a single starter.
    - The default is futsal, or the first active sport if futsal is inactive.
    - With no active sport, `p.alert` "Nenhum esporte disponível agora. Tente mais tarde." replaces the field and the button is `disabled`.
- **/avaliar**: the page's skills query has `.eq('active', true).order('sort').order('key')`, and `savePeerRatings` has `.eq('active', true)`. Hints, team averages and the colleague list all derive from that list.
- **/perfil**:
  - `saveSelfRatings` has `.eq('active', true)`.
  - The page's skills query has the active filter and the `key` tie-break.
  - `teamAverages` now runs after the skills read and keeps only rows whose skill is in the active key set. Both the overall and the vote line use that filter.
  - `rpc('is_admin')` joins the first `Promise.all`. Only when `!adminError && data === true` does it render `section.section.roomy > div.stack` with `h2.label.accent` "Admin", `p.muted` "Esportes, posições e habilidades do app." and `Link.btn` to `/admin` "Abrir painel admin". This section comes after all others.

## Verification

- Task 1 `<automated>`: typecheck clean, all greps pass (`insert({ name, sport })` = 1, `name="sport"` = 1, `{erro}` = 0), build green.
- Task 2 `<automated>`: four `eq('active', true)` filters present, `rpc('is_admin')` = 1, `Abrir painel admin` = 1, copy and `href="/admin"` present, skills read before `const teamAverages` (node order check), `npm test` 71/71 pass, typecheck clean, build green.
- Tracer feedback gate (Task 1): the automated verify was re-run end-to-end and passed. The plan's human checks need the live database, which this executor cannot reach, so they are listed below.

## Human checks pending (live DB)

- `/times`:
  - Shows "Esporte" with "Futsal · 5 titulares" selected and "O esporte não muda depois.".
  - Creating a team opens its page with "Formação 1-2-1".
  - The list shows "Futsal" under each team.
- `/perfil` as the admin account shows "Admin · Abrir painel admin", and the link opens `/admin`. A non-admin account does not see it.
- After 04-05:
  - With a second sport active, choose it and create a team.
  - Deactivate that sport while `/times` is open in another tab, then submit. The page should show "Esse esporte não está mais disponível. Escolha outro.".
  - Deactivate the skill "Passe". It should disappear from autoavaliação, `/avaliar` and the ficha, and "Média por time" should change. After reactivating it, the old ratings should count again.

## Deviations from Plan

None - plan executed exactly as written.

Tooling notes (not committed):
- `node_modules` is a junction to the main checkout.
- For the two build runs only, `turbopack.root` in `next.config.ts` was set to the main checkout, the same workaround 04-02 used. The file was restored with `git checkout -- next.config.ts` each time and never committed.

## Known Stubs

None.

## Threat Flags

None. No new endpoint or trust boundary. The plan's threat mitigations are implemented:
- **T-04-22:** `isSportKey` runs first, then RLS; 42501 maps to fixed copy.
- **T-04-23:** errors come from a Map of fixed codes, and the negative grep for `{erro}` passes.
- **T-04-24:** the Admin section renders only when `is_admin` is true.
- **T-04-25:** the actions parse and clear only active keys.
- **T-04-SC:** no packages were installed.

## Self-Check: PASSED

- FOUND: src/app/times/actions.ts, src/app/times/page.tsx, src/app/avaliar/page.tsx, src/app/avaliar/actions.ts, src/app/perfil/page.tsx, src/app/perfil/actions.ts
- FOUND commits: 4aec865, df2e295 (ancestors of HEAD)
