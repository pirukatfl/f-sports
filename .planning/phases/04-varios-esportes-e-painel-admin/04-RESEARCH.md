# Phase 4: Vários esportes e painel admin - Research

**Researched:** 2026-12-11
**Domain:** Postgres/Supabase RLS (admin role, sport-driven integrity), Next.js 16 App Router (admin routes, Server Actions), pure TS refactor of hardcoded futsal
**Confidence:** HIGH for the database design. I ran every SQL claim on a throwaway PostgreSQL 16.14 cluster with Supabase-like roles (`anon`, `authenticated`, `auth.uid()` reading `request.jwt.claims`, Supabase default privileges). That cluster applied the repo's four migrations, seeded a futsal team, then applied the draft below and ran 60+ probes. The output is quoted with probe IDs. HIGH for Next 16 APIs, which I read from `node_modules/next/dist/docs`. MEDIUM for hosted-Supabase specifics: the Postgres version (≥15 is required) and the SQL Editor role.

## Summary

The phase turns futsal constants into data. The database side has four parts:

1. **An `admins` table plus a `public.is_admin()` security-definer function.** No policy or grant lets a user write to `admins`, so only the SQL Editor (`postgres`) can mark an admin. A `profiles.is_admin` column is unsafe today: `authenticated` has table-level UPDATE on `profiles`, and probe P1b shows a member flipping such a column on their own row.
2. **New `sports` columns:** `formation` (outfield lines only, per the orchestrator override), `has_goalkeeper`, `shape`, `active`, and a **generated** `starters` column. A mismatch between the formation and the starter count therefore cannot exist.
3. **A `positions` table and a `sport_slots` table** (one row per slot, holding the suggested position). An after-insert/update trigger keeps the slots in step with `starters`.
4. **`team_members` validated by composite foreign keys.** A denormalized `team_members.sport` column, filled by a trigger from `teams.sport` (which never changes), lets plain FKs enforce "position belongs to the team's sport" and "slot exists in the team's sport". `ON DELETE SET NULL (slot)` (PostgreSQL 15+) sends players to the bench automatically when the admin reduces the number of starters.

The app side has five parts:

1. **A pure `src/lib/formation.ts`** (parse, starter count, pitch coordinates, density) with tests.
2. **`lineup.ts`/`Pitch.tsx`/`LineupBoard.tsx`** take the sport's slots and positions as props instead of the `SLOT_POSITION`/`SLOTS`/`POSITIONS` constants.
3. **Every skills query adds `.eq('active', true)`.**
4. **`createTeam`** takes a `sport` field.
5. **A `/admin` route tree** guarded by a `requireAdmin()` helper that calls `rpc('is_admin')` in every page and every Server Action. A non-admin gets `notFound()`. `/admin` needs no proxy change, because it is already private (not in `PUBLIC`).

**Primary recommendation:** Ship one migration, `20261213000000_esportes.sql` (the probed draft in *Code Examples §1*, verbatim). Run a `04-verify.sql` pre-flight before applying it; it checks for Postgres ≥ 15. Then refactor the app around a `SportConfig` object loaded once per team page.

## Orchestrator override (applies to everything below)

> "the formation string lists the OUTFIELD lines only (futsal `1-2-1`, football `4-4-2`), and `sports` gets a boolean `has_goalkeeper` (default true). Starters = sum of lines + (has_goalkeeper ? 1 : 0). Slot 1 is the goalkeeper when there is one, and the outfield slots follow line by line from the back. Futsal is seeded as `1-2-1` + goalkeeper = 5 slots with today's numbering. The UI-SPEC also adds a pitch shape column on `sports` ('quadra' | 'campo')."

This replaces the D-02 sentence "O primeiro número é o goleiro/linha de trás". `04-UI-SPEC.md` already follows it (lines 20-23, 151-171).

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

> D-01 a D-06 foram propostas com recomendação e confirmadas pelo usuário em 2026-12-11 ("vamos pelas recomendações").

#### Admin
- **D-01:** Admin é um usuário marcado no banco. O usuário se marca uma vez com um comando no SQL Editor (o plano entrega o SQL, ex.: `insert into public.admins(user_id) select id from auth.users where email = '...'` ou coluna `profiles.is_admin` que o próprio usuário não consegue alterar). Função `public.is_admin()` (security definer, search_path vazio) usada nas policies. Quem não é admin não vê `/admin` (redireciona ou 404) e o banco rejeita escrita nas tabelas de esportes/posições/habilidades. Nunca service role.

#### Formação
- **D-02:** O admin escreve a formação como linhas separadas por hífen (ex.: `1-2-1` futsal, `1-4-4-2` futebol). O primeiro número é o goleiro/linha de trás. A soma é o número de titulares (validação: soma = titulares, cada linha ≥ 1, total entre 1 e 15 — o planejador ajusta o teto). O campinho calcula as posições (x%, y%) dos slots a partir das linhas, sem coordenadas manuais. `team_members.slot` passa a ir de 1 até o número de titulares do esporte do time (hoje o banco limita 1–5: nova migration troca o check por validação contra o esporte).
  - **Superseded in part by the orchestrator override above:** the formation lists outfield lines only, `has_goalkeeper` adds 1.

#### Posições
- **D-03:** Cada esporte tem sua lista de posições (sigla curta + nome, ordem). Cada vaga (slot) da formação sugere uma posição (equivalente ao `SLOT_POSITION` de hoje), configurável pelo admin. `team_members.position` deixa de ser enum fixo GOL/FIX/ALA/PIV e passa a referenciar a posição do esporte do time (validação no banco). Futsal semeado com GOL/FIX/ALA/PIV e sugestões 1 GOL, 2 FIX, 3 ALA, 4 ALA, 5 PIV.

#### Esporte do time
- **D-04:** O dono escolhe o esporte ao criar o time (lista de esportes ativos; padrão futsal). O esporte **não muda** depois (já garantido: dono só pode atualizar `name` desde a fase 3).

#### Desativar esporte
- **D-05:** Esporte tem flag `active`. Desativado: times existentes continuam funcionando normalmente; ninguém cria time novo com ele (validação no insert de `teams`). Sem exclusão física de esporte com times.

#### Campinho
- **D-06:** Um desenho genérico para todos os esportes, mudando só o formato (proporção/marcações simples: quadra ou campo). Desenho próprio por esporte fica para depois.

#### Herdado das fases anteriores
- `sports`, `skills.sport`, `skills.short`, `teams.sport` já existem (fase 3, migration `20261212000000_habilidades.sql`), com chaves de texto estáveis. Habilidades: admin cria/edita/desativa; habilidade com notas não pode ser apagada fisicamente (FK) — usar desativar/ocultar.
- Média do time só conta habilidades com 2+ votos (`MIN_VOTES`), e sem média vale a autoavaliação com tag "Auto"/"Time" (fase 3, D-10/D-11).
- Embeds `team_members → profiles` nomeiam a FK `profiles!team_members_user_id_fkey`.
- Migrations são aplicadas pelo usuário no SQL Editor; nunca editar migrations aplicadas.

### Claude's Discretion
- Layout do `/admin` (lista de esportes → formulário do esporte com seções Formação, Posições, Habilidades), seguindo `docs/DESIGN.md` e as classes existentes.
- Tabela `admins` vs coluna em `profiles` (o requisito é que o usuário comum não consiga se promover).
- Como renomear chaves: chaves são imutáveis; o admin edita só rótulos.

