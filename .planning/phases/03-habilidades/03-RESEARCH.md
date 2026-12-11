# Phase 3: Habilidades - Research

**Researched:** 2026-12-10
**Domain:** Supabase RLS for anonymous aggregates (security-definer function behind a security-invoker view), a sport-aware skills model, a 1–10 → 40–99 data migration, and Next.js 16 Server Actions for bulk upsert/delete from native range inputs
**Confidence:** HIGH for the database design. Every SQL claim below was run on a throwaway PostgreSQL 16.14 with Supabase-like roles (`anon`, `authenticated`, `auth.uid()` reading `request.jwt.claims`). The probe applied the repo's own three migrations, then the draft phase-3 migration, and the output is quoted. HIGH for Next 16 / supabase-js APIs, read from `node_modules`. MEDIUM for hosted-Supabase specifics (default grants, PostgREST upsert SQL, linter levels).

## Summary

The schema is close, but D-01 (anonymous ratings) is **violated today**. The probe, before the migration: `S0b B lê notas de todos (buraco D-01) -> rowCount=4`. Any team member reads every `rater_id` + `score` row through the policy "notas visíveis ao time". The view `team_skill_averages` is `security_invoker = true`, so it can only aggregate rows the caller can see. You cannot simply narrow the `peer_ratings` select policy: the averages would then only count the caller's own votes.

The fix that works, verified: (1) the select policy becomes `rater_id = auth.uid()`. (2) A `security definer` SQL function `public.team_skill_stats()` aggregates all ratings, but only for teams the caller belongs to, and returns only `team_id, user_id, skill, avg_score, votes`. (3) `team_skill_averages` is recreated as a `security_invoker` view over that function. It keeps the same name and columns, so the existing `.from('team_skill_averages')` code keeps working, and the Supabase linter's ERROR-level "security definer view" (lint 0010) is avoided. In the probe, member B saw aggregates for its team, a member of another team and an outsider saw 0 rows, and `anon` got `42501`.

For the coordinator's sport scope: add a `sports` table (seed `futsal`), plus `skills.sport` and `teams.sport` (default `futsal`). Rows go to the team's sport only, enforced by an `exists (teams ⋈ skills on sport)` clause in the insert **and** update policies of `peer_ratings`. Verified: a volleyball skill in a futsal team gives `42501`, and so does the reverse. **Skill keys stay globally unique** (`skills.key` is still the PK). So `self_ratings (user_id, skill)` needs **no PK change**: a skill implies its sport, which makes self-assessment "global per sport" for free. Owners cannot change `teams.sport`, because the migration grants UPDATE on `teams` only for `name` (verified `T1b … 42501`).

**Primary recommendation:** Write one migration, `supabase/migrations/20261212000000_habilidades.sql`, using the probe-verified text in Code Examples. The app side gets: a pure, unit-tested `src/lib/ratings.ts`; Server Actions that do one `upsert` for scored skills plus one `delete` for "Não sei" skills; a controlled client `SkillRatings` component (keyed by the person being rated); the new `/avaliar` route; the self-assessment section in `/perfil`; and the player sheet ("ficha") in the team page. All averages display as integers (`Math.round`). No new dependencies.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

> D-01 a D-05 foram enviadas ao usuário como recomendações em 2026-12-11, com o aviso de que seriam adotadas se ele não respondesse. O usuário pediu para seguir em frente sem validar agora. Se ele responder diferente, este arquivo e os planos são refeitos.

#### Escala (herdada da fase 1, D-11)
- **D-00:** Notas são inteiros de **40 a 99**. Migration nova troca os `check` de `self_ratings.score` e `peer_ratings.score` para `between 40 and 99`; antes, converte dados antigos 1–10 se existirem (ex.: `40 + round((score-1) * 59 / 9)`) ou apaga-os — o planejador escolhe e registra. Atualizar HAB-01/HAB-02 (REQUIREMENTS.md), a Key Decision "Notas de 1 a 10" (PROJECT.md) e o DESIGN.md (nota inteira). — **Reversibility:** one-way — migration aplicada pelo usuário no SQL Editor.

#### Anonimato
- **D-01:** As notas dos colegas são **anônimas**. Cada usuário vê só as notas que ele mesmo deu (para poder editar) e as **médias** (`team_skill_averages`). A policy "notas visíveis ao time" (select para qualquer membro) é trocada por "vejo as notas que dei" (`rater_id = auth.uid()`), e a view de médias passa a ser lida de forma que membros do time vejam médias e votos sem ver linhas individuais (ex.: view `security definer`/função que filtra por `is_team_member(team_id)`, ou `security_invoker` sobre uma função agregadora). O planejador escolhe o mecanismo; o requisito é: nenhuma consulta de um membro devolve `rater_id` + `score` de outra pessoa. — **Reversibility:** costly — policy/view em migration.

#### Nota geral
- **D-02:** A nota geral no elenco é **inteira** (ex.: `84`), média das médias por habilidade dos colegas naquele time, arredondada. Sem votos: `-`. Isso substitui o "uma casa decimal" de HAB-05 (atualizar REQUIREMENTS.md).

#### Habilidade em branco
- **D-03:** Na avaliação de um colega (e na autoavaliação), cada habilidade pode ficar **sem nota** ("Não sei"). Sem nota = nenhuma linha gravada (ou a linha é apagada se existia). Média e votos contam só quem deu nota naquela habilidade.

#### Controle de nota
- **D-04:** Cada habilidade usa um **slider nativo** (`<input type="range" min=40 max=99>`) com o número ao lado, mais a opção "Não sei". Envio por botão "Enviar avaliação"/"Salvar" (não salva a cada arraste). Acessível por teclado (setas) — sem dependências novas.

#### Ficha do jogador
- **D-05:** Tocar num jogador no elenco abre a **ficha** com as 7 habilidades: autoavaliação e média do time (com votos). Para membro comum, a ficha abre num painel/seção na página do time (o elenco passa a ser selecionável também para membros, só para ver a ficha). Para o dono, a ficha aparece dentro do painel de escalação já existente (`LineupBoard`), abaixo dos controles. Isso revoga D-10 da fase 1 ("tocar num jogador continua sem ação").

#### Avaliar
- **D-06:** Nova rota privada `/avaliar` (habilita o item "Avaliar" da barra inferior, hoje "em breve"): escolhe o time (padrão: último time aberto, cookie `fs_last_team`), lista os colegas (sem o próprio usuário) com estado "Pendente" ou "Nota NN", e ao escolher um colega mostra as 7 habilidades com "Autoavaliação dele: NN" como referência (protótipo 05). Texto: "Sua avaliação entra na média de {nome} apenas dentro do {time}." O usuário pode alterar a nota depois (upsert).
- **D-07:** Autoavaliação em "Meu perfil" (`/perfil`), seção nova abaixo da identidade (protótipo 03), com os mesmos controles de D-04 e "Média por time" (lista dos times com a nota geral do usuário em cada um).

