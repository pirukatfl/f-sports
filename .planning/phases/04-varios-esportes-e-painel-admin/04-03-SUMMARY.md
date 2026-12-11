---
phase: 04-varios-esportes-e-painel-admin
plan: 03
subsystem: admin-panel
status: complete
tags: [admin, esportes, nextjs, server-actions, rls, ESP-01, ESP-02]
requires:
  - "04-01 migration (applied 2026-12-11): is_admin(), sport_team_counts(), teams_by_sport(), admin RLS/grants on sports"
  - "04-02 src/lib/formation.ts: parseFormation, checkFormation, formationIssue, FORMATION_COPY, formationText"
provides:
  - "src/lib/admin.ts: isAdmin(), requireAdmin() (rpc is_admin -> notFound)"
  - "src/lib/sports.ts: pure admin contract (MAX_ACTIVE, sportKey, skillKey, isEntryKey, parseLabel, parsePositionKey, parseShort, parseShape, renumberSuggestions, moveOrder, adminError, adminOk, adminErro, entryMsg, duplicateMsg, limitMsg, lastActiveMsg, movedMsg, formationSavedMsg, shrinkQuestion, activation, sportSummary, plural, teamsLabel)"
  - "/admin: sports list, Times por esporte, Cadastrar esporte card"
  - "/admin/esportes/[key]: header + section 01 Nome e status"
  - "Server Actions createSport, saveSportStatus"
  - "BottomNav current optional; TopBar 'Pelada semanal'"
affects: [04-05]
tech-stack:
  added: []
  patterns:
    - "requireAdmin() first line of every /admin page and every exported admin action; no layout gate, proxy unchanged"
    - "Admin URL feedback through fixed ?ok=/?erro= codes resolved by Maps; formation errors as formacao-{issue} through FORMATION_COPY"
    - "Admin-wide counts via definer RPCs (sport_team_counts, teams_by_sport), never through RLS-filtered selects"
key-files:
  created:
    - src/lib/admin.ts
    - src/lib/sports.ts
    - tests/sports.test.mjs
    - src/app/admin/page.tsx
    - src/app/admin/actions.ts
    - src/app/admin/esportes/[key]/page.tsx
  modified:
    - src/components/BottomNav.tsx
    - src/components/TopBar.tsx
decisions:
  - "moveOrder always returns both swapped rows (even when a tie leaves one with the same sort number) plus any other row whose sort changes, in the new order; this matches the plan's tie example (C 2, B 3)"
  - "renumberSuggestions maps outfield slot i to outfield slot i across the goalkeeper toggle; slot 1 keeps its value only when the goalkeeper stays"
  - "saveSportStatus runs the activation checklist only on an inactive -> active change; ok code is salvo when the status does not change, else ativado/desativado"
  - "createSport computes sort as max(sort)+1 and leaves active to the DB default (false)"
  - "Times por esporte rows are plain .item rows (not links): the admin is not a member of other teams, so /times/{id} would 404 under RLS"
metrics:
  duration: "~15 min"
  completed: 2026-12-11
actuals:
  tokens: 11200
  tasks: 3
  commits: 3
plan_head_before: 32aef033685a94c84a7f1ef96b29b92563ce66de
plan_head_after: 0306e8fe837c04371f4c90683fe1e4fa9bdf92d0
---

# Phase 4 Plan 03: Painel admin (acesso, lista de esportes, criar, nome e status) Summary

The admin now has a working `/admin` panel. `requireAdmin()` returns a 404 for anyone else. The panel lists every sport with its summary, Ativo/Desativado tag and team count, plus a read-only "Times por esporte" section. A card creates a sport, which starts inactive with a `quadra` shape and a slug key. Section 01 of the editor renames a sport, activates it once the checklist passes and deactivates it. All of this sits on a pure, fully tested `src/lib/sports.ts`, which also holds the helpers 04-05 needs.

## Tasks

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Tracer: requireAdmin gate -> /admin list + Times por esporte + create card -> createSport -> editor header | 7d261bd | src/lib/admin.ts, src/lib/sports.ts, src/app/admin/actions.ts, src/app/admin/page.tsx, src/app/admin/esportes/[key]/page.tsx |
| 2 | Full tested admin contract + editor section "01 // Nome e status" | 3fa84d9 | tests/sports.test.mjs, src/lib/sports.ts, src/app/admin/actions.ts, src/app/admin/esportes/[key]/page.tsx |
| 3 | Navigation: BottomNav current optional, TopBar "Pelada semanal", admin pages render both without a current item | 0306e8f | src/components/BottomNav.tsx, src/components/TopBar.tsx, src/app/admin/page.tsx, src/app/admin/esportes/[key]/page.tsx |

## What changed

- **admin.ts:** `isAdmin()` and `requireAdmin()` call `rpc('is_admin')`. Unless the result is exactly `true` with no error, `requireAdmin()` calls `notFound()`. It returns the server client. No service role is used.
- **/admin (`page.tsx`):**
  - `requireAdmin()` is the first statement.
  - Five reads run in parallel: sports ordered by sort then label, active positions, active skills, `rpc('sport_team_counts')` and `rpc('teams_by_sport')`. Any error throws `admin: leitura falhou`.
  - Each sport is a link row. Its accessible name is "{nome}, {ativo|desativado}, {T} titulares, {N} times". The summary reads "{T} titulares · {formação} · {P} posições · {H} habilidades" and the right side has a tag and "{NN} times".
  - Empty state: "Nenhum esporte ainda".
  - "Times por esporte ({NN})" groups teams by sport in list order. Each row shows "{n} jogadores". With no teams it reads "Nenhum time ainda.".
  - The rail card is "Cadastrar esporte". Its error alert comes from `?erro=` through `FORMATION_COPY` (for `formacao-*` codes) or `adminErro`; unknown codes render nothing.