### Deferred Ideas (OUT OF SCOPE)
- Desenho de campo próprio por esporte.
- Endurecer no banco o mínimo de 2 votos (hoje só na interface).
- SMTP próprio para e-mail de confirmação (fase 5).
- Bloquear link de convite antigo para jogador removido (pergunta aberta da fase 2).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ESP-01 | Admin (usuário marcado no banco) acessa /admin; quem não é admin não acessa e não consegue escrever nas tabelas de esportes | `admins` table + `is_admin()` definer (probes A1-A12). `requireAdmin()` + `notFound()` in every `/admin` page and action (Pattern 4). Admin-only write policies on `sports`, `positions`, `sport_slots`, `skills` (A6-A10). |
| ESP-02 | Admin cria, edita e desativa esportes (nome, número de titulares, formação) | `sports.formation` regex check, `has_goalkeeper`, generated `starters` 1..15 (F1-F7), `shape`, `active` (new rows default `false`, S3). No delete grant (D2). Slot sync trigger (F1, R1-R4). |
| ESP-03 | Admin define as habilidades e as posições de cada esporte | `positions` (sigla = immutable key, label/sort/active editable, F8, F12). `sport_slots.position` suggestion (F8, F9). `skills.active` + `skills_label_len` + column grants (F10-F11, K1-K7). |
| ESP-04 | Dono escolhe o esporte ao criar o time; times existentes são futsal | Insert policy "cria time próprio" requires an active sport (T1, T3, T5, T6). Existing teams are already `futsal` (phase 3 default). `createTeam` sends `sport`. |
| ESP-05 | Campinho, escalação e avaliação usam posições, titulares e habilidades do esporte do time | Composite FKs on `team_members` (T13-T15). `set_lineup_slot` reads `sport_slots` (T9-T12, R5). `formationSpots()` (Code Examples §3). Peer ratings only on active skills (K3-K6). App filters skills by `active`. |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- No new dependencies. No Tailwind, UI kit, ORM or state library.
- Server Components and Server Actions by default; `'use client'` only for browser interaction.
- `@/lib/supabase/server` on the server, `@/lib/supabase/client` in the browser. **Never the service role.**
- Authorization lives in the database (RLS). **Every new table gets RLS and policies in the same migration.**
- Schema changes only through a new migration in `supabase/migrations/`. Never edit an applied one.
- Private routes are protected in `src/lib/supabase/proxy.ts` (`PUBLIC` list).
- Visual: follow `docs/DESIGN.md` and the prototypes; reuse existing classes and variables first. UI text in pt-BR.
- Commands: `npm run dev`, `npm run build`, `npm run typecheck` (plus `npm test`).
- `AGENTS.md`: Next 16 differs from training data. Read `node_modules/next/dist/docs/` before writing Next code.
- After this phase, the **"Domínio (resumo)" block in CLAUDE.md is stale.** It still says "posição GOL/FIX/ALA/PIV" and "`slot` 1–5", and it says "`skills` (lista fixa)". The plan should include a task to update it (sports, positions, sport_slots, admins; slot 1..starters).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Who is admin | Database (`admins`, `is_admin()`) | API (Server Action/page `requireAdmin()`) | Anyone with a JWT can call PostgREST directly; the app check only hides UI and returns 404 |
| Sport/position/skill writes | Database (RLS + column grants) | API (Server Actions parse forms, map SQLSTATE to pt-BR) | Same reason. Column grants make keys immutable |
| Formation validity + starter count | Database (check + generated column) | Browser/API (`formation.ts` for live preview and friendly errors) | One rule, mirrored in both tiers. The DB is authoritative |
| Slot ↔ formation consistency | Database (definer trigger + FK `ON DELETE SET NULL (slot)`) | — | Must hold across every team of the sport, which only the DB can reach (RLS hides other teams from the admin) |
| Position/slot of a player ∈ team's sport | Database (composite FKs) | API (format parse only) | Race-free; no extra query in the action |
| Pitch coordinates | Browser/Server render (pure function) | — | Derived presentation; no stored coordinates (D-02) |
| Admin route gate | Frontend server (page/action `notFound()`) | Proxy (login only) | Next docs: do auth checks close to the data, not in layouts or proxy |
| Team counts per sport (admin list, "Diminuir titulares") | Database (definer functions, admin-only) | — | RLS shows the admin only their own teams |

## Standard Stack

No new packages. Everything uses what `package.json` already has.

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| next | 16.5.1 [VERIFIED: node_modules/next/package.json] | App Router pages, Server Actions, `notFound()` | Project stack |
| @supabase/supabase-js / @supabase/ssr | ^2.120.0 / ^0.12.7 [VERIFIED: package.json] | `.rpc('is_admin')`, `.rpc('set_lineup_slot')`, inserts/updates | Project stack |
| PostgreSQL (Supabase hosted) | must be ≥ 15 [CITED: postgresql.org/docs/15/release-15.html]; probe 16.14 [VERIFIED: probe V1 `160014`] | `ON DELETE SET NULL (col)`, generated columns, RLS | Core features |
| node:test | Node 24.18.1 [VERIFIED: `node --version`] | Pure-module tests with TS type stripping | Existing `npm test` (57 passing) |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `admins` table | `profiles.is_admin` column | **Rejected.** `authenticated` has table-level UPDATE on `profiles` [VERIFIED: probe grants dump]. Probe P1b: a member ran `update profiles set is_admin_demo=true` on their own row → `UPDATE 1`. Making it safe needs a revoke plus a column grant on `profiles`, which touches the phase-1 name/avatar flows. |
| Composite FKs via `team_members.sport` | A BEFORE INSERT/UPDATE validation trigger on `team_members`, plus definer triggers to bench and clear players on formation/position changes | More plpgsql, and it can race with a concurrent admin change. FKs are declarative, lock the referenced row, and the `SET NULL (slot)` action does the benching for free. |
| Generated `starters` | A plain `starters` column + check `starters = sum(formation)+gk` | Adds an error state ("soma ≠ titulares") that the UI-SPEC explicitly removes |
| `notFound()` | `forbidden()` | `forbidden()` is **experimental** and needs `experimental.authInterrupts` [CITED: node_modules/next/dist/docs/app/api-reference/functions/forbidden.md]. The UI-SPEC picks 404 anyway. |

**Installation:** none.

## Package Legitimacy Audit