#### Regras no banco (HAB-03)
- **D-08:** Ninguém avalia a si mesmo (já existe `check (rater_id <> rated_id)`) nem quem não é do mesmo time (policy de insert já confere; manter e acrescentar `with check` equivalente no update). Desde a fase 2, as notas têm FK composta para `team_members` com cascade.
- **D-09:** Embeds PostgREST de `team_members` para `profiles` devem nomear a FK (`profiles!team_members_user_id_fkey(...)`): desde a fase 2 há dois caminhos e o embed sem nome dá erro PGRST201.

### Claude's Discretion
- Layout exato de `/avaliar` e da ficha, seguindo `docs/DESIGN.md` e protótipos 03/05; rótulos curtos das habilidades (CHU, PAS, DRI, MAR, VEL, FIS, GOL).
- Server Actions vs cliente para salvar notas (preferência: Server Actions, padrão do projeto).
- Mecanismo exato do anonimato (D-01), desde que testável no SQL Editor.

### Deferred Ideas (OUT OF SCOPE)
- HAB-06: ocultar média do time até mínimo de votos — v2.
- Bloquear o link de convite antigo para jogador removido — pergunta em aberto da fase 2.
- Validação no navegador da fase 2 — adiada pelo usuário em 2026-12-11.

### Coordinator scope update (pending user confirmation)
The app will support more sports later, with a new phase 4 for a sports table and an admin panel. Phase 3 makes the skills model sport-aware at minimal cost: a `sports` table (seed `'futsal'`), `skills.sport_id` (the existing 7 skills belong to futsal), and `teams.sport_id` defaulting to futsal. Peer ratings, averages and self ratings use only the skills of the team's sport. Self-assessment is global per sport. Positions, slots and the admin UI stay **out** of Phase 3. *(This research names the columns `sport`, holding the text key, for consistency with `skills.key`. See Pattern 2.)*
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| HAB-01 | Usuário dá a si mesmo uma nota (40–99 after D-00) em cada habilidade (autoavaliação global) | `self_ratings` check 40–99 (probe M3, A1/A2). Upsert plus delete for "Não sei" (A1, A6). Skills shown per sport of the user's teams (Pattern 2). |
| HAB-02 | Usuário dá nota por habilidade para cada colega de um time em que joga, e pode alterar depois | PostgREST-style `upsert` with `onConflict: 'team_id,rater_id,rated_id,skill'` (U1: 1 update + 2 inserts in one statement). "Não sei" = delete (U11). The user reads back only their own rows to prefill (P1). |
| HAB-03 | Não avalia a si mesmo nor outsiders | `peer_ratings_check` → `23514` (U2). Insert/update policies → `42501` for an outsider rated (U3), an outsider rater (U4), a spoofed rater (U7), a rated player who is not on that team (U8), or moving a row to another team (U9b). The composite FKs from phase 2 stay. |
| HAB-04 | Ficha: per skill, self rating + team average with votes | `team_skill_averages` (aggregates only, P2) plus `self_ratings` (readable by any logged-in user, A5) plus `skills` of the team sport. Pure `buildSheet()` in `src/lib/ratings.ts`. |
| HAB-05 | Nota geral no elenco = média dos colegas naquele time (integer, D-02) | `Math.round(mean(avg_score per skill))`; `-` when there are no votes. Replace `toFixed(1)` in `RosterPanel.tsx:36` and `times/[id]/page.tsx:62,125`. |
</phase_requirements>

## Project Constraints (from CLAUDE.md / AGENTS.md)

- Next.js 16 App Router under `src/`, React 19, TypeScript strict. **Read `node_modules/next/dist/docs/` before writing Next code** (AGENTS.md): "This version has breaking changes".
- Economy: lean code, **no new dependencies** without clear need. No Tailwind, UI kit, ORM or state library.
- Server Components and Server Actions by default. Use `'use client'` only where there is browser interaction.
- Supabase: `@/lib/supabase/server` on the server, `@/lib/supabase/client` in the browser. **Never use the service role in the app.**
- Authorization lives in the DB (RLS). **Every new table needs RLS and policies in the same migration** (applies to `sports`).
- Schema changes only through a **new** migration in `supabase/migrations/`. Never edit an applied one (applied: `20261209000000_init.sql`, `20261210000000_perfil.sql`, `20261211000000_escalacao.sql`).
- Private routes are protected in `src/lib/supabase/proxy.ts` (`PUBLIC = ['/', '/login', '/auth', '/convite']`) [VERIFIED: src/lib/supabase/proxy.ts:4]. `/avaliar` is **not** in that list, so it is protected automatically. No edit is needed.
- Visual: `docs/DESIGN.md` plus prototypes 03 and 05. Reuse existing classes and variables first. Original art only.
- UI text in pt-BR.
- Commands: `npm run dev`, `npm run build`, `npm run typecheck`, `npm test` (= `node --test "tests/*.test.mjs"`) [VERIFIED: package.json].
- User memory (project workflow): GSD, push straight to main, **the user applies migrations in the Supabase SQL Editor**.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Score range 40–99, no self-rating | Database (check constraints) | API (Server Action parser, for friendly errors) | Direct PostgREST calls bypass the app |
| Rate only teammates, only the team-sport's skills | Database (RLS insert + update `with check`, composite FKs) | — | Must hold for any JWT holder |
| Anonymity (no individual rows of others) | Database (select policy + security-definer aggregate) | — | Only the DB can aggregate rows the caller cannot see |
| Bulk save of 7 skills (upsert + delete "Não sei") | API (Server Action) | Database (RLS decides) | One form POST. The action authenticates, parses and calls PostgREST twice. |
| Slider state, "Não sei", live "Sua nota" | Browser (client component) | — | Interactive only. Nothing saves while dragging (D-04). |
| Averages → integer overall, ficha assembly | Frontend Server (RSC page) via pure `src/lib/ratings.ts` | — | Deterministic, unit-testable, no client JS needed |
| Default team on `/avaliar` | Frontend Server (cookie `fs_last_team`, validated against the RLS-filtered team list) | — | Same pattern as `BottomNav` |
| Sport of a team / skills of a sport | Database (`teams.sport`, `skills.sport`) | Frontend Server (queries `skills` by sport) | Phase 4 adds sports without code changes |

## Standard Stack