- **createSport:** runs `requireAdmin` first, then validates in this order: the label (2..40), `formationIssue`, then `sportKey`. It inserts `{key, label, formation: lines.join('-'), has_goalkeeper, shape: 'quadra', sort: max+1}`. Errors map to codes: 23505 → repetido, 42501 → permissao, anything else → generico. On success it redirects to `/admin/esportes/{key}?ok=criado`.
- **Editor (`/admin/esportes/[key]`):**
  - `requireAdmin` runs first. The page returns `notFound()` when the key fails `isSportKey` or no row exists.
  - Header: "Voltar aos esportes", "Admin // Esporte", h1, the status tag, "{N} times" and "Chave: {key}", plus the "Esporte criado…" status alert.
  - Section 01:
    - Name input.
    - "Ativo" checkbox. It is disabled when the sport is inactive and not ready, and is linked by `aria-describedby` to the help text, which then adds "Complete a lista para ativar.".
    - OK/Falta checklist.
    - Warning when this is the only active sport.
    - Fixed-code alerts, and a "Salvar nome e status" button.
- **saveSportStatus:**
  - Runs `requireAdmin` and the label check, then reads the current row; if the row is missing it calls `notFound()`.
  - Re-checks the activation rules on the server, using exact head counts of active positions and skills.
  - Updates the row with `.select('key')`. A 42501 error or 0 rows → permissao (Pitfall 8).
  - Calls `revalidatePath('/', 'layout')`, then redirects with `ok=salvo|ativado|desativado`.
- **sports.ts** has no imports, and every lookup on user input goes through a `Map`. **tests/sports.test.mjs** has 17 tests that cover every export, including `'__proto__'` / `'toString'` probes on adminOk, adminErro, adminError and isEntryKey.

## Verification

- `node --test tests/sports.test.mjs`: 17 pass. `npm test`: 88 pass, 0 fail.
- `npm run typecheck`: clean. `npm run build`: green; the build lists `/admin` and `/admin/esportes/[key]`.
- The `<automated>` chains for Tasks 1–3 all pass:
  - the number of `export async function` equals the number of `await requireAdmin()` (2 = 2);
  - there is no `upsert(`, no `service_role` and no `src/app/admin/layout.tsx`;
  - there are no imports in sports.ts.
- RED evidence for Task 2: before the implementation, `tests/sports.test.mjs` failed with `does not provide an export named 'MAX_ACTIVE'`.
- Acceptance:
  - `await requireAdmin()` appears once in page.tsx and twice in actions.ts.
  - `rpc('teams_by_sport')` appears once.
  - "01 // Nome e status" appears once.
  - "Futsal semanal" appears 0 times.
  - `current?: 'campinho'` appears once.

## Deviations from Plan

### Tooling
- **Build inside the worktree:** as in 04-02, `node_modules` is a junction to the main checkout, so `next.config.ts` was temporarily given `turbopack.root` for the build runs only. It was restored with `git checkout -- next.config.ts` and was never committed.

### Process note
- Task 2 ran RED (missing exports) and then GREEN, but the tests and the implementation went into a single task commit, because the orchestrator asked for one atomic commit per task. The plan type is `execute`, so the plan-level TDD gate does not apply.

Otherwise the plan was executed as written.

## Human checks pending (live DB)
- On /admin, as admin:
  - Futsal shows "Ativo" and "5 titulares · goleiro + 1-2-1 · 4 posições · 7 habilidades", and your teams appear under "Times por esporte".
  - Create "Vôlei" with "3-3" and goleiro unchecked: you land on its editor with "Esporte criado…" and "Desativado". Formation "1-0-4" shows "Cada linha vai de 1 a 6 jogadores.".
- On the Vôlei editor: the checklist shows "Falta" and "Ativo" is disabled. Renaming it shows "Nome e status salvos.".
- On Futsal: the only-active warning shows. Deactivating and then reactivating shows the success messages.
- With a non-admin account, /admin and /admin/esportes/futsal return 404.
- At phone width, /admin shows the bottom bar with no highlighted item.

## Known Stubs
None.

## Threat Flags
None beyond the plan's threat model.
- T-04-17 and T-04-18: requireAdmin runs in each page and each action, and there is no layout gate.
- T-04-19: Map lookups, unit-tested with `'__proto__'`.
- T-04-20: allow-list slug plus the DB check.
- T-04-21: accepted. The data is read-only and rendered as text.
- T-04-SC: no packages were installed.

## Self-Check: PASSED
- FOUND: src/lib/admin.ts, src/lib/sports.ts, tests/sports.test.mjs, src/app/admin/page.tsx, src/app/admin/actions.ts, src/app/admin/esportes/[key]/page.tsx
- FOUND commits (ancestors of HEAD): 7d261bd, 3fa84d9, 0306e8f