No external packages are installed in this phase. The audit does not apply.

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
Admin browser ──/admin/*──► proxy.ts (login only; /admin is not PUBLIC)
                              │
                              ▼
                 Server Component page ──requireAdmin(): rpc('is_admin')──► false → notFound() (404)
                              │ true
                              ▼
        reads: sports, positions, sport_slots, skills (select = all authenticated)
               rpc sport_team_counts() (definer, admin-only)
                              │
 form submit ──► Server Action ──requireAdmin()──► parse (formation.ts / sports.ts)
                              │                     invalid → fixed pt-BR error
                              ▼
               PostgREST insert/update ──► RLS: is_admin() + column grants
                              │                ├─ sports.formation/has_goalkeeper change
                              │                │    → generated starters → trigger sync_sport_slots (definer)
                              │                │         → delete slots > starters
                              │                │              → FK team_members_slot_fkey ON DELETE SET NULL (slot)
                              │                │                   (players in removed slots go to the bench, every team)
                              │                └─ checks → 23514 / 23503 / 23505 / 42501
                              ▼
                       revalidatePath('/admin…') + affected team pages

Owner browser ──/times──► createTeam(sport) ──► RLS "cria time próprio": sport active?
                                                 └─ handle_new_team → team_members insert
                                                        → trigger team_member_sport copies teams.sport
Owner LineupBoard ──moveToSlot──► rpc set_lineup_slot ──► slot ∈ sport_slots? (22023)
                                                          suggestion = active position of sport_slots
                 ──setPosition──► update team_members.position ──► FK (sport, position) → positions (23503)
Team page (server) ──► SportConfig {formation, has_goalkeeper, shape, starters, positions, slots}
                        └─► Pitch(formationSpots(lines, gk)) · LineupBoard · skills.eq(active)
```

### Recommended Project Structure
```
src/
├── lib/
│   ├── formation.ts      # NEW, pure: parseFormation, startersOf, checkFormation, formationSpots, isDense
│   ├── sports.ts         # NEW, pure: slug keys, parsePositionKey, parseShort, adminError map, SportConfig type
│   ├── admin.ts          # NEW, server-only: isAdmin(), requireAdmin()
│   ├── lineup.ts         # CHANGED: no SLOT_POSITION/SLOTS/POSITIONS; functions take a suggestion map
│   └── types.ts          # CHANGED: Position = string; SportConfig
├── components/Pitch.tsx  # CHANGED: props lines, goalkeeper, shape, suggest
└── app/
    ├── admin/
    │   ├── page.tsx                    # list + "Cadastrar esporte" form
    │   ├── actions.ts                  # every action starts with requireAdmin()
    │   └── esportes/[key]/page.tsx     # editor (sections 01-04) + client islands (FormationEditor, entry lists)
    ├── times/actions.ts                # createTeam reads `sport`
    ├── times/page.tsx                  # sport <select> (active sports)
    └── times/[id]/…                    # load SportConfig, pass to Pitch/LineupBoard
tests/formation.test.mjs, tests/sports.test.mjs (new), tests/lineup.test.mjs (rewritten fixtures)
```
The admin route path `admin/esportes/[key]` follows `04-UI-SPEC.md` line 202.

### Pattern 1: Admin marker, unforgeable from the API
**What:** The `admins(user_id)` table has RLS. Its only policy lets a user select their own row. The migration revokes all privileges from `anon`/`authenticated` and grants back only select. `is_admin()` is `security definer`, `search_path = ''` and executable by `authenticated` only.
**Evidence:** A1 `member false / admin true`. A3 member insert into admins → `42501 permission denied for table admins`. A4 anon → `42501 permission denied for function is_admin`. A5 member `count(*)` → 0.
**Mark the admin (deliver this SQL to the user; it runs in the SQL Editor as `postgres`):**
```sql
insert into public.admins (user_id)
select id from auth.users where email = 'SEU_EMAIL_AQUI'
on conflict do nothing;
```
Probe A0 → `INSERT 1`. The email belongs to the user and should be a placeholder in the plan, not committed.

### Pattern 2: Sport-driven validation through composite FKs
**What:**
- `teams` gets `unique (id, sport)`.
- `team_members` gets `sport text not null`, filled by a BEFORE INSERT trigger from `teams` (the client value is ignored).
- `team_members` gets three FKs:
  - `(team_id, sport) → teams(id, sport) on delete cascade`
  - `(sport, position) → positions(sport, key)`
  - `(sport, slot) → sport_slots(sport, slot) on delete set null (slot)`
- The old `team_members_position_check` (GOL/FIX/ALA/PIV) and `team_members_slot_check` (1..5) are dropped. Their names are verified from `pg_constraint` in the probe, quoted verbatim: `"team_members_position_check","def":"CHECK ((\"position\" = ANY (ARRAY['GOL'::text, 'FIX'::text, 'ALA'::text, 'PIV'::text])))"` and `"team_members_slot_check","def":"CHECK (((slot >= 1) AND (slot <= 5)))"`.

**Why it works with existing grants:** UPDATE on `team_members` is column-limited to `(position, number, slot)` [VERIFIED: supabase/migrations/20261211000000_escalacao.sql:38-39 `revoke update on public.team_members from anon, authenticated; grant update (position, number, slot) on public.team_members to authenticated;`]. Nobody can rewrite `sport` (T16 → `42501 permission denied for table team_members`). `teams.sport` is also frozen (T17 → `42501`, phase-3 grant `update (name)` only).
**Evidence:**
- T13: slot 9 in a futsal team → `23503 … team_members_slot_fkey`.
- T14: position `ZAG` (a futebol position) in a futsal team → `23503 … team_members_position_fkey`.
- T15: `FIX` → ok.
- T2: the owner row of a new futebol team got `sport = futebol` from the trigger.
- T7: `accept_invite` still works unchanged (the trigger fills `sport`).
- D1: deleting a team cascades over both FKs.
- RI actions bypass RLS. In R1/R2 the admin (not a team member) shrank futsal from 5 to 3 starters and the player in slot 5 went to the bench.

### Pattern 3: Slots follow the formation (definer trigger)
**What:** `sync_sport_slots()` is `security definer` and fires `after insert or update of formation, has_goalkeeper on sports`. It deletes `sport_slots` rows with `slot > new.starters`, which cascades `slot = null` to players in those slots in every team. It then inserts the missing slots 1..starters with no suggestion. The admin has **no** insert/delete grant on `sport_slots`, only `update (position)`, so the slots can never drift from `starters`.
**Evidence:**
- F1: new futebol `4-4-2` → `starters 11`, 11 slots.
- R1: futsal `1-1` → `starters 3`, slots 1-3 remain, and the player in slot 5 is benched.
- R3: back to `1-2-1` → slots 4 and 5 are recreated with `position: null`.
- R4: `has_goalkeeper=false` → `starters 4`, 4 slots.
- G-probes (earlier run): admin direct insert/delete on `sport_slots` → `42501 permission denied`; `authenticated` calling `sync_sport_slots()` directly → `42501`.

### Pattern 4: Admin gate in Next 16 (page + action), not layout or proxy
**What:** `src/lib/admin.ts` exports `isAdmin()` (`supabase.rpc('is_admin')`, `data === true` and no error) and `requireAdmin()` (calls `notFound()` when not admin).
- Call `requireAdmin()` at the top of `/admin/page.tsx`, `/admin/esportes/[key]/page.tsx`, and **every** exported action in `/admin/actions.ts`. Server Actions are public POST endpoints.
- Do not rely on a `layout.tsx` check alone.
- Leave `proxy.ts` unchanged: `/admin` is not in `PUBLIC`, so logged-out users are already sent to `/login?next=/admin`.

[CITED: node_modules/next/dist/docs/app/guides/authentication.md "Layouts and auth checks": "Due to Partial Rendering, be cautious when doing checks in Layouts as these don't re-render on navigation… A layout also does not control whether the rest of the route renders… do the checks close to your data source"]. [CITED: node_modules/next/dist/docs/app/api-reference/functions/not-found.md: "`notFound()` can be invoked in Server Components, Server Functions, and Route Handlers"]. The proxy uses `getClaims()` and must not gain a DB call per request.

### Pattern 5: `SportConfig` loaded once per team page
Use three queries in parallel with the existing ones, plus the active-skill filter:
```ts
supabase.from('sports').select('key, label, formation, has_goalkeeper, shape, starters').eq('key', team.sport).single()
supabase.from('positions').select('key, label, sort, active').eq('sport', team.sport).order('sort')
supabase.from('sport_slots').select('slot, position').eq('sport', team.sport).order('slot')
supabase.from('skills').select('key, label, short, sort').eq('sport', team.sport).eq('active', true).order('sort')
```
- Build the `suggest: Record<number, string | null>` map from `sport_slots`, ignoring suggestions that point at an inactive position. This mirrors `set_lineup_slot` (R5).
- Pass plain serializable data to client islands (phase-3 Pitfall 8).

### Anti-Patterns to Avoid
- **Hardcoding futsal anywhere:** `"Formação 1-2-1"`, `"5v5"`, `SLOTS = [1..5]`, `repeat(4,1fr)` assumptions, `parseSlot` 1..5.
- **Checking `slot <= starters` in the action with an extra query:** let the DB answer `22023` (function) or `23503` (FK) and map it.
- **An admin delete of sports, positions or skills:** there are no delete grants (D2, F12, K2 → `42501`). Deactivate instead (D-05, UI-SPEC line 24-26).
- **A PostgREST `upsert` on admin tables:** column-level UPDATE grants break upsert (phase-3 probe G1). Use explicit insert and update.
- **Embedding `teams(...)` from `team_members`:** there are now two FKs (`team_members_team_id_fkey` and `team_members_team_sport_fkey`), so an unnamed embed is ambiguous (PGRST201). Name the FK if ever needed. No current code does this [VERIFIED: grep of `.select('` in src].

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Bench players when starters shrink | App loop over teams (impossible: RLS hides other teams) | FK `ON DELETE SET NULL (slot)` + slot sync trigger | Runs for all teams atomically, inside the admin's UPDATE |
| Starter count | A stored number the admin types | Generated column `starters` | No mismatch state (F6: writing it → `428C9`) |
| Position ∈ sport | `parsePosition` against a TS list | FK `(sport, position) → positions` | Direct PostgREST calls bypass the app |
| Admin gate | Cookie flag, env list of emails, `user_metadata.role` | `admins` table + `is_admin()` | `user_metadata` is user-writable in Supabase Auth [ASSUMED]; an env list can't drive RLS |
| Team counts for admin | `select count(*) from teams` (returns only the admin's teams) | `sport_team_counts()` / `sport_teams_over()` definer functions | C1 shows real counts; A11 shows a member gets `[]`/`0` |

**Key insight:** All the integrity this phase needs is cross-team: a formation change affects every team of the sport. Only the database can see all of those teams, so the rules must live there.

## Runtime State Inventory

This is a refactor/migration of the futsal constants.

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | `team_members.position` values GOL/FIX/ALA/PIV and `slot` 1..5 (guaranteed by the current checks). `teams.sport` = `futsal` for all rows. `skills` 7 rows, sport futsal. | **Data migration inside the migration:** backfill `team_members.sport` from `teams`. Seed `positions` (GOL/FIX/ALA/PIV) and `sport_slots` (1 GOL, 2 FIX, 3 ALA, 4 ALA, 5 PIV) **before** adding the FKs. Probe S0-S2 shows existing rows intact. |
| Live service config | Supabase hosted project. PostgREST schema cache. | `notify pgrst, 'reload schema';` after commit (phase-2/3 pattern) |
| OS-registered state | None. Verified: no cron or scheduled jobs in the repo; Vercel deploy is phase 5. | none |
| Secrets/env vars | None renamed. The app keeps using the anon key; no service role. | none |
| Build artifacts | `.next/`, `tsconfig.tsbuildinfo` | The normal rebuild. Types change (`Position` becomes `string`), so run `npm run typecheck`. |

## Common Pitfalls

### Pitfall 1: Postgres < 15 rejects `ON DELETE SET NULL (slot)`
**What goes wrong:** The whole migration fails with a syntax error on older servers.
**Why:** Column lists on `SET NULL` arrived in 15 [CITED: postgresql.org/docs/15/release-15.html: "Allow foreign key ON DELETE SET actions to affect only specified columns"].
**How to avoid:** Pre-flight block in `04-verify.sql`: `select current_setting('server_version_num')::int >= 150000;` must be `true`. Hosted Supabase projects run 15 or 17 [ASSUMED].
**Warning signs:** `syntax error at or near "("` near `set null (slot)`.

### Pitfall 2: A generated column is computed before check constraints
**What goes wrong:** A naive `formation_sum` that casts `'1--4'` to int raises `22P02 invalid input syntax for type integer` instead of a clean `23514`. Seen in the first probe run.
**How to avoid:** `formation_sum()` returns `null` unless the text matches `^[0-9]{1,2}(-[0-9]{1,2})*$`. The regex check on `formation` then rejects it with `23514` (F5).

### Pitfall 3: Skill keys are globally unique
**What goes wrong:** `skills.key` is the sole primary key [VERIFIED: supabase/migrations/20261209000000_init.sql:100-104 `create table public.skills ( key text primary key, label text not null, sort smallint not null );`]. Creating a futebol skill "Passe" with key `passe` collides with futsal (F10b → `23505 … skills_pkey`).
**How to avoid:** Generate the key as `${sport}_${slug(label)}` (e.g. `futebol_passe`), limited to 40 characters. Map `23505` to "Já existe uma habilidade com esse nome neste esporte." The existing futsal keys stay unprefixed (immutable).

### Pitfall 4: The admin can't count teams through RLS
**What goes wrong:** `from('teams').select('sport')` returns only teams the admin belongs to, so "{N} times" and the "Diminuir titulares" text come out wrong.
**How to avoid:** Use `rpc('sport_team_counts')` and `rpc('sport_teams_over', { p_sport, p_starters })` (C1: `futebol 1, futsal 1`, `over3 = 1`).

### Pitfall 5: Shrinking the formation is destructive and silent in the DB
**What goes wrong:** Players in removed slots go to the bench in every team. That is intended (UI-SPEC line 230), but it has no undo.
**How to avoid:** The save action compares the new starter count with the current one. If it is lower and `sport_teams_over(sport, newStarters) > 0`, the action requires the confirmation flag from `ConfirmInline` before it runs the update. The DB does the benching; the app only asks first.

### Pitfall 6: Inactive position still suggested
**What goes wrong:** `sport_slots.position` can still point at a position that was later deactivated.
**How to avoid:** `set_lineup_slot` joins `positions … and p.active` (R5: slot 2's suggestion was `FIX`, now inactive, so the player stayed `position: null`). The app's `suggest` map and admin selects must filter by active too. When the admin saves the formation form, any suggestion not in the active list is sent as `null`.

### Pitfall 7: Owner can still set an inactive position through the API
**What goes wrong:** The FK accepts any position of the sport, active or not.
**Impact:** Low. It is the owner's own team, and the UI shows only active positions (UI-SPEC line 267).
**Option:** Accept this. A trigger to forbid it adds code for no user-visible gain. Flag it in the threat model as accepted.

### Pitfall 8: `0 rows` is not success
RLS turns non-admin updates into `UPDATE 0`, not an error (A7, A10). Admin update actions must use `.select('key')` and treat an empty result as `42501`. This is the existing `setPosition` pattern [VERIFIED: src/app/times/[id]/actions.ts:44-51].

### Pitfall 9: UI-SPEC pitch y-formula typo
**What goes wrong:** `04-UI-SPEC.md` line 158 says `y = 50 + (j − (n − 1)/2) × min(28, 78/(n − 1))` but states that futsal gives y = 22/78 for the two alas. Running the formula gives **36/64** [VERIFIED: scratch run of `formationSpots([1,2,1], true)` → `[[8,50],[28.7,50],[49.3,36],[49.3,64],[70,50]]`].
**How to avoid:** Use `min(56, 78/(n − 1))`. It reproduces the stated points (`[[8,50],[28.7,50],[49.3,22],[49.3,78],[70,50]]`) and today's `SPOTS` within 1.3 points [VERIFIED: src/components/Pitch.tsx:6-8 `1: [8, 50], 2: [28, 50], 3: [48, 22], 4: [48, 78], 5: [70, 50]`]. Ask the UI-SPEC owner to fix line 158.

### Pitfall 10: New sport defaults
The `active` column is added with default `true`, so futsal stays active, and the default is then switched to `false` (S3 `column_default: false`; F1 `active: false`). An admin-created sport is inactive until the server-side checklist passes (formation valid, at least 1 active position, at least 1 active skill), as UI-SPEC line 198/217 requires. The DB does not enforce the checklist; it is an admin-only workflow rule.

## Code Examples

### §1. The migration (probed draft, apply as `supabase/migrations/20261213000000_esportes.sql`)
```sql
-- F-sports: vários esportes e painel admin.
-- Aplicar colando no SQL Editor do Supabase. Antes, rode o pré-voo de 04-verify.sql (Postgres >= 15).
begin;

-- ───────── 1. Admin ─────────
-- Só o SQL Editor (postgres) insere aqui: não há policy nem grant de escrita para usuários.
create table public.admins (
  user_id     uuid primary key references public.profiles on delete cascade,
  created_at  timestamptz not null default now()
);
alter table public.admins enable row level security;
create policy "admin vê o próprio registro" on public.admins for select to authenticated using (user_id = auth.uid());
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ───────── 2. Esporte: formação (só linhas de linha), goleiro, titulares, desenho, ativo ─────────
-- Soma das linhas; null se o texto não for "n-n-n" (aí o check de formation recusa com 23514).
create function public.formation_sum(f text) returns int
language sql immutable set search_path = '' as $$
  select case when f ~ '^[0-9]{1,2}(-[0-9]{1,2})*$'
              then (select sum(x::int)::int from unnest(string_to_array(f, '-')) as x) end;
$$;

alter table public.sports
  add column active          boolean not null default true,
  add column formation       text not null default '1-2-1' check (formation ~ '^[1-6](-[1-6]){0,4}$'),
  add column has_goalkeeper  boolean not null default true,
  add column shape           text not null default 'quadra' check (shape in ('quadra', 'campo')),
  add column starters        int generated always as
    (public.formation_sum(formation) + case when has_goalkeeper then 1 else 0 end) stored
    check (starters between 1 and 15);
-- Futsal (já existente) ficou ativo, 1-2-1 + goleiro = 5. Esporte novo nasce desativado (UI-SPEC).
alter table public.sports alter column active set default false;
alter table public.sports alter column formation drop default;

-- ───────── 3. Posições e vagas ─────────
-- key = sigla (imutável); o admin edita nome, ordem e ativo. Sem delete: desativar.
create table public.positions (
  sport   text not null references public.sports,
  key     text not null check (key ~ '^[A-Z]{2,4}$'),
  label   text not null check (char_length(label) between 2 and 30),
  sort    smallint not null default 0,
  active  boolean not null default true,
  primary key (sport, key)
);
insert into public.positions (sport, key, label, sort) values
  ('futsal', 'GOL', 'Goleiro', 1), ('futsal', 'FIX', 'Fixo', 2),
  ('futsal', 'ALA', 'Ala', 3), ('futsal', 'PIV', 'Pivô', 4);

-- Uma linha por vaga (1..starters) com a posição sugerida (D-03).
create table public.sport_slots (
  sport     text not null references public.sports,
  slot      smallint not null check (slot between 1 and 15),
  position  text,
  primary key (sport, slot),
  foreign key (sport, position) references public.positions (sport, key)
);
insert into public.sport_slots (sport, slot, position) values
  ('futsal', 1, 'GOL'), ('futsal', 2, 'FIX'), ('futsal', 3, 'ALA'), ('futsal', 4, 'ALA'), ('futsal', 5, 'PIV');

-- As vagas acompanham os titulares: some a vaga além do total (quem estava nela vai para o banco
-- pela FK de team_members), nasce a que falta (sem sugestão). Definer: o admin não tem insert/delete
-- em sport_slots; só este gatilho cria e apaga vagas.
create function public.sync_sport_slots() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.sport_slots where sport = new.key and slot > new.starters;
  insert into public.sport_slots (sport, slot)
    select new.key, g from generate_series(1, new.starters) as g
  on conflict do nothing;
  return null;
end $$;
revoke execute on function public.sync_sport_slots() from public, anon, authenticated;
create trigger on_sport_lineup after insert or update of formation, has_goalkeeper on public.sports
  for each row execute function public.sync_sport_slots();

-- ───────── 4. Habilidade: ativa e nome com tamanho ─────────
alter table public.skills add column active boolean not null default true;
alter table public.skills add constraint skills_label_len check (char_length(label) between 2 and 30);

-- ───────── 5. Jogador: posição e vaga do esporte do time ─────────
-- team_members.sport copia teams.sport (que nunca muda) para as FKs compostas.
alter table public.teams add constraint teams_id_sport_key unique (id, sport);
alter table public.team_members add column sport text;
update public.team_members m set sport = t.sport from public.teams t where t.id = m.team_id;
alter table public.team_members alter column sport set not null;

create function public.team_member_sport() returns trigger
language plpgsql set search_path = '' as $$
begin
  select sport into new.sport from public.teams where id = new.team_id;
  return new;
end $$;
create trigger set_member_sport before insert on public.team_members
  for each row execute function public.team_member_sport();

alter table public.team_members
  drop constraint team_members_position_check,
  drop constraint team_members_slot_check,
  add constraint team_members_team_sport_fkey
    foreign key (team_id, sport) references public.teams (id, sport) on delete cascade,
  add constraint team_members_position_fkey
    foreign key (sport, position) references public.positions (sport, key),
  add constraint team_members_slot_fkey
    foreign key (sport, slot) references public.sport_slots (sport, slot) on delete set null (slot);

-- ───────── 6. Escrita só de admin ─────────
create policy "admin cria esporte" on public.sports for insert to authenticated with check (public.is_admin());
create policy "admin edita esporte" on public.sports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.sports from anon, authenticated;
grant select, insert on public.sports to authenticated;
grant update (label, sort, active, formation, has_goalkeeper, shape) on public.sports to authenticated;

alter table public.positions enable row level security;
create policy "posições públicas" on public.positions for select to authenticated using (true);
create policy "admin cria posição" on public.positions for insert to authenticated with check (public.is_admin());
create policy "admin edita posição" on public.positions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.positions from anon, authenticated;
grant select, insert on public.positions to authenticated;
grant update (label, sort, active) on public.positions to authenticated;

alter table public.sport_slots enable row level security;
create policy "vagas públicas" on public.sport_slots for select to authenticated using (true);
create policy "admin sugere posição da vaga" on public.sport_slots for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.sport_slots from anon, authenticated;
grant select on public.sport_slots to authenticated;
grant update (position) on public.sport_slots to authenticated;

create policy "admin cria habilidade" on public.skills for insert to authenticated with check (public.is_admin());
create policy "admin edita habilidade" on public.skills for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.skills from anon, authenticated;
grant select, insert on public.skills to authenticated;
grant update (label, short, sort, active) on public.skills to authenticated;

-- Contagens para o painel: a RLS de teams só mostra ao admin os times dele.
create function public.sport_team_counts()
returns table (sport text, teams int)
language sql stable security definer set search_path = '' as $$
  select t.sport, count(*)::int from public.teams t where public.is_admin() group by t.sport;
$$;
create function public.sport_teams_over(p_sport text, p_starters int) returns int
language sql stable security definer set search_path = '' as $$
  select count(distinct m.team_id)::int from public.team_members m
   where public.is_admin() and m.sport = p_sport and m.slot > p_starters;
$$;
revoke execute on function public.sport_team_counts() from public, anon;
revoke execute on function public.sport_teams_over(text, int) from public, anon;
grant execute on function public.sport_team_counts() to authenticated;
grant execute on function public.sport_teams_over(text, int) to authenticated;

-- ───────── 7. Time novo só com esporte ativo (D-05) ─────────
drop policy "cria time próprio" on public.teams;
create policy "cria time próprio" on public.teams for insert to authenticated
  with check (owner_id = auth.uid()
              and exists (select 1 from public.sports s where s.key = teams.sport and s.active));

-- ───────── 8. Notas só em habilidade ativa ─────────
drop policy "avalia colega do time" on public.peer_ratings;
create policy "avalia colega do time" on public.peer_ratings for insert to authenticated
  with check (
    rater_id = auth.uid()
    and public.is_team_member(peer_ratings.team_id)
    and exists (select 1 from public.team_members m
                 where m.team_id = peer_ratings.team_id and m.user_id = peer_ratings.rated_id)
    and exists (select 1 from public.teams t join public.skills k on k.sport = t.sport
                 where t.id = peer_ratings.team_id and k.key = peer_ratings.skill and k.active)
  );
drop policy "edita a própria nota" on public.peer_ratings;
create policy "edita a própria nota" on public.peer_ratings for update to authenticated
  using (rater_id = auth.uid())
  with check (
    rater_id = auth.uid()
    and public.is_team_member(peer_ratings.team_id)
    and exists (select 1 from public.team_members m
                 where m.team_id = peer_ratings.team_id and m.user_id = peer_ratings.rated_id)
    and exists (select 1 from public.teams t join public.skills k on k.sport = t.sport
                 where t.id = peer_ratings.team_id and k.key = peer_ratings.skill and k.active)
  );

-- ───────── 9. Troca de slot lê as vagas do esporte ─────────
-- Mesma assinatura (create or replace mantém os grants). Sugestão só de posição ativa.
create or replace function public.set_lineup_slot(p_team uuid, p_user uuid, p_slot int) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_sport text;
  old_slot smallint;
  other uuid;
begin
  if not public.is_team_owner(p_team) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select sport into v_sport from public.teams where id = p_team;
  if p_slot is not null and not exists (
       select 1 from public.sport_slots where sport = v_sport and slot = p_slot) then
    raise exception 'invalid_slot' using errcode = '22023';
  end if;

  select slot into old_slot from public.team_members
   where team_id = p_team and user_id = p_user for update;
  if not found then
    raise exception 'not_member' using errcode = 'P0002';
  end if;
  if old_slot is not distinct from p_slot then return; end if;

  if p_slot is not null then
    select user_id into other from public.team_members
     where team_id = p_team and slot = p_slot for update;
  end if;

  -- Estaciona o selecionado no banco (null não colide no unique), depois troca.
  update public.team_members set slot = null where team_id = p_team and user_id = p_user;
  if other is not null then
    update public.team_members m
       set slot = old_slot,
           position = case when old_slot is null then m.position
                           else coalesce(m.position, (select s.position from public.sport_slots s
                                                        join public.positions p on p.sport = s.sport and p.key = s.position
                                                       where s.sport = v_sport and s.slot = old_slot and p.active)) end
     where m.team_id = p_team and m.user_id = other;
  end if;
  if p_slot is not null then
    update public.team_members m
       set slot = p_slot,
           position = coalesce(m.position, (select s.position from public.sport_slots s
                                              join public.positions p on p.sport = s.sport and p.key = s.position
                                             where s.sport = v_sport and s.slot = p_slot and p.active))
     where m.team_id = p_team and m.user_id = p_user;
  end if;
end $$;

commit;

-- Fora da transação: faz o PostgREST enxergar tabelas, colunas e funções novas na hora.
notify pgrst, 'reload schema';
```
These discrete values come from the probe run or from repo files read this session: constraint names `team_members_position_check`/`team_members_slot_check`, policy names `"cria time próprio"`, `"avalia colega do time"`, `"edita a própria nota"` (pg_policies dump), and the phase-3 policy bodies [VERIFIED: supabase/migrations/20261212000000_habilidades.sql:65-86]. The `set_lineup_slot` signature `(p_team uuid, p_user uuid, p_slot int)` and error codes `42501`/`22023`/`P0002` are [VERIFIED: supabase/migrations/20261211000000_escalacao.sql:51-68].

### §2. Probe results (abridged; full run on the draft above)
```
S1 futsal row -> [{"key":"futsal","active":true,"formation":"1-2-1","has_goalkeeper":true,"shape":"quadra","starters":5}]
S2 futsal slots -> 1 GOL, 2 FIX, 3 ALA, 4 ALA, 5 PIV
A1 is_admin member/admin -> [{"member":false}] | [{"admin":true}]
A3 member inserts into admins -> ERROR 42501 permission denied for table admins
A6 member inserts sport -> ERROR 42501 new row violates row-level security policy for table "sports"
A7 member updates futsal -> UPDATE 0
A11 member counts via definer -> [] | [{"over":0}]
F1 admin creates futebol 4-4-2 (+goleiro), campo -> [{"active":false,"has_goalkeeper":true,"starters":11}] | 11 slots
F1b volei 3-3 sem goleiro -> starters 6
F3 6-6-6 + goleiro -> ERROR 23514 … "sports_starters_check"      F3b 5-5-4 + goleiro -> starters 15
F4 1-0-4 / F5 1--4 / F5b 6 linhas / F5c 7 -> ERROR 23514 … "sports_formation_check"
F6 update starters -> ERROR 428C9      F7 rename key -> ERROR 42501 permission denied for table sports
F9 suggestion with another sport's position -> ERROR 23503 … "sport_slots_sport_position_fkey"
F10b skill key 'passe' in futebol -> ERROR 23505 … "skills_pkey"
F12 delete position -> ERROR 42501      K2 delete skill -> ERROR 42501      D2 delete sport -> ERROR 42501
T3 unknown sport / T5 inactive sport -> ERROR 42501 new row violates row-level security policy for table "teams"
T6 no sport -> futsal      T7 accept_invite into inactive-sport team -> ok
T9 futebol slot 11 -> position ATA (suggestion)      T10 slot 12 / T11 futsal slot 6 -> ERROR 22023 invalid_slot
T13 direct slot 9 -> ERROR 23503 … "team_members_slot_fkey"
T14 direct position ZAG in futsal -> ERROR 23503 … "team_members_position_fkey"
C1 admin counts -> [{"sport":"futebol","teams":1},{"sport":"futsal","teams":1}] | [{"over3":1}]
R1/R2 futsal 1-1 (+gk = 3) -> slots 1..3; player in slot 5 -> slot null (benched)
R3 back to 1-2-1 -> slots 4,5 recreated with position null
R5 suggestion FIX deactivated -> set_lineup_slot leaves position null
K3 peer rating on inactive skill -> ERROR 42501      K5 aggregates still return inactive-skill rows (app filters)
K7 skill label 'X' -> ERROR 23514 … "skills_label_len"
P1b DEMO profiles column -> member UPDATE 1 (self-promotion possible) -> reason for the admins table
```

### §3. `src/lib/formation.ts` (pure, run in a scratch copy on Node 24)
```ts
// Regras puras da formação (fase 4). Sem imports: carregado direto pelo Node nos testes.
export const MAX_STARTERS = 15;
const FORMATION = /^[1-6](-[1-6]){0,4}$/; // mesma regra de sports_formation_check

/** Linhas de linha (sem o goleiro) ou null. */
export function parseFormation(v: unknown): number[] | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return FORMATION.test(t) ? t.split('-').map(Number) : null;
}