### Core (already installed, no changes)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| next | 16.5.1 [VERIFIED: node_modules/next/package.json] | App Router, Server Actions, `revalidatePath` | Project stack |
| react / react-dom | ^19.3.1 [VERIFIED: package.json] | `useActionState`, `useState` for the slider form | Project stack |
| @supabase/supabase-js (postgrest-js) | 2.120.0 [VERIFIED: node_modules/@supabase/postgrest-js/package.json] | `.upsert(rows, { onConflict })`, `.delete().in()` | Project stack |
| @supabase/ssr | ^0.12.7 | server client with cookies | Project stack |
| PostgreSQL (Supabase hosted) | probe: 16.14 [VERIFIED: probe `select version()`] | RLS, security-definer SQL function, security-invoker view | Core features, stable across 15–17 |
| Node test runner | Node 24.18.1 [VERIFIED: `node --version`] | `node --test` with TS type stripping | Existing pattern (`tests/lineup.test.mjs`) |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Security-definer **function** + security-invoker **view** | A plain view without `security_invoker` (runs as owner) + `where is_team_member(team_id)` | Works, but the Supabase linter flags it as **ERROR** "View bypasses row-level security" (lint 0010) [CITED: supabase.com/docs/guides/database/database-linter?lint=0010_security_definer_view]. Rejected. |
| Same | A counters table maintained by triggers | More SQL (insert, update and delete triggers, plus backfill) for no gain at this scale. Rejected. |
| Same | Per-team RPC `team_skill_stats(p_team)` | `/perfil` "Média por time" would need one call per team. The no-arg function + view serves both pages with `.eq()` filters. Rejected. |
| `upsert` + `delete` via PostgREST | A plpgsql RPC `save_ratings(team, rated, jsonb)` (atomic) | Atomicity is not needed: both calls are idempotent and a retry converges. The RPC adds a function, grants and JSON parsing in SQL. Keep PostgREST. |
| Table-level UPDATE + `with check` | Column grant `update (score, updated_at)` | **Breaks upsert.** PostgREST's merge sets every payload column in `DO UPDATE SET`. Probe: `G1 upsert … (SET em todas as colunas) -> 42501 permissão negada`. Rejected. |
| Global unique `skills.key` | Composite `(sport, key)` PK | Would force new PKs and FKs on `self_ratings` and `peer_ratings` and data rewrites. Global keys cost nothing now. Phase 4 just picks unique keys (e.g. `volei_saque`). |

**Installation:** none.

## Package Legitimacy Audit

No external packages are installed in this phase. Everything uses packages already in `package.json` plus Node and Postgres built-ins.

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
 /perfil (RSC) ──reads──> teams(sport) of my teams ─> skills where sport in (...) ─> self_ratings (mine)
     │                    team_skill_averages where user_id = me  (→ "Média por time")
     └─ <SkillRatings> (client, per sport) ──form POST──> saveSelfRatings(sport, formData)
                                                         │ getUser → parse (ratings.ts) → skills of sport
                                                         ├─ upsert self_ratings (scored)      ─┐
                                                         └─ delete self_ratings (Não sei)     ─┴─> RLS "autoavaliação própria" + check 40..99

 /avaliar?time=&jogador= (RSC)
     │ teams (RLS list) + cookie fs_last_team → team (sport)
     │ team_members + profiles!team_members_user_id_fkey  (colegas, exclude me)
     │ peer_ratings where team_id & rater_id = me     (RLS: only rows I gave) → "Pendente"/"Nota NN", prefill
     │ team_skill_averages where team_id              (aggregates only)       → "Média time"
     │ self_ratings where user_id = jogador           (→ "Auto dele", hints)
     └─ <SkillRatings key={jogador}> ──POST──> savePeerRatings(teamId, ratedId, formData)
                                               ├─ upsert peer_ratings onConflict(team_id,rater_id,rated_id,skill)
                                               └─ delete peer_ratings where skill in (Não sei)
                                                     │
                                Postgres: RLS insert/update with check (rater=me, both members, skill ∈ team sport)
                                          check 40..99, check rater<>rated, composite FKs → team_members
                                                     │
                                revalidatePath('/avaliar'), revalidatePath(`/times/${teamId}`)

 /times/[id] (RSC): team(sport) + members + team_skill_averages + self_ratings(in members) + skills(sport)
     ├─ owner  → <LineupBoard sheets=…>  ficha under the picker controls
     └─ member → <TeamRoster sheets=…> (client: RosterPanel onSelect → ficha panel)

 team_skill_averages (view, security_invoker) ──> team_skill_stats() (SQL, SECURITY DEFINER, search_path='')
        aggregates ALL peer_ratings rows, but only where exists team_members(team_id, auth.uid())
        returns team_id, user_id, skill, avg_score, votes   (never rater_id / individual score)
```

### Recommended Project Structure
```
supabase/migrations/20261212000000_habilidades.sql   # sports, sport columns, scale, anonymity, policies
src/lib/ratings.ts                                    # pure: parseScore, parseRatings, overall, buildSheet, ratingError
tests/ratings.test.mjs                                # node --test for ratings.ts
src/components/SkillRatings.tsx                       # 'use client' sliders + "Não sei" (shared /perfil and /avaliar)
src/components/PlayerSheet.tsx                        # ficha table (server-safe, no hooks)
src/app/avaliar/page.tsx                              # RSC: team picker, colleague list, rating form
src/app/avaliar/actions.ts                            # savePeerRatings
src/app/perfil/actions.ts                             # + saveSelfRatings
src/app/perfil/page.tsx                               # + self-assessment section, "Média por time"
src/app/times/[id]/page.tsx                           # + sport, self ratings, sheets; integer overall
src/app/times/[id]/LineupBoard.tsx                    # + ficha below the controls (owner)
src/app/times/[id]/TeamRoster.tsx                     # client wrapper for members: selectable roster + ficha
src/components/BottomNav.tsx                          # 'avaliar' current + Link (drop "em breve")
src/components/RosterPanel.tsx                        # overall integer
.planning/phases/03-habilidades/03-verify.sql         # copy-paste checks for the SQL Editor
```

### Pattern 1: Anonymous aggregates = security-definer function behind a security-invoker view
**What:** RLS on `peer_ratings` lets each user read only rows where `rater_id = auth.uid()`. One SQL function owned by the table owner (`postgres`, which bypasses RLS on its own tables, the same mechanism `is_team_member` already relies on [VERIFIED: supabase/migrations/20261209000000_init.sql:49-52]) aggregates everything, filtered to the caller's teams. The public view keeps the old name and columns.
**When:** Any "members see totals but not rows" requirement.
**Verified results:** `P1 B lê peer_ratings: só as que deu -> rowCount=1`. `P2 B lê médias do T1 -> rowCount=2 [{"user_id":B,"skill":"passe","avg_score":"69.5…","votes":2},…]`. `P3 D (só T2/T3) lê médias do T1 -> rowCount=0`. `P3b E (sem time) lê médias -> rowCount=0`. `P3d D chama a função direto (rpc) -> rowCount=0`. `P4 anon lê a view -> 42501`. `P4b anon chama a função -> 42501`. `P5 B: colunas da view -> team_id, user_id, skill, avg_score, votes`.
**Linter:** the view is `security_invoker=true` (probe M4: `view_opts:["security_invoker=true"]`), so lint 0010 (ERROR) does not fire. The function triggers lint **0029** "authenticated security definer function executable" (WARN). That is intentional and matches the existing `is_team_member`, `is_team_owner`, `accept_invite` and `invite_team_name` functions, which already trigger it [CITED: supabase.com/docs/guides/database/database-linter]. EXECUTE is revoked from `public, anon` (lint 0028 fixed).

### Pattern 2: Sport-aware skills at minimal cost
- `sports (key text pk, label, sort)`, RLS select for `authenticated`, no write policies (phase 4 adds the admin path). Probe: `T2b B cria esporte -> 42501`. `T2c B cria habilidade -> 42501` (skills already have only a select policy).
- `skills.sport not null references sports` (the 7 existing rows become `futsal`; the default is dropped afterwards so new skills must name a sport). Optional `skills.short` (`^[A-Z]{2,4}$`), seeded with CHU/PAS/DRI/MAR/VEL/FIS/GOL. The UI-SPEC says the short code appears only "se o dado trouxer um código curto", so it belongs in the DB, not in a UI lookup table.
- `teams.sport not null default 'futsal' references sports`. `createTeam` needs no change (`T1c criar time (sport default) -> [{"sport":"futsal"}]`). `revoke update on teams` plus `grant update (name)`: `T1a dono troca nome -> rowCount=1`, `T1b dono troca esporte -> 42501`. No app code updates `teams` today (grep: only `.insert` in `src/app/times/actions.ts:13`).
- **Self-assessment per sport without a PK change:** `self_ratings` PK is `(user_id, skill)` and `skill` references the global `skills.key`, so each row already belongs to exactly one sport. Probe: `A4 B grava autoavaliação de vôlei (saque) -> rowCount=1`.
- **Which skill set each screen uses:**
  - `/avaliar` and the team page: `skills.select('key, label, short, sort').eq('sport', team.sport).order('sort')`.
  - `/perfil`: the distinct `sport` values of `teams.select('id, name, sport')` (RLS returns only the user's teams), then `skills.in('sport', sports)`. One form per sport (UI-SPEC). With no teams, show the empty state from the UI-SPEC and no sliders.
  - The server action for self ratings receives the `sport` in a hidden field, re-reads that sport's skills, and uses them to compute the "Não sei" deletions. This prevents a futsal form from wiping volleyball self-ratings.
- **Phase-4 feed (Payload CMS, coordinator note):** the admin panel will live in its own `payload` schema and its hooks will sync into `public.sports` and `public.skills`. Phase 3 keeps these two tables as the app's source of truth: read through RLS, with no app-side write path. Both tables already have a **stable natural key as their PK** (`sports.key`, `skills.key`), so the hooks can upsert idempotently with `insert … on conflict (key) do update set label = excluded.label, sort = excluded.sort, …`. Payload's `slug` maps to `key`. Constraints the sync must respect, all from this schema:
  - a key is never renamed, because `self_ratings.skill` and `peer_ratings.skill` reference `skills.key` with no `on update cascade`;
  - deleting a skill that has ratings fails on the FK, so it must be soft-disabled or cascaded deliberately in phase 4;
  - `skills.sport` must reference an existing `sports.key`, so upsert sports before skills.

  The sync runs on Payload's own DB connection, not through PostgREST or RLS. That is phase-4 scope.
- **Rule enforcement:** an extra `exists (select 1 from teams t join skills k on k.sport = t.sport where t.id = peer_ratings.team_id and k.key = peer_ratings.skill)` in the insert **and** update `with check`. Probe: `U6 … vôlei no time de futsal -> 42501`, `U6b … futsal no time de vôlei -> 42501`, `U6c B usa saque no time de vôlei -> rowCount=1`. Averages need no filter: only valid rows can exist.

### Pattern 3: "Não sei" = no row; save = upsert(scored) + delete(cleared)
```ts
// src/app/avaliar/actions.ts (shape)
'use server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/lineup';
import { parseRatings, ratingError, type RatingState } from '@/lib/ratings';

export async function savePeerRatings(teamId: string, ratedId: string, _prev: RatingState, form: FormData): Promise<RatingState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();          // actions are public POST endpoints
  if (!user) return { ok: false, error: ratingError('42501') };
  if (!isUuid(teamId) || !isUuid(ratedId) || ratedId === user.id) return { ok: false, error: ratingError(undefined) };

  const { data: team } = await supabase.from('teams').select('sport').eq('id', teamId).maybeSingle();
  if (!team) return { ok: false, error: ratingError('42501') };
  const { data: skills } = await supabase.from('skills').select('key').eq('sport', team.sport);
  const parsed = parseRatings(form, (skills ?? []).map((s) => s.key));   // { set: [{skill, score}], clear: string[] } | null
  if (!parsed) return { ok: false, error: ratingError('23514') };

  const now = new Date().toISOString();                                // DO UPDATE does not re-apply defaults
  if (parsed.set.length) {
    const { error } = await supabase.from('peer_ratings').upsert(
      parsed.set.map((r) => ({ team_id: teamId, rater_id: user.id, rated_id: ratedId, skill: r.skill, score: r.score, updated_at: now })),
      { onConflict: 'team_id,rater_id,rated_id,skill' },
    );
    if (error) return { ok: false, error: ratingError(error.code) };
  }
  if (parsed.clear.length) {
    const { error } = await supabase.from('peer_ratings').delete()
      .eq('team_id', teamId).eq('rater_id', user.id).eq('rated_id', ratedId).in('skill', parsed.clear);
    if (error) return { ok: false, error: ratingError(error.code) };
  }
  revalidatePath('/avaliar');
  revalidatePath(`/times/${teamId}`);
  return { ok: true };
}
```
- Upsert semantics verified: `U1 B salva 3 notas para C (1 update + 2 insert) -> rowCount=3` (the existing row passes the new select policy because it is B's own). Delete: `U11 … apaga a própria nota -> rowCount=1`. `U12 B apaga nota de A -> rowCount=0` (silent, like phase 2's Pitfall 6).
- A delete of rows that do not exist is a no-op with no error, so "Não sei" on a skill that was never rated is safe.
- When all skills are "Não sei", skip the upsert call (empty array).
- `onConflict` must list the PK columns exactly: `primary key (team_id, rater_id, rated_id, skill)` [VERIFIED: supabase/migrations/20261209000000_init.sql:124].
- Self ratings: the same shape, with `onConflict: 'user_id,skill'` [VERIFIED: init.sql:114 `primary key (user_id, skill)`]. Probe: `A1 … (1 update + 1 insert) -> rowCount=2`, `A6 "Não sei" … rowCount=1`.

### Pattern 4: Controlled `SkillRatings` with "Não sei" that never disables the range (UI-SPEC)
The UI-SPEC fixes these: the range is never `disabled`; "Não sei" is a checkbox; moving the range clears "Não sei"; an unrated skill starts as "Não sei" with the thumb at 70. The safest submission contract is a **range without `name`** plus a hidden input that exists only when the skill has a value. The server then sees exactly the scored skills:
```tsx
'use client';
// value: Record<skill, number | null>  (null = "Não sei")
<input id={`r-${k.key}`} className="range" type="range" min={40} max={99} step={1}
       value={value[k.key] ?? 70} aria-valuetext={value[k.key] == null ? 'Sem nota' : String(value[k.key])}
       onChange={(e) => set(k.key, Number(e.currentTarget.value))} />
{value[k.key] != null && <input type="hidden" name={`s.${k.key}`} value={value[k.key]!} />}
<label className="check"><input type="checkbox" checked={value[k.key] == null}
       onChange={(e) => set(k.key, e.currentTarget.checked ? null : 70 /* or last range value */)} /> Não sei</label>