/** Titulares = soma das linhas + 1 com goleiro (mesma conta da coluna gerada sports.starters). */
export function startersOf(lines: readonly number[], goalkeeper: boolean): number {
  return lines.reduce((a, b) => a + b, 0) + (goalkeeper ? 1 : 0);
}

export function checkFormation(v: unknown, goalkeeper: boolean): { lines: number[]; starters: number } | null {
  const lines = parseFormation(v);
  if (!lines) return null;
  const starters = startersOf(lines, goalkeeper);
  return starters >= 1 && starters <= MAX_STARTERS ? { lines, starters } : null;
}

/** Colunas do campinho: o goleiro é uma coluna de 1 à esquerda. */
export function columnsOf(lines: readonly number[], goalkeeper: boolean): number[] {
  return goalkeeper ? [1, ...lines] : [...lines];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** (x%, y%) de cada vaga; índice 0 = vaga 1. Coluna a coluna da esquerda para a direita, de cima para baixo. */
export function formationSpots(lines: readonly number[], goalkeeper: boolean): [number, number][] {
  const cols = columnsOf(lines, goalkeeper);
  const k = cols.length;
  const out: [number, number][] = [];
  cols.forEach((n, i) => {
    const x = k === 1 ? 39 : 8 + (i * 62) / (k - 1);
    const step = n === 1 ? 0 : Math.min(56, 78 / (n - 1)); // 56, não 28: ver Pitfall 9
    for (let j = 0; j < n; j++) out.push([r1(x), r1(n === 1 ? 50 : 50 + (j - (n - 1) / 2) * step)]);
  });
  return out;
}

/** Campinho denso (UI-SPEC): 5+ colunas ou alguma coluna com 4+. */
export function isDense(lines: readonly number[], goalkeeper: boolean): boolean {
  const cols = columnsOf(lines, goalkeeper);
  return cols.length >= 5 || cols.some((n) => n >= 4);
}
```
Scratch output on Node 24.18.1:
```
futsal  [[8,50],[28.7,50],[49.3,22],[49.3,78],[70,50]] dense=false
futebol [[8,50],[28.7,11],[28.7,37],[28.7,63],[28.7,89],[49.3,11],[49.3,37],[49.3,63],[49.3,89],[70,22],[70,78]] dense=true
volei (3-3, sem goleiro) [[8,11],[8,50],[8,89],[70,11],[70,50],[70,89]]
checkFormation: "1-2-1"→5 · " 4-4-2 "→11 · "5-5-4"→15 · "1--4"/"1-0-4"/"7"/"1-1-1-1-1-1"/"6-6-6"/""/null → null
```
**Send the trimmed string to the DB.** The TS parser trims, but the DB regex does not; `"1-2-1\n"` passes TS and would fail the check.

### §4. Admin helper and an action skeleton
```ts
// src/lib/admin.ts (server only)
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function isAdmin(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('is_admin');
  return !error && data === true;
}

/** 404 para quem não é admin (UI-SPEC). Chamar no topo de toda página e toda Server Action de /admin. */
export async function requireAdmin() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('is_admin');
  if (error || data !== true) notFound();
  return supabase;
}
```
```ts
// src/app/admin/actions.ts (pattern)
'use server';
export async function saveFormation(sport: string, _prev: AdminState, form: FormData): Promise<AdminState> {
  const supabase = await requireAdmin();
  if (!isSportKey(sport)) return fail(undefined);
  const goalkeeper = form.get('goalkeeper') === 'on';
  const f = checkFormation(form.get('formation'), goalkeeper);
  if (!f) return fail('23514');
  // Diminuir titulares (Pitfall 5): confirma antes se algum time perde titulares.
  // ...compare with current starters; if lower and rpc('sport_teams_over', { p_sport: sport, p_starters: f.starters }) > 0
  //    and form.get('confirm') !== '1' → return { ok: false, needsConfirm: true, teams: n }
  const { data, error } = await supabase
    .from('sports')
    .update({ formation: f.lines.join('-'), has_goalkeeper: goalkeeper, shape: parseShape(form.get('shape')) })
    .eq('key', sport)
    .select('starters');
  if (error) return fail(error.code);
  if (!data?.length) return fail('42501');
  // then: update sport_slots.position per slot from `suggest.{n}` (only active positions of this sport, else null)
  revalidatePath('/admin', 'layout'); revalidatePath('/', 'layout');
  return { ok: true, starters: data[0].starters };
}
```
`isSportKey` already exists [VERIFIED: src/lib/ratings.ts:54-57 `/^[a-z][a-z0-9_]{1,29}$/`]. `revalidatePath('/', 'layout')` is needed because every team page of the sport changes.

### §5. Error map for admin actions (fixed pt-BR text, never DB text)
| SQLSTATE | Source | Text (suggested; UI-SPEC copy wins) |
|----------|--------|------|
| 42501 | RLS/grant, `UPDATE 0` | Só o admin pode mudar os esportes. |
| 23514 | formation/starters/label/key checks | Formação inválida: de 1 a 5 linhas, de 1 a 6 por linha, até 15 titulares. (formation form) / Nome de 2 a 30 caracteres. (entries) |
| 23505 | `sports_pkey`, `positions_pkey`, `skills_pkey` | Já existe com esse nome/sigla. |
| 23503 | suggestion or position from another sport | Posição não existe neste esporte. |
| 22023 | `set_lineup_slot` `invalid_slot` (lineup) | Essa vaga não existe mais. A lista foi atualizada. (and revalidate) |

Add `22023` and `23503` to `lineup.ts` `ERRORS`. Today that map has only `42501`, `P0002` and `23514` [VERIFIED: src/lib/lineup.ts:62-66].

### §6. Team creation
```ts
// createTeam: sport from the form, validated by format; RLS checks "active" (T5 → 42501).
const sport = String(form.get('sport') ?? 'futsal');
if (!isSportKey(sport)) redirect('/times?erro=...');
await supabase.from('teams').insert({ name, sport }).select('id').single();
// 42501 → "Esse esporte não está disponível. Escolha outro."
```
`/times/page.tsx` loads `sports.select('key,label,starters').eq('active', true).order('sort')` for the `<select>`. Default is futsal, or the first active sport (UI-SPEC line 252).

## TS refactor map (hardcoded futsal → data)

| File | Today [VERIFIED: read this session] | Change |
|------|------|--------|
| `src/lib/types.ts:2` | `export type Position = 'GOL' \| 'FIX' \| 'ALA' \| 'PIV';` | `export type Position = string;` + `SportConfig` type. Update the `slot` comment (`1..5` → `1..starters`) |
| `src/lib/lineup.ts:8-23` | `SLOT_POSITION`, `SLOTS`, `POSITIONS`, `parsePosition`, `parseSlot` (1..5) | Remove the constants. `parsePosition(v)` → format only `^[A-Z]{2,4}$`. `parseSlot(v)` → integer 1..15 or null (the DB decides the real range). `spotLabel`/`destLabel` take `role: string \| null` and omit it when null (UI-SPEC line 169). Add `22023`, `23503` to `ERRORS`. |
| `src/components/Pitch.tsx:5-8,44` | fixed `SPOTS`, `SLOT_POSITION[slot]` | Props `lines`, `goalkeeper`, `shape`, `suggest`. `formationSpots()`; `.campo`/`.dense` classes, `--depth` style; empty target shows the sigla or the slot number |
| `src/app/times/[id]/page.tsx:72,93` | `"Formação 1-2-1"`, `"5v5 // …"` | `Formação {formation}` and `{T}v{T} // …`. Load `SportConfig` (Pattern 5); skills `.eq('active', true)` |
| `src/app/times/[id]/LineupBoard.tsx:9-11,225-271` | `POSITIONS`, `SLOTS`, `SLOT_POSITION` | Props `slots: number[]`, `suggest`, `positions: {key,label}[]` (active only). Destination grid maps `1..starters`. Position grid maps the active positions |
| `src/app/times/[id]/actions.ts:16,41` | `parseSlot`, `parsePosition` (fixed lists) | Format-only parse. On `22023`/`P0002`/`23503`, revalidate |
| `src/app/times/actions.ts:14` | `insert({ name })` | `insert({ name, sport })` |
| `src/app/avaliar/page.tsx:80`, `avaliar/actions.ts:42`, `perfil/page.tsx:59`, `perfil/actions.ts:85` | skills by sport | add `.eq('active', true)` (UI-SPEC line 270) |
| `src/components/TopBar.tsx:23` | "Futsal semanal" | "Pelada semanal" (UI-SPEC line 179) |
| `src/components/BottomNav.tsx:6` | `current` required | optional (UI-SPEC line 179) |
| `src/components/RosterPanel.tsx:51` | comment "slot 1..5" | comment only |
| `tests/lineup.test.mjs:4-7,16-17,30-39,106-109` | imports the removed constants | rewrite with a futsal fixture `suggest = {1:'GOL',2:'FIX',3:'ALA',4:'ALA',5:'PIV'}` |