```
- Use `onChange` (React's `onChange` fires continuously for range, like `input`) [ASSUMED: React docs behavior].
- **Key the component by who is being rated** (`<SkillRatings key={`${teamId}:${ratedId}`} …>`). Otherwise navigating to another colleague via `?jogador=` keeps the previous colleague's state (the component stays mounted across searchParams changes).
- Native keyboard: arrows ±1, Home/End to 40/99, PageUp/PageDown in larger steps (browser-defined) [ASSUMED: HTML range behavior per browser].
- Form: `useActionState(savePeerRatings.bind(null, teamId, ratedId), { ok: null })` [CITED: node_modules/next/dist/docs/app/guides/forms.md §"Validation errors" — "the Server function signature will change to receive a new `prevState`… as its first argument"]. `pending` disables the `fieldset` (UI-SPEC).
- The hidden-input name prefix `s.` keeps parsing to a fixed namespace. `parseRatings` iterates the **allowed skill list** and calls `form.get('s.' + key)`, so unknown keys are ignored and never looked up in an object.

### Pattern 5: Integer overall and ficha assembly in a pure module
```ts
// src/lib/ratings.ts (only `import type`, no '@/' imports: loaded directly by node --test)
export const MIN = 40, MAX = 99;
export function parseScore(v: unknown): number | undefined {            // '40'..'99' only, ASCII digits
  if (typeof v !== 'string' || !/^[0-9]{2}$/.test(v)) return undefined;
  const n = Number(v); return n >= MIN && n <= MAX ? n : undefined;
}
export function overall(avgs: number[]): number | null {               // D-02
  return avgs.length ? Math.round(avgs.reduce((s, n) => s + n, 0) / avgs.length) : null;
}
export const fmt = (n: number | null) => (n == null ? '-' : String(Math.round(n)));
```
- Compute the overall from the **unrounded** `avg_score` (the new function returns `avg(score)` without rounding; probe P2 shows `69.5000000000000000`). Round once, at display. `Math.round` and Postgres `round(numeric)` agree for positive halves (69.5 → 70; probe P2b `round(avg_score) = 70`).
- `avg_score` is `numeric`. Keep the existing `Number(a.avg_score)` conversion (`src/app/times/[id]/page.tsx:38`), which works whether PostgREST sends a JSON number or a string.
- `buildSheet(skills, selfRows, avgRows, userId)` → `[{ key, label, short, self: number|null, avg: number|null, votes: number }]` in skill `sort` order. Unit-test it with 0, partial and full data.

### Anti-Patterns to Avoid
- **Narrowing the `peer_ratings` select policy while keeping the `security_invoker` aggregate view over the table.** The averages silently become "average of my own votes".
- **A view without `security_invoker`** to bypass RLS: linter ERROR 0010, and it is easy to forget the membership filter.
- **Column-level UPDATE grants on `peer_ratings`/`self_ratings`:** they break PostgREST upsert (probe G1).
- **Uncontrolled range inputs with `defaultValue`:** React 19 resets uncontrolled fields after a successful form action, and the `?jogador=` switch keeps stale DOM values [ASSUMED: react.dev `<form>` docs]. Use controlled state plus `key`.
- **Trusting `isOwner`/membership computed in the page** inside actions. Re-authenticate with `getUser()` and let RLS decide (phase-2 pattern).
- **Echoing `error.message`:** it leaks table and constraint names, in Portuguese on the probe and English on hosted. Map `error.code` to fixed pt-BR strings with a `Map` (as `lineupError` does) [VERIFIED: src/lib/lineup.ts:47-56].
- **Embedding `profiles` from `team_members` without naming the FK:** PGRST201 since phase 2. Always `profiles!team_members_user_id_fkey(name, avatar_url)` [VERIFIED: src/app/times/[id]/page.tsx:28].

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Hiding individual ratings | App-side filtering of `peer_ratings` rows | RLS select `rater_id = auth.uid()` + definer aggregate | Any JWT holder can call PostgREST directly |
| "Only teammates / only team-sport skills" | JS checks in the action | RLS `with check` (insert **and** update) | Same reason. Verified U3–U9c. |
| Slider widget | Custom div/drag slider or a library | `<input type="range">` | Keyboard and screen-reader support come for free. D-04 forbids dependencies. |
| Upsert | select-then-insert/update | `.upsert(rows, { onConflict })` (INSERT … ON CONFLICT) | Race-free, one round trip |
| Converting old 1–10 data | App script | `update … set score = 40 + round((score - 1) * 59 / 9.0)` inside the migration | One transaction with the check swap |

**Key insight:** Anonymity, scope and range are all DB rules and are proven on a real Postgres. The app only parses the form, maps error codes and rounds numbers.

## Runtime State Inventory

Not a rename phase, but the migration **rewrites stored data**:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | `self_ratings.score` / `peer_ratings.score` rows on the 1–10 scale, if any (no UI ever wrote them; the user should run the pre-flight count) | Data migration inside the new migration: drop the check, convert, re-add the check (probe M1/M2: 1→40, 5→66, 6→73, 8→86, 10→99). Any `peer_ratings` row whose skill does not belong to its team's sport is deleted (0 expected). |
| Live service config | Supabase linter will list one more 0029 WARN (`team_skill_stats`) | None (intentional). Document it in the migration comment. |
| OS-registered state | None. Verified: this is a hosted web app with no OS registrations in the repo. | — |
| Secrets/env vars | None. No env names change. | — |
| Build artifacts | PostgREST schema cache (a new view definition and function) | The migration ends with `notify pgrst, 'reload schema';` (phase-2 pattern) |

## Common Pitfalls

### Pitfall 1: The old check blocks the conversion
**What goes wrong:** `update … set score = 40 + …` fails with `23514` if the old `between 1 and 10` check is still there.
**How to avoid:** Use this order: drop the check, update, add the new check. The constraint names are `self_ratings_score_check` and `peer_ratings_score_check` [VERIFIED: probe S0 on the repo's init.sql: `{"t":"self_ratings","conname":"self_ratings_score_check",…},{"t":"peer_ratings","conname":"peer_ratings_check","def":"CHECK ((rater_id <> rated_id))"},{"t":"peer_ratings","conname":"peer_ratings_score_check",…}`]. Do **not** drop `peer_ratings_check` (the no-self-rating rule). The pre-flight SQL should list the names on hosted before applying.
**Warning sign:** the migration aborts at the `update`.

### Pitfall 2: Integer division in the conversion formula
`(score - 1) * 59 / 9` on `smallint` is integer division (truncation). Use `9.0`, which gives numeric, so `round()` rounds half away from zero. Verified: 1→40, 5→66, 10→99.

### Pitfall 3: Anonymity can still be broken by arithmetic (HAB-06 is deferred)
**What goes wrong:** With `votes = 2`, a rater who knows their own score can compute the other rater's exact score (`2·avg − mine`). With `votes = 1`, the rated player sees that one score. The UI-SPEC's "Média time" next to "Sua nota" on `/avaliar` makes this easy.
**Why:** No query returns another person's row (D-01 is satisfied literally), but averages over tiny samples leak by inference.
**How to avoid:** This is exactly HAB-06 (minimum votes), which the user deferred to v2. **Flag it to the user.** The planner must not silently add a threshold.

### Pitfall 4: Stale slider state across colleagues
See Pattern 4. Without `key={teamId:ratedId}`, switching `?jogador=` reuses the component state.

### Pitfall 5: The self-ratings "Não sei" deletes another sport's rows
If the action computes `clear` as "all skills minus submitted", it deletes self-ratings of sports not shown in that form. Always compute `clear` from the skills of the **sport of this form** (hidden `sport` field, re-validated against `skills`).

### Pitfall 6: `updated_at` never changes on edits
`default now()` applies only on insert. An upsert's `DO UPDATE` keeps the old value unless the payload includes `updated_at`. Nothing reads it in v1, but send it anyway (Pattern 3).

### Pitfall 7: Error codes to map
| SQLSTATE | When | pt-BR message (suggested) |
|----------|------|---------------------------|
| `42501` | RLS: not a teammate, wrong sport, spoofed rater, or anon | "Você não pode avaliar esse jogador neste time." |
| `23514` | score outside 40–99 (`*_score_check`) or self-rating (`peer_ratings_check`) | "As notas vão de 40 a 99." |
| `23503` | FK: skill or team does not exist, or the player left in a race (composite FK) | "Esse jogador não está mais no time. A lista foi atualizada." |
| other/undefined | network, 5xx | generic "Não foi possível salvar…" |

Branch on `error.code`, never on the message. Probe messages were in Portuguese; hosted returns English.

### Pitfall 8: The ficha for members needs a client island
`RosterPanel` is a Server Component when `onSelect` is absent. Selecting needs a client wrapper (`TeamRoster`) that holds `selectedId` and renders `PlayerSheet`. Pass `sheets` as plain serializable props (a `Record<userId, SheetRow[]>`), not functions or Maps.

### Pitfall 9: Places still printing one decimal
`src/components/RosterPanel.tsx:36` `p.overall?.toFixed(1)`, `src/app/times/[id]/page.tsx:62` `teamAvg?.toFixed(1)`, and `:125` `myAvg?.toFixed(1)` [VERIFIED: files read this session]. Replace them with the integer formatter. Also update `docs/DESIGN.md:26` ("Notas com uma casa decimal (`8.4`, escala 1–10)"), `.planning/PROJECT.md:61` (Key Decision "Notas de 1 a 10…"), and `.planning/REQUIREMENTS.md` HAB-01/02/05.

### Pitfall 10: `BottomNav` `current` type
`type Props = { current: 'campinho' | 'times' | 'perfil'; … }` [VERIFIED: src/components/BottomNav.tsx:5]. Add `'avaliar'`. Replace the `<span aria-disabled="true">… <span className="label soon">em breve</span></span>` block with a `Link href="/avaliar"` carrying `{...cur('avaliar')}`.

## Code Examples

### Migration (verified end-to-end on PG 16.14 after init + perfil + escalacao; storage statements stripped for the probe only)
```sql
-- supabase/migrations/20261212000000_habilidades.sql
begin;