Marketing copy in `layout.tsx`/`manifest.ts`/`login/page.tsx` says "futsal"/"5v5 quadra". It is out of scope unless the UI-SPEC lists it.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| FK `ON DELETE SET NULL` nulls every FK column | `SET NULL (col_list)` | PostgreSQL 15 [CITED: release-15.html] | Lets the composite `(sport, slot)` FK null only `slot` |
| Next `middleware.ts` | `proxy.ts` (`export function proxy`) | Next 16 [VERIFIED: src/proxy.ts] | No change needed for `/admin` |
| `forbidden()` | still experimental (`authInterrupts`) | — | Use `notFound()` |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The hosted Supabase project runs Postgres ≥ 15 | Pitfall 1, migration §5 | Migration syntax error. Pre-flight catches it before any change; the fallback is a BEFORE UPDATE trigger instead of `SET NULL (slot)` |
| A2 | The SQL Editor runs as `postgres` (bypasses RLS) so the admin `insert` works | Pattern 1 | Low. The same assumption phases 2/3 relied on for seeding and verification |
| A3 | Hosted default privileges match the probe (all on public tables to anon/authenticated) | grants in §1 | None. The migration revokes and grants explicitly |
| A4 | Supabase `user_metadata` is user-editable, so it is unfit for roles | Don't Hand-Roll | None. The design doesn't use it |
| A5 | RI `ON DELETE SET NULL` actions bypass RLS on hosted Supabase as on the probe (R2) | Pattern 3 | Low. RI runs as the table owner in core Postgres. Verify with `04-verify.sql` (shrink inside `begin … rollback`) |
| A6 | The UI-SPEC y-formula `min(28, …)` is a typo and `min(56, …)` is intended | Pitfall 9 | Visual only. The UI-SPEC owner confirms |

## Open Questions

1. **Inactive position set directly by the owner via API (Pitfall 7).** Recommendation: accept it and document it in the threat model.
2. **Should deactivating a sport be blocked while it is the only active one?** If every sport is inactive, nobody can create a team. Recommendation: the app shows a warning; the DB doesn't block it (admin-only action).
3. **Sort reordering (Subir/Descer) takes two updates, not atomic.** A concurrent admin could leave duplicate `sort` values. Harmless: order by `sort, key` as a tie-break. A swap RPC would be overkill for a single-admin panel.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | tests, build | ✓ | 24.18.1 | — |
| npm | scripts | ✓ | 11.16.0 | — |
| Supabase hosted + SQL Editor | applying the migration, marking the admin, DB checks | ✓ (user applies manually) | PG version unknown, must be ≥ 15 | Pre-flight in `04-verify.sql` |
| Local Postgres / Supabase CLI / Docker | automated DB tests | ✗ in this project | — | Copy-paste `04-verify.sql`, as in phases 2/3. The research probe used another project's portable PG 16.14 binaries in a scratch cluster. That is **not** a project dependency. |

**Missing dependencies with no fallback:** none.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Node built-in `node:test` + `node:assert/strict`, TS type stripping on Node 24 |
| Config file | none. `tests/*.test.mjs` import `../src/lib/*.ts`. A tested module must have no `@/` imports, no enums, and only `import type`. |
| Quick run command | `npm test` |
| Full suite command | `npm test && npm run typecheck && npm run build` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ESP-02 | `parseFormation`/`checkFormation`: "1-2-1"+gk→5; "4-4-2"+gk→11; "3-3" no gk→6; "5-5-4"+gk→15; reject "1--4","1-0-4","7","1-1-1-1-1-1","6-6-6"+gk, "", null, non-string; trims spaces | unit | `node --test tests/formation.test.mjs` | ❌ Wave 0 |
| ESP-05 | `formationSpots([1,2,1], true)` = `[[8,50],[28.7,50],[49.3,22],[49.3,78],[70,50]]`; count = starters; `k=1` → x 39; `isDense` futsal false, 4-4-2 true | unit | same | ❌ Wave 0 |
| ESP-02/03 | `sports.ts`: slug key ("Vôlei de praia" → `volei_de_praia`, fails `isSportKey` if it starts with a digit), skill key `${sport}_${slug}`, `parsePositionKey` ('ala'→'ALA'; 'A','ABCDE','A1' → null), `parseShort` (empty → null), `adminError` map + `'__proto__'` → generic | unit | `node --test tests/sports.test.mjs` | ❌ Wave 0 |
| ESP-05 | `lineup.ts` with a suggestion map: `spotLabel`/`destLabel` with and without role; `parseSlot` 1..15; `lineupError('22023')` | unit | `node --test tests/lineup.test.mjs` | ✅ (rewrite fixtures) |
| ESP-01 | non-admin: insert/update on sports/positions/skills/sport_slots refused; `is_admin()` false; anon denied; no self-promotion | manual SQL | `04-verify.sql` §3 | ❌ Wave 0 |
| ESP-02/03 | admin: create sport (inactive, slots = starters), bad formations 23514, positions/suggestions, skills key collision 23505, no deletes 42501 | manual SQL | `04-verify.sql` §4 | ❌ Wave 0 |
| ESP-04 | team insert with inactive/unknown sport → 42501; default futsal | manual SQL | `04-verify.sql` §5 | ❌ Wave 0 |
| ESP-05 | slot 6 in futsal → 22023; foreign position → 23503; shrink benches (inside `begin … rollback`); inactive skill rating → 42501 | manual SQL | `04-verify.sql` §6 | ❌ Wave 0 |
| ESP-01..05 | /admin 404 for non-admin; create futebol, positions, skills, activate; create a futebol team; lineup with 11 slots; avaliar shows futebol skills; futsal unchanged | manual UAT | browser (phone + keyboard) | — |
| all | types + build | static | `npm run typecheck && npm run build` | ✅ |