-- 1. Esportes
create table public.sports (
  key    text primary key check (key ~ '^[a-z][a-z0-9_]{1,29}$'),
  label  text not null check (char_length(label) between 2 and 40),
  sort   smallint not null default 0
);
insert into public.sports (key, label, sort) values ('futsal', 'Futsal', 1);
alter table public.sports enable row level security;
create policy "esportes públicos" on public.sports for select to authenticated using (true);
grant select on public.sports to authenticated;   -- explicit (A1); harmless if default privileges already cover it

alter table public.skills add column sport text not null default 'futsal' references public.sports;
alter table public.skills alter column sport drop default;
alter table public.skills add column short text check (short ~ '^[A-Z]{2,4}$');
update public.skills s set short = v.short
  from (values ('chute','CHU'), ('passe','PAS'), ('drible','DRI'), ('marcacao','MAR'),
               ('velocidade','VEL'), ('fisico','FIS'), ('goleiro','GOL')) as v(key, short)
 where s.key = v.key;

alter table public.teams add column sport text not null default 'futsal' references public.sports;
revoke update on public.teams from anon, authenticated;
grant update (name) on public.teams to authenticated;

-- 2. Escala 40-99
alter table public.self_ratings drop constraint self_ratings_score_check;
alter table public.peer_ratings drop constraint peer_ratings_score_check;
update public.self_ratings set score = 40 + round((score - 1) * 59 / 9.0);
update public.peer_ratings set score = 40 + round((score - 1) * 59 / 9.0);
alter table public.self_ratings add constraint self_ratings_score_check check (score between 40 and 99);
alter table public.peer_ratings add constraint peer_ratings_score_check check (score between 40 and 99);

delete from public.peer_ratings r
 where not exists (select 1 from public.teams t join public.skills k on k.sport = t.sport
                    where t.id = r.team_id and k.key = r.skill);

-- 3. Notas anônimas
drop policy "notas visíveis ao time" on public.peer_ratings;
create policy "vejo as notas que dei" on public.peer_ratings for select to authenticated
  using (rater_id = auth.uid());

drop policy "avalia colega do time" on public.peer_ratings;
create policy "avalia colega do time" on public.peer_ratings for insert to authenticated
  with check (
    rater_id = auth.uid()
    and public.is_team_member(peer_ratings.team_id)
    and exists (select 1 from public.team_members m
                 where m.team_id = peer_ratings.team_id and m.user_id = peer_ratings.rated_id)
    and exists (select 1 from public.teams t join public.skills k on k.sport = t.sport
                 where t.id = peer_ratings.team_id and k.key = peer_ratings.skill)
  );

drop policy "edita a própria nota" on public.peer_ratings;
create policy "edita a própria nota" on public.peer_ratings for update to authenticated
  using (rater_id = auth.uid())
  with check ( /* same expression as the insert policy */ );

drop view public.team_skill_averages;
create function public.team_skill_stats()
returns table (team_id uuid, user_id uuid, skill text, avg_score numeric, votes int)
language sql stable security definer set search_path = '' as $$
  select r.team_id, r.rated_id, r.skill, avg(r.score), count(*)::int
    from public.peer_ratings r
   where exists (select 1 from public.team_members m
                  where m.team_id = r.team_id and m.user_id = auth.uid())
   group by r.team_id, r.rated_id, r.skill;
$$;
revoke execute on function public.team_skill_stats() from public, anon;
grant execute on function public.team_skill_stats() to authenticated;

create view public.team_skill_averages with (security_invoker = true) as
  select team_id, user_id, skill, avg_score, votes from public.team_skill_stats();
revoke all on public.team_skill_averages from anon, authenticated;
grant select on public.team_skill_averages to authenticated;