### Sampling Rate
- **Per task commit:** `npm test && npm run typecheck`
- **Per wave merge:** `npm test && npm run typecheck && npm run build`
- **Phase gate:** before `/gsd-verify-work`: full suite green, migration applied, every `04-verify.sql` block matching its expected result, UAT done.

### `04-verify.sql` outline (same conventions as `03-verify.sql`: one block at a time, writes in `begin … rollback`, `set local role authenticated` + `set_config('request.jwt.claims', …)`)
1. **Pre-flight (before):**
   - `select current_setting('server_version_num')::int >= 150000` → `true`.
   - `select position, count(*) from team_members group by 1` → only GOL/FIX/ALA/PIV/null.
   - `select max(slot) from team_members` → ≤ 5.
   - `select key, char_length(label) from skills where char_length(label) not between 2 and 30` → 0 rows.
2. **Structure (after):**
   - futsal row = `active true, formation 1-2-1, has_goalkeeper true, shape quadra, starters 5`.
   - `sport_slots` futsal = 1 GOL…5 PIV.
   - `select count(*) from team_members where sport is null` = 0.
   - `prosecdef` true for `is_admin`, `sync_sport_slots`, `sport_team_counts`, `sport_teams_over`.
   - `has_function_privilege('anon','public.is_admin()','execute')` = false.