commit;
notify pgrst, 'reload schema';
```
(The probe ran the update policy with the full expression written out. Copy the insert `with check` verbatim; the comment placeholder above is only for brevity. Policy names being dropped are verbatim from `init.sql:166,167,170` [VERIFIED: supabase/migrations/20261209000000_init.sql:166-171]: `"notas visíveis ao time"`, `"avalia colega do time"`, `"edita a própria nota"`. The view name and columns come from `init.sql:129-132`: `create view public.team_skill_averages with (security_invoker = true) as select team_id, rated_id as user_id, skill, round(avg(score)::numeric, 1) as avg_score, count(*)::int as votes`.)

The skill keys in the `short` seed are verbatim from `init.sql:105-108`: `('chute', 'Chute', 1), ('passe', 'Passe', 2), ('drible', 'Drible', 3), ('marcacao', 'Marcação', 4), ('velocidade', 'Velocidade', 5), ('fisico', 'Físico', 6), ('goleiro', 'Goleiro', 7)` [VERIFIED: supabase/migrations/20261209000000_init.sql:105-108].

### Team page queries (shape)
```ts
const [{ data: team }, …, { data: avgs }] = await Promise.all([
  supabase.from('teams').select('id, name, owner_id, sport').eq('id', id).maybeSingle(),
  …,
  supabase.from('team_skill_averages').select('user_id, skill, avg_score, votes').eq('team_id', id),
]);
// second round (needs team.sport and member ids):
supabase.from('skills').select('key, label, short, sort').eq('sport', team.sport).order('sort');
supabase.from('self_ratings').select('user_id, skill, score').in('user_id', memberIds);
```

### `/avaliar` default team
Reuse the `BottomNav` logic: read the `LAST_TEAM_COOKIE` (`'fs_last_team'` [VERIFIED: src/lib/nav.ts:2]), accept it only if it is in `teams.select('id, name, sport')`, else use the first team. `?time=` overrides it, but is also accepted only when it is in the list. `?jogador=` is accepted only when it is in the team's member list and is not the user.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Default (definer) views to bypass RLS | `security_invoker` views; definer logic moved into functions | PG15 added `security_invoker`; Supabase lint 0010 is ERROR | Our view stays lint-clean |
| `redirect('?ok=')` after form actions | `useActionState` returning `{ ok, error }` | React 19 / Next 15+ | Keeps slider state on error (UI-SPEC) |
| Ratings on 1–10 with one decimal | Integer 40–99, integer averages | D-00/D-02 | Update DESIGN.md, PROJECT.md and REQUIREMENTS.md |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Hosted Supabase gives new `public` tables and views default grants to `anon`/`authenticated` (the probe emulated this with `alter default privileges`) | Migration (`sports`, view grants) | Low. The migration grants and revokes explicitly. If defaults are absent, `sports` would need `grant select on public.sports to authenticated`. **Add that grant explicitly to be safe.** |
| A2 | PostgREST merge-duplicates generates `DO UPDATE SET` for every payload column | Alternatives (column grants rejected) | Low. It only matters for the rejected alternative. |
| A3 | PostgREST returns `numeric` as a JSON number (the app wraps it in `Number()` anyway) | Pattern 5 | None in practice |
| A4 | The hosted `postgres` role owns the tables, so the definer function bypasses RLS (same as the existing `is_team_member`) | Pattern 1 | Low. The existing helpers already depend on it. Verify with SQL §3 (aggregates visible to a member). |
| A5 | React 19 resets uncontrolled form fields after a successful action; React `onChange` on range fires continuously | Pattern 4 | Low. The recommended controlled + key design works either way. |
| A6 | Range keyboard steps (PageUp/PageDown) are browser-defined | Pattern 4 | UX only |
| A7 | Hosted Supabase Postgres (15/17) behaves like the 16.14 probe for RLS on ON CONFLICT, security definer, security_invoker views and FK checks | All SQL | Low. These are core, documented behaviors. |
| A8 | The coordinator's sport scope will be confirmed by the user | Pattern 2, migration §1 | Medium. If rejected, drop migration part 1 and the sport `exists` clauses. Nothing else depends on them. |

## Open Questions

1. **Inference leak with few votes (Pitfall 3).**
   - What we know: D-01 is met literally, but with 1–2 votes an individual score can be deduced.
   - What's unclear: whether the user accepts this until HAB-06 (v2).
   - Recommendation: ship as decided and mention it in the phase summary or UAT. Do not add a threshold without the user.
2. **Should `self_ratings` stay readable by every logged-in user?**
   - What we know: the policy is `using (true)` [VERIFIED: init.sql:162]. Probe `A5 E lê autoavaliações de todos -> rowCount=3` (E has no team).
   - Recommendation: leave it (it is low-sensitivity, and teammates need it for the ficha and "Auto dele"). An optional hardening, "self or shares a team", is one policy; raise it with the user only if they care.
3. **Grant on `sports` for hosted (A1).** Recommendation: add `grant select on public.sports to authenticated;` explicitly. It is harmless if redundant.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | tests, build | ✓ | 24.18.1 | — |
| npm | scripts | ✓ | 11.16.0 | — |
| Supabase hosted + SQL Editor | applying the migration, DB checks | ✓ (user applies manually) | — | — |
| Local Postgres / Supabase CLI / Docker | automated DB tests | ✗ in this project | — | Copy-paste verification SQL (`03-verify.sql`), as in phase 2. The research probe used another project's portable PG 16.14 binaries, read-only, in a scratch cluster. That is **not** a project dependency. |

**Missing dependencies with no fallback:** none.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Node built-in `node:test` + `node:assert/strict`, with TS type stripping on Node 24 |
| Config file | none. `tests/*.test.mjs` import `../src/lib/*.ts`. The tested module must have no `@/` imports, no enums, and only `import type`. |
| Quick run command | `npm test` |
| Full suite command | `npm test && npm run typecheck && npm run build` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| HAB-01/02 | `parseScore`: '40','99' ok; '39','100','4','','7a',' 50','50.5', non-string → undefined | unit | `node --test tests/ratings.test.mjs` | ❌ Wave 0 |
| HAB-01/02 | `parseRatings(form, keys)`: scored vs cleared split; unknown keys ignored; any invalid score → null; `__proto__` key ignored | unit | same | ❌ Wave 0 |
| HAB-04 | `buildSheet`: order by sort; self/avg/votes null and 0 when missing; avg rounding | unit | same | ❌ Wave 0 |
| HAB-05 | `overall([])` → null; `overall([69.5])` → 70; `overall([80, 81])` → 81 (80.5 rounds up); `fmt(null)` → '-' | unit | same | ❌ Wave 0 |
| all | `ratingError(code)` maps 42501/23514/23503, generic fallback, `'__proto__'` → generic | unit | same | ❌ Wave 0 |
| HAB-03 | RLS: self-rating 23514; outsider/wrong-sport/spoofed 42501; update with check | manual SQL | `03-verify.sql` §4 | ❌ Wave 0 |
| D-01 | Member reads only own `peer_ratings`; aggregates only for own teams; anon denied | manual SQL | `03-verify.sql` §3 | ❌ Wave 0 |
| D-00 | Checks are 40–99; old data converted | manual SQL | `03-verify.sql` §1–2 | ❌ Wave 0 |
| HAB-01..05 | `/perfil` save + "Não sei"; `/avaliar` pending→Nota NN, edit later; ficha (owner and member); integer overall | manual UAT | phone + keyboard pass | — |
| all | types + build | static | `npm run typecheck && npm run build` | ✅ |

### Sampling Rate
- **Per task commit:** `npm test && npm run typecheck`
- **Per wave merge:** `npm test && npm run typecheck && npm run build`
- **Phase gate:** the full suite green, the migration applied, every block of `03-verify.sql` matching its expected result, and UAT, all before `/gsd-verify-work`.

### Verification SQL (`03-verify.sql`; one block at a time; writes inside `begin … rollback`; impersonation as in phase 2)
1. **Pre-flight (before):** `select conrelid::regclass, conname, pg_get_constraintdef(oid) from pg_constraint where conrelid in ('public.self_ratings'::regclass,'public.peer_ratings'::regclass) and contype='c';` → expect `self_ratings_score_check`, `peer_ratings_score_check`, `peer_ratings_check`. Also `select count(*) from public.self_ratings; select count(*) from public.peer_ratings;` (rows that will be converted).
2. **Structure (after):** both score checks are `>= 40 AND <= 99`; `select reloptions from pg_class where oid='public.team_skill_averages'::regclass` → `{security_invoker=true}`; `select prosecdef from pg_proc where oid='public.team_skill_stats()'::regprocedure` → `true`; `has_function_privilege('anon','public.team_skill_stats()','execute')` → false; `select polname from pg_policy where polrelid='public.peer_ratings'::regclass` → includes "vejo as notas que dei" and **not** "notas visíveis ao time"; `select sport, count(*) from public.skills group by 1` → futsal 7; `select distinct sport from public.teams` → futsal.
3. **Anonymity (impersonate a member, `set local role authenticated; select set_config('request.jwt.claims', json_build_object('sub','<MEMBER>','role','authenticated')::text, true);`):** `select distinct rater_id from public.peer_ratings` → only `<MEMBER>` or no rows; `select * from public.team_skill_averages where team_id='<TEAM>'` → aggregate rows only. Impersonating a user outside the team returns 0 rows.
4. **Rules (impersonated, each in its own `begin … rollback`):** insert rating self → `23514`; rating score 39 → `23514`; rating a non-member → `42501`; `update public.peer_ratings set rater_id='<OTHER>' where rater_id='<MEMBER>'` → `42501`; as the owner `update public.teams set sport='futsal' where id='<TEAM>'` → `42501 permission denied`.

### Wave 0 Gaps
- [ ] `src/lib/ratings.ts`: pure module (parseScore, parseRatings, overall, fmt, buildSheet, ratingError)
- [ ] `tests/ratings.test.mjs`
- [ ] `.planning/phases/03-habilidades/03-verify.sql`

## Security Domain

### Applicable ASVS Categories (Level 1)
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes (indirect) | `supabase.auth.getUser()` at the start of every action; Supabase Auth unchanged |
| V3 Session Management | no change | `@supabase/ssr` + proxy |
| V4 Access Control | **yes, core** | Select policy `rater_id = auth.uid()`; definer aggregate filtered by membership; insert/update `with check` (rater, membership, team sport); `teams` UPDATE only on `name`; `sports` read-only; EXECUTE revoked from anon |
| V5 Input Validation | yes | `parseScore`/`parseRatings` against the allowed skill list, `isUuid`; DB checks 40–99 and `rater_id <> rated_id` |
| V6 Cryptography | no | — |
| V7 Error Handling | yes | SQLSTATE mapped through a `Map` to fixed pt-BR strings; never echo `error.message` |
| V8 Data Protection | yes | No query returns another user's individual peer score (verified P1–P5). Inference with few votes is a known, deferred limitation (Pitfall 3). |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Member reads raw ratings via PostgREST (`/peer_ratings?select=*`) | Information disclosure | Select policy `rater_id = auth.uid()` (P1, S0b before vs. after) |
| Member calls `/rpc/team_skill_stats` for another team | Information disclosure | Function filters by `team_members(…, auth.uid())` (P3d → 0 rows) |
| Rating oneself or outsiders, spoofing `rater_id` | Tampering / EoP | Check + RLS (U2, U3, U4, U7, U8) |
| Moving one's rating to another team or player via UPDATE | Tampering | Update `with check` (U9b, U9c → 42501; U9 to another teammate is allowed and equivalent to re-rating) |
| Rating with a skill of another sport | Tampering | Sport `exists` clause (U6/U6b) |
| Owner changes the team sport to invalidate ratings | Tampering | Column grant `update (name)` (T1b) |
| Non-admin creates sports or skills | EoP | No insert policy (T2b/T2c) |
| Definer function hijack via `search_path` | EoP | `set search_path = ''` with fully qualified names |

## Sources

### Primary (HIGH confidence)
- Repo files read this session: `supabase/migrations/20261209000000_init.sql` (full), `20261210000000_perfil.sql`, `20261211000000_escalacao.sql`, `src/app/times/[id]/{page,LineupBoard,actions}.tsx|ts`, `src/components/{RosterPanel,BottomNav,TopBar,Pitch,SubmitButton}.tsx`, `src/app/perfil/{page.tsx,actions.ts}`, `src/app/times/actions.ts`, `src/lib/{lineup,types,nav}.ts`, `src/lib/supabase/proxy.ts`, `tests/lineup.test.mjs`, `package.json`, `docs/DESIGN.md`, `03-CONTEXT.md`, `03-UI-SPEC.md` (data scope and slider sections), `02-RESEARCH.md`, `02-verify.sql`.
- **Live probe:** PostgreSQL 16.14 in a scratch cluster with Supabase-like roles and `auth.uid()`. It applied the repo's init (no storage), perfil (no bucket update), escalacao, and the draft above. Every probe ID quoted (S0–S0b, M1–M7, P1–P5, U1–U13, A1–A6, T1a–T2c, G1–G2) is from that run. The cluster was stopped afterward.
- `node_modules/next/dist/docs/app/guides/forms.md` (useActionState, prevState). `node_modules/@supabase/postgrest-js/dist/index.d.mts` (upsert `onConflict`, `ignoreDuplicates`, `defaultToNull` semantics).

### Secondary (MEDIUM confidence)
- supabase.com/docs/guides/database/database-linter: lint 0010 (security definer view, ERROR, fix = `security_invoker`), lints 0028/0029 (security definer function executable, WARN).

### Tertiary (LOW confidence)
- PostgREST upsert SQL shape, React form reset and range keyboard details (Assumptions Log).

## Metadata

**Confidence breakdown:**
- Database design (anonymity, sport rule, scale migration, upsert under RLS): HIGH. Proven with positive and negative cases.
- Next/React form pattern: HIGH for APIs (installed docs), MEDIUM for UX details.
- Hosted Supabase specifics: MEDIUM (A1, A4, A7).

**Research date:** 2026-12-10
**Valid until:** 2027-01-09