3. **Admin model:** mark the admin (Pattern 1). Non-admin `insert into admins` → 42501. Non-admin `insert into sports` → 42501.
4. **Admin writes:** inside `begin … rollback`, as admin:
   - create sport `4-4-2` → `active false, starters 11`, 11 slots.
   - `1-0-4` → 23514.
   - `update sports set key=…` → 42501.
5. **Teams:** an inactive sport → 42501.
6. **Lineup/ratings:**
   - `set_lineup_slot(TEAM, MEMBER, 6)` → 22023.
   - direct `position='ZAG'` → 23503.
   - shrink futsal to `1-1` inside `begin … rollback`: slot-4/5 players → null.
   - rating an inactive skill → 42501.

### Wave 0 Gaps
- [ ] `src/lib/formation.ts` + `tests/formation.test.mjs`
- [ ] `src/lib/sports.ts` + `tests/sports.test.mjs`
- [ ] `tests/lineup.test.mjs` rewritten for the data-driven API
- [ ] `.planning/phases/04-varios-esportes-e-painel-admin/04-verify.sql`

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (unchanged) | Supabase Auth |
| V3 Session Management | no (unchanged) | `@supabase/ssr` cookies, proxy `getClaims()` |
| V4 Access Control | **yes** | `admins` + `is_admin()` definer; RLS write policies; column grants (immutable keys); no delete grants; `requireAdmin()` + `notFound()` in pages and actions; definer counts gated by `is_admin()` |
| V5 Input Validation | yes | `formation.ts`/`sports.ts` parsers (allow-list regex, `Map` lookups, never object keys); DB checks are authoritative |
| V6 Cryptography | no | — |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| User self-promotes to admin (direct PostgREST insert into `admins`, or update of a profile flag) | Elevation of privilege | No write policy/grant on `admins` (A3). No flag on `profiles` (P1b shows why) |
| Non-admin calls an admin Server Action | Elevation of privilege | `requireAdmin()` in every action, plus RLS as the real barrier (A6-A10) |
| Owner moves a player to a slot/position of another sport via the API | Tampering | Composite FKs (T13, T14) |
| Owner changes the team's sport to escape rules | Tampering | Column grants `teams.update(name)` and `team_members.update(position,number,slot)` (T16, T17) |
| Admin renames a key and orphans ratings | Tampering/integrity | No UPDATE grant on key columns (F7, F11) |
| Info disclosure through admin count functions | Information disclosure | Functions return empty/0 unless `is_admin()` (A11) |
| `search_path` hijack in definer functions | Elevation of privilege | `set search_path = ''` and fully qualified names in every new function |
| Rating an inactive skill to inflate averages | Tampering | Insert/update policies require `k.active` (K3) |
| Owner sets an inactive position via the API | Tampering (low) | Accepted (Pitfall 7) |

## Sources

### Primary (HIGH confidence)
- Repo files read this session:
  - `supabase/migrations/20261209000000_init.sql`, `20261210000000_perfil.sql`, `20261211000000_escalacao.sql`, `20261212000000_habilidades.sql`
  - `src/lib/{types,lineup,ratings}.ts`, `src/components/{Pitch,TopBar}.tsx`, `src/lib/supabase/{proxy,server}.ts`, `src/proxy.ts`
  - `src/app/times/**`, `src/app/avaliar/{page,actions}.tsx|ts`, `src/app/perfil/actions.ts`, `src/app/globals.css` (pitch block)
  - `.planning/phases/04-…/04-CONTEXT.md`, `04-UI-SPEC.md`, phase-3 `03-RESEARCH.md`/`03-verify.sql`
- Live probe: PostgreSQL 16.14 scratch cluster (port 5499), Supabase-like roles and default privileges. It applied the repo's 4 migrations, a seed, then the draft. Every probe ID above (S, A, F, T, C, R, K, D, P, G, V) is from those runs. The cluster was stopped afterward.
- `node_modules/next/dist/docs/app/guides/authentication.md` (Layouts and auth checks), `…/functions/not-found.md`, `…/functions/forbidden.md` (experimental, authInterrupts)

### Secondary (MEDIUM confidence)
- PostgreSQL 15 release notes (FK `ON DELETE SET` column list): https://www.postgresql.org/docs/15/release-15.html

### Tertiary (LOW confidence)
- Hosted Supabase Postgres version (A1), SQL Editor role (A2)

## Metadata

**Confidence breakdown:**
- Database design: HIGH. Probed end to end on PG 16 with the repo's own migrations.
- App refactor map: HIGH. Every hardcoded site was found by grep and read.
- Next 16 admin gate: HIGH. Read from the installed docs.
- Hosted specifics: MEDIUM. The pre-flight covers them.

**Research date:** 2026-12-11
**Valid until:** 2027-01-10 (stable stack)
