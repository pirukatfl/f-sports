# Phase 7: MVP da partida - Research

**Researched:** 2026-12-19
**Domain:** Postgres (Supabase) time-windowed voting with RLS and definer functions, settled on read with no scheduler; Next.js 16 App Router UI; CSS-only celebration motion inside the phase 6 motion kit
**Confidence:** HIGH for the database design (a prototype migration ran on a throwaway local PostgreSQL 16.14 with all 17 repo migrations applied); HIGH for codebase integration points (files read this session); MEDIUM for the visual/motion part (rules and tests read, nothing rendered)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

### Janela da votação
- **D-01:** A votação abre sozinha no horário do jogo (`starts_at`, quando o jogo entra na fase "começou"), sem depender
  de ninguém encerrar.
- **D-02:** Fecha no fim do dia do jogo, 23:59 no horário de Brasília (`America/Sao_Paulo`), como o sorteio
  (`team_draws.game_day`). Depois disso, nada é gravado e o resultado é revelado.
- **D-03:** Jogo cancelado não tem votação nem MVP.
- **D-04:** O jogo semanal (`roll_team_games`) fecha o jogo e abre o da semana seguinte, mas a votação e o MVP continuam
  presos ao jogo da data em que ele aconteceu. A virada do jogo semanal não pode apagar votos nem esconder o resultado.
  — **Reversibility:** one-way — os votos ficam numa tabela nova ligada a `team_games`, e mudar a chave depois pede uma
  migration com cópia de dados.

### Quem vota e em quem
- **D-05:** Vota e recebe voto só quem estava confirmado com vaga (linha ou gol) no jogo: quem está em `game_queue` com
  vaga, fora da lista de espera e de quem não respondeu. Vale a lista no momento do voto. O dono e os administradores do
  time podem corrigir a presença até 12 horas depois (regra que já existe em `set_game_presence`), e o MVP usa a lista
  quando a votação fecha.
- **D-06:** Ninguém vota em si mesmo. Cada um tem um voto por partida e pode trocar enquanto a votação está aberta.
- **D-07:** Empate: todos os empatados são MVP. Sem nenhum voto, a partida fica sem MVP.
- **D-08:** Durante a votação, cada um vê só o próprio voto e quantos já votaram ("5 de 10 votaram"). O MVP é revelado
  quando fecha, com confetes.
- **D-09:** Voto secreto para o time: ninguém do time vê em quem cada um votou, nem o dono nem os administradores do time.
  Só o admin do app vê quem votou em quem e pode apagar um voto (mesmo padrão de `admin_player_ratings` e
  `admin_delete_ratings`).
- **D-10:** Tudo segue o CLAUDE.md: RLS e a policy restritiva "conta bloqueada" na mesma migration, funções
  `security definer` com `active_uid()`, `is_team_member()` e `is_admin()`, sem execute para `public` e `anon`. A ordem
  das travas é esporte, time, jogo, elenco. As Server Actions perguntam `is_blocked` antes (`src/lib/blocked.ts`).

### Onde o MVP aparece
- **D-11:** Na aba Jogo do time:
  - Enquanto a votação está aberta, o card de voto: escolher um dos confirmados (foto e nome), mais a contagem de quem já
    votou.
  - Depois de fechar, o card "MVP da partida" com foto, coroa e confetes.
  - Abaixo, a lista "MVPs das partidas" (histórico com data e foto, mais recentes primeiro).
- **D-12:** No topo da página do time, enquanto a votação está aberta e a pessoa (confirmada com vaga) ainda não votou,
  aparece o aviso "Vote no MVP", que leva à aba Jogo. Nada aparece em `/times` ("Seus times").
- **D-13:** No perfil do jogador aparece a contagem ("3× MVP", "1× MVP do mês") e as partidas em que ele foi MVP.
- **D-14:** O MVP da última partida usa uma coroa pequena no campinho e no elenco até o próximo jogo acontecer (até o
  `starts_at` do jogo seguinte do time).

### MVP do mês (pedido no meio da discussão)
- **D-15:** O MVP do mês é quem teve mais coroas de partida no mês (mês de Brasília, pela data do jogo).
  - Empate: desempata a soma dos votos recebidos no mês.
  - Se ainda empatar, todos são MVP do mês.
  - Mês sem nenhuma coroa: sem MVP do mês.
  - É automático, sem votação própria.
- **D-16:** É revelado no dia 1º do mês seguinte, com confetes, no topo do histórico de MVPs da aba Jogo durante o mês, e
  conta no perfil ("2× MVP do mês"). A coroa do MVP do mês é maior que a da partida. Não há placar parcial durante o mês.

### Coroa e confetes
- **D-17:** Arte própria, sem copiar sprites de jogos (regra do CLAUDE.md):
  - A coroa é um SVG em blocos de pixel 16-bit, dourada com contorno escuro, inclinada cerca de 15° para a direita e
    encaixada no topo da foto de perfil (`Avatar`).
  - Sem sombra, brilho ou blur (DESIGN.md).
- **D-18:** Os confetes caem por cerca de 2 s quando o card do MVP aparece. Depois param, e alguns ficam parados ao redor
  da foto.
  - Só CSS, sem biblioteca, com os tokens do bloco "Movimento" de `globals.css`.
  - Ficam dentro de `prefers-reduced-motion: no-preference`; com "reduzir movimento", aparecem só os confetes parados.
  - Isso vira um segundo momento autoral do app (além do sorteio). O brief `.impeccable/surfaces/app.md` e a regra de
    movimento do CLAUDE.md precisam registrar isso, e `tests/motion-css.test.mjs` tem de continuar passando.

### Admin
- **D-19:** No `/admin/times/[id]`:
  - Uma aba (ou seção da aba Jogo) mostra a votação de cada partida: os votos com quem votou em quem, o MVP e o MVP do
    mês.
  - O admin pode apagar um voto.
  - O MVP não é definido à mão (a regra é só por voto).

### Claude's Discretion
- O modelo de dados é de quem planeja:
  - tabela de votos por jogo;
  - MVP calculado por função ou guardado ao fechar (não há agendador: o app calcula ao ler, como `rollGames`);
  - função de leitura do resultado e do histórico.
- Textos exatos da UI, sempre em pt-BR.
- Quantos itens o histórico mostra e se pagina.
- Desenho exato dos pixels da coroa e das cores dos confetes: cores do time, acento e dourado, dentro dos tokens.

### Deferred Ideas (OUT OF SCOPE)
- Mini coroa do último MVP em "Seus times" (`/times`): oferecida e não escolhida.
- O dono escolher o MVP em caso de empate ou sem votos: não escolhido (ficou empate = todos e sem voto = sem MVP).
</user_constraints>

<phase_requirements>
## Phase Requirements (proposed IDs; none exist yet in REQUIREMENTS.md)

The planner should add these to `.planning/REQUIREMENTS.md` (new section "MVP da partida") and to the traceability table.

| ID | Description (proposed, pt-BR like the rest of REQUIREMENTS.md) | Covers | Research Support |
|----|-------------|--------|------------------|
| MVP-01 | A votação do MVP abre no horário do jogo e fecha à meia-noite de Brasília do dia do jogo; jogo cancelado não tem votação; a virada do jogo semanal não apaga votos nem resultado | D-01..D-04 | `mvp_vote_end` / `mvp_phase` (Pattern 1), reset trigger, roll probe |
| MVP-02 | Só quem está confirmado com vaga vota e recebe voto; ninguém vota em si; um voto por partida, trocável enquanto aberta | D-05, D-06 | `vote_mvp` (Pattern 2), probe results |
| MVP-03 | Apuração ao fechar: mais votos é MVP, empate = todos, sem voto = sem MVP; a apuração usa a lista de quando a votação fecha e não muda depois | D-05, D-07 | Settle-on-read (Pattern 3), frozen `game_mvp_tally` |
| MVP-04 | Voto secreto: durante a votação cada um vê só o próprio voto e "X de Y votaram"; o resultado só aparece ao fechar; só o admin do app vê quem votou em quem | D-08, D-09 | RLS (Pattern 4), `team_mvp` read |
| MVP-05 | Aba Jogo: card de voto, card "MVP da partida" com foto, coroa e confetes, e histórico "MVPs das partidas" | D-11 | UI integration map |
| MVP-06 | Aviso "Vote no MVP" no topo da página do time para quem pode e ainda não votou | D-12 | `team_mvp.can_vote` + `my_vote` |
| MVP-07 | Perfil mostra "N× MVP", "N× MVP do mês" e as partidas em que a pessoa foi MVP | D-13 | `my_mvps()` read |
| MVP-08 | Coroa pequena no campinho e no elenco para o MVP da última partida até o próximo jogo começar | D-14 | `team_mvp` phase `closed` rule (Pattern 5) |
| MVP-09 | MVP do mês automático (mais coroas; desempate por votos; empate = todos; mês sem coroa = sem MVP), revelado no dia 1º, coroa maior | D-15, D-16 | `team_month_mvps` (probe) |
| MVP-10 | Coroa pixel 16-bit própria inclinada para a direita e confetes só em CSS, como segundo momento autoral, com caminho para movimento reduzido | D-17, D-18 | Motion section, test constraints |
| MVP-11 | No `/admin/times/[id]` o admin vê os votos com autor, o MVP e o MVP do mês de cada partida, e apaga um voto (o MVP é recalculado) | D-19 | `admin_team_mvp_votes`, `admin_delete_mvp_vote` |
| MVP-12 | Tudo com RLS, "conta bloqueada" e funções definer que conferem acesso com os helpers do banco | D-10 | Security Domain, verify block 1 |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- Economy: lean code, no new dependency without clear need; no Tailwind, UI kit, ORM, state library, animation library.
- Server Components and Server Actions by default; `'use client'` only for browser interaction (the vote card).
- Supabase: `@/lib/supabase/server` on the server, `@/lib/supabase/client` in the browser. Never service role.
- Authorization lives in the database (RLS). Every new table gets RLS + policies in the same migration.
- Every new table gets, in the same migration, the restrictive policy `"conta bloqueada"` `as restrictive for all to authenticated using ((select not public.is_blocked()))`.
- Every new `security definer` function decides access with `active_uid()`, `is_team_member()`, `is_team_manager()`, `is_team_owner()` or `is_admin()`, never only `auth.uid()`, and revokes execute from `public` and `anon`.
- Lock order in new functions: esporte, time, jogo, elenco.
- Schema changes only via a NEW migration in `supabase/migrations/` (never edit an applied one).
- Private routes are protected in `src/lib/supabase/proxy.ts` (list `PUBLIC`) — no new public route is needed in this phase.
- Visual: `docs/DESIGN.md` + prototypes; reuse existing classes and variables before creating new ones. Own art; no copied sprites.
- UI text in pt-BR. Admin panel texts in `src/lib/admin-text.ts`.
- Admin with full control: every new feature also appears in `/admin` (see, create, edit, deactivate/remove when it makes sense), in the same phase; admin permission from `is_admin()` + RLS.
- Server Actions ask `is_blocked` first (`src/lib/blocked.ts`) and send blocked accounts to `/bloqueado`.
- Motion (phase 6, mandatory): use the **impeccable** skill (context → `reference/animate.md` → `reference/craft-floor.md`) plus Emil Kowalski's skills (`animate`, `choreograph`, `review-animations` before commit). Surface brief in `.impeccable/surfaces/app.md`. Only tokens/classes of the "Movimento" block (`--ease-out`, `--ease-drawer`, `--ease-snap`, `--d-press`, `--d-state`, `--d-overlay`, `--d-moment`, `--d-stagger`); no loose curve or duration. Inviolable: content born visible; all animation inside `prefers-reduced-motion: no-preference`; only `transform`/`translate`/`scale`/`opacity`/`clip-path`; 500–800 ms per piece only in the authored moment; exit faster than entrance; flat (no shadow, glow or blur). Guard: `tests/motion-css.test.mjs` (`npm test`).
- Commands: `npm run dev` · `npm run build` · `npm run typecheck` · `npm test`.

## Summary

The whole phase hangs on one database decision: **votes are live, the result is frozen**. A new `game_mvp_votes` table keyed by `(game_id, voter_id)` holds the secret votes, referencing `team_games` (cascade only on team deletion) and `profiles` (not `team_members`). When a game's voting window closes (BRT midnight after `starts_at`), the first read by anyone in the team (or the admin) runs a VOLATILE `settle_team_mvps(team)` — the same "compute on read" pattern as `roll_team_games` — which snapshots the eligible list from `game_queue` and the per-player vote counts into `game_mvp_results` + `game_mvp_tally`. Freezing is not optional: `game_queue` is computed from the team's **current** formation and from `team_game_players`, which cascades away when a member leaves the team, so a compute-forever design would silently rewrite past MVPs months later.

The voting window must be computed from `starts_at` and the BRT calendar day, **not** from `game_phase` and **not** from `team_game_summary`: the weekly roll (`roll_team_games`) closes the game 12 h after it starts and opens next week's one, which for any game before 12:00 happens on the same day while voting is still open. The prototype run confirmed that a weekly game started 13 h earlier was rolled to `closed`, its vote survived, and the MVP read still pointed at it with phase `open`. The "MVP game" of a team is therefore "the latest non-cancelled game with `starts_at <= now()`", which also gives D-14's crown rule for free (crown while that game is `closed`; it disappears when the next game starts).

The UI is four small additions rather than more weight on the 533-line `GameBoard`: a client island for the vote, a server-rendered MVP card with a pixel-crown SVG and CSS confetti, a history list, and a crown overlay wired through the `Player` type into `Pitch` and `RosterPanel`. The confetti needs one new duration token (~1.8–2 s exceeds the 800 ms per-piece ceiling) and the rule text in CLAUDE.md/AGENTS.md/DESIGN.md/app.md must name the MVP reveal as the second authored moment.

**Primary recommendation:** Ship one migration `20261223000000_mvp_da_partida.sql` with `game_mvp_votes` / `game_mvp_results` / `game_mvp_tally`, `vote_mvp`, `settle_team_mvps` (volatile, called on read), `team_mvp`, `team_mvp_history`, `team_month_mvps`, `my_mvps`, `admin_team_mvp_votes`, `admin_delete_mvp_vote` and a reset trigger on cancel/reschedule; prove it on a throwaway local Postgres before the user applies it; then build the UI as separate components fed by `src/lib/mvp.ts` (pure) and `src/lib/mvp-write.ts` (server).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Voting window (opens at `starts_at`, closes BRT midnight) | Database | — | Time rules live in SQL today (`game_phase`, `draw_game_day`); the app never compares dates for permissions |
| Who may vote / be voted (confirmed with spot) | Database (`vote_mvp` + `game_queue`) | — | `game_queue` is the only source of "com vaga" and is not callable by `authenticated` |
| Vote secrecy | Database (RLS + definer reads) | — | D-09: even team managers must not see; only RLS can guarantee it |
| Settlement (freeze result) | Database (`settle_team_mvps`, volatile) | Frontend Server (calls it on read, like `rollGames`) | No scheduler exists; PostgREST runs STABLE RPCs read-only, so settling must be its own VOLATILE call |
| MVP of the month | Database (stable read over frozen tallies) | — | Pure aggregation over frozen data; ties via `rank()` |
| Vote card (choose, change, toast) | Browser (client island) | Frontend Server (Server Action) | Needs interaction; the action calls the RPC |
| MVP card, crown, confetti, history | Frontend Server (Server Components) | Browser (CSS animation only) | No hooks needed; CSS keyframes run on mount |
| "Vote no MVP" notice | Frontend Server | — | Derived from `team_mvp` row at render |
| Crown on pitch/roster | Frontend Server (data) | Browser (`LineupBoard` renders `Pitch` client-side) | `Player` gets an optional `crown` field that both paths pass through |
| Profile counts | Frontend Server | Database (`my_mvps`) | Own data via `active_uid()` |
| Admin votes view + delete | Frontend Server (`/admin/times/[id]`) | Database (`admin_*` functions) | Same split as `admin_player_ratings` / `admin_delete_ratings` |

## Standard Stack

No new packages. Everything uses what is installed:

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| next | ^16.5.1 | App Router pages, Server Actions | Project stack [VERIFIED: package.json] |
| react | ^19.3.1 | Client island for the vote | Project stack [VERIFIED: package.json] |
| @supabase/ssr / @supabase/supabase-js | ^0.12.7 / ^2.120.0 | `rpc()` calls | Project stack [VERIFIED: package.json] |
| PostgreSQL (Supabase) | 15+ (local proof ran on 16.14) | Tables, RLS, definer functions | Project stack [VERIFIED: local run `select version()` → "PostgreSQL 16.14"] |
| node:test | Node v24.18.1 | `tests/*.test.mjs` importing `../src/lib/*.ts` | 257 tests pass today [VERIFIED: `npm test` → "pass 257"] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Settle-on-read + frozen tally | Compute MVP on every read from `game_queue` | Rejected: `game_queue` depends on current formation (`game_spots`) and on `team_game_players`, which cascades when a member leaves → history changes retroactively |
| Settle-on-read | `pg_cron` job at 00:00 BRT | Not used anywhere in the project ("Nada de agendador"); adds an extension and a Supabase setting the user must enable. Keep as a deferred option |
| Separate VOLATILE settle RPC | Fold settle into the stable read | Impossible: PostgREST runs STABLE/IMMUTABLE RPCs in READ ONLY transactions [CITED: docs.postgrest.org/en/stable/references/transactions.html] |
| Confetti in CSS | canvas-confetti or similar | Forbidden by D-18 and CLAUDE.md (no animation library) |

**Installation:** none.

## Package Legitimacy Audit

No external packages are installed in this phase. **Packages removed due to [SLOP] verdict:** none. **Packages flagged as suspicious [SUS]:** none.

## Architecture Patterns

### System Architecture Diagram

```
                 ┌──────────────── page load: /times/[id] (any tab), /times/[id]/jogo → redirect, /perfil, /admin/times/[id] ────────────────┐
                 │                                                                                                                             │
  browser ──GET──▶ Server Component ──rpc──▶ roll_team_games(team)        (existing, volatile: weekly roll)                                      │
                 │                    └─rpc──▶ settle_team_mvps(team|null) (NEW, volatile: for each closed, unsettled game WITH votes:          │
                 │                    │                                      lock game → snapshot game_queue(wait=0) → results + tally)         │
                 │                    └─rpc──▶ team_mvp(team)              (NEW, stable: latest non-cancelled game with starts_at<=now:        │
                 │                    │                                      phase before/open/closed, eligible, voters, can_vote, my_vote,     │
                 │                    │                                      candidates (only open), mvps (only settled))                       │
                 │                    └─rpc──▶ team_mvp_history / team_month_mvps / my_mvps (NEW, stable, frozen data only)                  │
                 │                                                                                                                             │
                 │   render: notice "Vote no MVP" (top) ─ vote card (client island) ─ MVP card (crown + CSS confetti) ─ history ─ crowns   │
                 └─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘

  vote card ──Server Action (isBlockedNow → redirect /bloqueado)──▶ vote_mvp(game, voted|null)
                                                                      │ lock game FOR SHARE (waits for presence edits)
                                                                      │ window open? (else PT423 before / PT410 closed|cancelled)
                                                                      │ caller in game_queue wait=0? (else 42501)
                                                                      │ voted ≠ caller and in game_queue wait=0? (else 22023)
                                                                      └▶ upsert game_mvp_votes (game_id, voter_id)

  cancel_team_game / update_team_game(starts_at) ──▶ trigger team_games_reset_mvp ──▶ delete votes + results (D-03)
  roll_team_games ──▶ status 'closed' only ──▶ votes untouched (D-04)
  member leaves team ──▶ team_game_players cascade (eligibility gone if still unsettled) ── votes/tally untouched (FK to profiles)
  admin ──▶ admin_team_mvp_votes (who→whom) / admin_delete_mvp_vote (lock game, delete, re-tally if settled)
```

### Recommended Project Structure
```
supabase/migrations/20261223000000_mvp_da_partida.sql   # one transaction, preflight do-block, notify pgrst
.planning/phases/FS-07-mvp-da-partida/07-verify.sql     # block 0 preflight, block 1 (updated 04.3 block 1), scenario blocks with rollback
src/lib/mvp.ts                 # PURE: types, texts (pt-BR), mvpError(code), monthLabel, countText, confetti table
src/lib/mvp-write.ts           # server: readMvp(db, team) = settle + reads; writeVote(db, game, voted)
src/components/Crown.tsx       # pixel SVG (no hooks), sizes 'sm' | 'md' | 'lg' (month), aria-hidden
src/components/Crowned.tsx     # wrapper: <span class="crowned"> Avatar + Crown </span> (no hooks)
src/components/Confetti.tsx    # CSS-only pieces from a fixed table (no Math.random), aria-hidden
src/components/MvpVote.tsx     # 'use client' vote card (candidates, change, toast)
src/components/MvpCard.tsx     # result card (match and month), server component
src/components/MvpHistory.tsx  # list "MVPs das partidas" (.list), server component
src/app/times/[id]/actions.ts  # + voteMvp(teamId, gameId, votedId|null)
src/app/admin/times/[id]/MvpSection.tsx + actions.ts (deleteMvpVote)
tests/mvp.test.mjs             # pure lib tests; motion-css.test.mjs extended
```

### Pattern 1: Voting window in BRT, independent of `game_phase`

**What:** Two internal SQL helpers. `mvp_vote_end(starts_at)` = next BRT midnight after the game's BRT date; `mvp_phase(status, starts_at)` → `'none' | 'before' | 'open' | 'closed'`.
**Why not `game_phase`:** `game_phase` turns `'past'` at `starts_at + 12 hours` or when `status = 'closed'` [VERIFIED: supabase/migrations/20261215000000_jogo.sql:110-116, quoted: `select case when p_status = 'closed' or now() >= p_starts_at + interval '12 hours' then 'past' when p_status = 'cancelled' then 'cancelled' when now() >= p_starts_at then 'started' else 'open' end;`]. The app offers games from 06:00 to 23:30 [VERIFIED: src/lib/game.ts:255-263, `hourGroups()` "de 06:00 a 23:30"], so a 06:00 game is `'past'` (and gets rolled, if weekly) at 18:00 the same day, while D-02 keeps voting open until midnight. A `close_team_game` by a manager also makes it `'past'` immediately.
**Verified expression** (local Postgres 16.14): `((s at time zone 'America/Sao_Paulo')::date + 1)::timestamp at time zone 'America/Sao_Paulo'` gave `2027-01-21T03:00Z` (= 00:00 BRT) for both a 23:30 BRT and a 06:00 BRT game on 20/01, and a 21:00 BRT game on 31/01 (UTC 2027-02-01) has BRT month `2027-01` [VERIFIED: local probe p1].

```sql
-- Source: prototype run on local Postgres 16.14 (this session); same timezone idiom as draw_game_day (20261222000000_sorteio_do_jogo.sql:19-25)
create function public.mvp_vote_end(p_starts_at timestamptz) returns timestamptz
language sql immutable set search_path = '' as $$
  select ((p_starts_at at time zone 'America/Sao_Paulo')::date + 1)::timestamp at time zone 'America/Sao_Paulo';
$$;
revoke execute on function public.mvp_vote_end(timestamptz) from public, anon, authenticated;

create function public.mvp_phase(p_status text, p_starts_at timestamptz) returns text
language sql stable set search_path = '' as $$
  select case when p_status = 'cancelled' then 'none'
              when now() < p_starts_at then 'before'
              when now() < public.mvp_vote_end(p_starts_at) then 'open'
              else 'closed' end;
$$;
revoke execute on function public.mvp_phase(text, timestamptz) from public, anon, authenticated;
```
`team_games.status` values are `'open' | 'closed' | 'cancelled'` [VERIFIED: 20261215000000_jogo.sql:77, `check (status in ('open', 'closed', 'cancelled'))`]. Helpers without `security definer` are not checked by verify block 1 check 3 (it filters `prosecdef`) and must never be used inside an RLS policy (execute revoked from `authenticated`).

### Pattern 2: `vote_mvp` — eligibility at vote time, upsert, lock the game FOR SHARE

```sql
-- Source: prototype (this session). Error codes reuse the game's meanings:
-- PT410 = game over/cancelled, PT423 = not yet (game's "started" code), 42501 = not allowed, 22023 = invalid value.
create function public.vote_mvp(p_game uuid, p_voted uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.active_uid();
  g public.team_games;
begin
  if me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  -- Ordem das travas: só o jogo. FOR SHARE espera uma presença sendo trocada agora (set_game_presence usa FOR UPDATE).
  select * into g from public.team_games where id = p_game for share;
  if g.id is null or not public.is_team_member(g.team_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  case public.mvp_phase(g.status, g.starts_at)
    when 'open' then null;
    when 'before' then raise exception 'vote_not_open' using errcode = 'PT423';
    else raise exception 'vote_closed' using errcode = 'PT410';
  end case;
  if not exists (select 1 from public.game_queue(p_game) q where q.user_id = me and q.wait = 0) then
    raise exception 'not_playing' using errcode = '42501';
  end if;
  if p_voted is null then  -- tirar o voto
    delete from public.game_mvp_votes where game_id = p_game and voter_id = me;
    return;
  end if;
  if p_voted = me or not exists (select 1 from public.game_queue(p_game) q where q.user_id = p_voted and q.wait = 0) then
    raise exception 'invalid_vote' using errcode = '22023';
  end if;
  insert into public.game_mvp_votes (game_id, team_id, voter_id, voted_id) values (p_game, g.team_id, me, p_voted)
  on conflict (game_id, voter_id) do update set voted_id = excluded.voted_id, updated_at = now();
end $$;
revoke execute on function public.vote_mvp(uuid, uuid) from public, anon;
grant execute on function public.vote_mvp(uuid, uuid) to authenticated;
```
`game_queue` returns `(user_id, answer, place, wait)` with `wait = 0` meaning "has a spot" and is not callable by `authenticated` directly [VERIFIED: 20261215000000_jogo.sql:131-141]. Existing codes in the same scopes: `PT410 game_over`, `PT423 game_started`, `42501 forbidden`, `22023 invalid_answer` [VERIFIED: 20261215000000_jogo.sql:185-186, 250-251, 253-254]. Probe results: self-vote → `22023 invalid_vote`; non-confirmed voter → `42501 not_playing`; non-confirmed target → `22023`; vote change → ok; blocked account → `42501 forbidden`; cancelled game → `PT410`; closed game → `PT410` [VERIFIED: local probe p3].

### Pattern 3: Settle on read (no scheduler), frozen snapshot

**What:** `settle_team_mvps(p_team default null)` loops games of the caller's teams (or `p_team` for the admin) where `status <> 'cancelled'`, `now() >= mvp_vote_end(starts_at)`, **at least one vote exists**, and no `game_mvp_results` row exists; for each it calls internal `settle_game_mvp(game)`, which locks the game row `FOR UPDATE`, re-checks, then inserts the snapshot. Same access shape as `roll_team_games` [VERIFIED: 20261220000000_jogo_semanal.sql:110-124, loop over `team_members ... active_uid()` union `p_team ... is_admin()`].

```sql
-- Source: prototype (this session)
create function public.settle_game_mvp(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.team_games;
begin
  select * into g from public.team_games where id = p_game for update;
  if g.id is null or public.mvp_phase(g.status, g.starts_at) <> 'closed'
     or exists (select 1 from public.game_mvp_results r where r.game_id = p_game) then
    return;
  end if;
  with q as (select x.user_id from public.game_queue(p_game) x where x.wait = 0),
       v as (select x.voter_id from public.game_mvp_votes x
              where x.game_id = p_game and x.voter_id in (select user_id from q) and x.voted_id in (select user_id from q))
  insert into public.game_mvp_results (game_id, team_id, game_day, eligible, voters)
    select g.id, g.team_id, (g.starts_at at time zone 'America/Sao_Paulo')::date, (select count(*) from q), (select count(*) from v);
  with q as (select x.user_id from public.game_queue(p_game) x where x.wait = 0)
  insert into public.game_mvp_tally (game_id, user_id, votes)
    select p_game, q.user_id,
           (select count(*) from public.game_mvp_votes v
             where v.game_id = p_game and v.voted_id = q.user_id and v.voter_id in (select user_id from q))
      from q;
end $$;
revoke execute on function public.settle_game_mvp(uuid) from public, anon, authenticated;
```
- The tally stores **every eligible player, including 0 votes**: it is the frozen eligibility list, so an admin vote deletion after close can re-tally without consulting the (drifting) live `game_queue`.
- Games with no vote at all are never settled and need no rows: they have no MVP by D-07 and cannot gain votes after close.
- App side, mirror `rollGames` [VERIFIED: src/lib/game-write.ts:19-25]: `await db.rpc('settle_team_mvps', teamId ? { p_team: teamId } : {})` before the MVP reads; ignore its error (an old database without the migration must not break the page).
- **Recommended belt:** `create or replace` `set_game_presence` (body of 20261217100000_admin.sql:562-605) adding one line after the game lock: if `now() >= mvp_vote_end(g.starts_at)` then `perform public.settle_game_mvp(p_game)`. This freezes the result before a manager's post-midnight presence correction (allowed until `starts_at + 12h`) can change it — exactly D-05's "o MVP usa a lista quando a votação fecha". Same lock (the game row), no new lock order.
- Probe: two closed games settled by a plain member (`n: 2`), a second call settled `0`; a tie (2 vs 2) produced both MVPs; after the MVP left the team their tally rows remained (`count 2`) [VERIFIED: local probe p3].

### Pattern 4: RLS for secrecy (D-08, D-09)

```sql
-- Source: prototype (this session); restrictive policy text from CLAUDE.md / 20261217100000_admin.sql:76-77
alter table public.game_mvp_votes enable row level security;    -- same for results, tally
create policy "vejo meu voto" on public.game_mvp_votes for select to authenticated
  using (voter_id = (select auth.uid()) or public.is_admin());
create policy "time e admin veem a apuração" on public.game_mvp_results for select to authenticated
  using (public.is_team_member(team_id) or public.is_admin());
create policy "admin vê a contagem" on public.game_mvp_tally for select to authenticated using (public.is_admin());
create policy "conta bloqueada" on public.game_mvp_votes as restrictive for all to authenticated
  using ((select not public.is_blocked()));        -- one per new table
revoke all on public.game_mvp_votes, public.game_mvp_results, public.game_mvp_tally from anon, authenticated;
grant select on public.game_mvp_votes, public.game_mvp_results, public.game_mvp_tally to authenticated;
```
- No insert/update/delete grant: only `vote_mvp`, settle and the admin delete write (definer).
- Use `(select auth.uid())` in the policy, not `active_uid()`: `active_uid()` has execute revoked from `authenticated` [VERIFIED: 20261217100000_admin.sql:51-61], and the restrictive policy already removes blocked accounts. Existing policies do the same (`user_id = auth.uid()` in "dono remove ou jogador sai", admin.sql:316-318).
- The Supabase default privileges grant everything on new tables and functions to `anon`/`authenticated` (the local stub reproduces it: `alter default privileges in schema public grant all on tables/functions to anon, authenticated` [VERIFIED: .planning/phases/FS-04.3-admin-completo/prova/stub.sql]); the explicit `revoke` lines are therefore mandatory.
- Probe: a member reading `game_mvp_votes` saw only their own row; reading `game_mvp_tally` returned nothing; the admin read all 3 votes; a blocked account got 0 rows from `team_mvp` [VERIFIED: local probe p3].

### Pattern 5: The "MVP game" and the crown rule

`team_mvp(p_team)` reads the latest game with `status <> 'cancelled' and starts_at <= now()`, **not** `team_game_summary` (which orders `(x.status = 'open') desc, x.created_at desc` and therefore returns next week's game right after the roll [VERIFIED: 20261220000000_jogo_semanal.sql:98-99]). Returned columns (prototype): `game_id, starts_at, phase, vote_end, eligible, voters, can_vote, my_vote, candidates uuid[] (only while open), mvps jsonb (only when settled)`.
- D-14 crown: show the small crown on `mvps` **when `phase = 'closed'`**. When the next game starts it becomes the MVP game (phase `open`) and the crown disappears; a cancelled next game is skipped, so the crown stays — matching "até o próximo jogo acontecer".
- Probe after a weekly roll: `team_mvp` still returned the rolled game with `phase 'open'` and its vote count intact [VERIFIED: local probe p3].
- Existing precedent for "the game just played" under the weekly roll: `playedId` lookup in the team page [VERIFIED: src/app/times/[id]/page.tsx:184-200].

### Pattern 6: MVP of the month from frozen data

```sql
-- Source: prototype (this session). rank() keeps ties ("todos são MVP do mês"); only closed months.
with c as (
  select date_trunc('month', r.game_day)::date as month, t.user_id, t.votes,
         (t.votes > 0 and t.votes = max(t.votes) over (partition by t.game_id)) as mvp
    from public.game_mvp_results r join public.game_mvp_tally t on t.game_id = r.game_id
   where r.team_id = p_team and (public.is_team_member(p_team) or public.is_admin())
     and r.game_day < date_trunc('month', now() at time zone 'America/Sao_Paulo')::date
), p as (
  select month, user_id, (count(*) filter (where mvp))::int as crowns, sum(votes)::int as votes from c group by month, user_id
)
select month, user_id, crowns, votes
  from (select p.*, rank() over (partition by month order by crowns desc, votes desc) as rk from p where crowns > 0) x
 where rk = 1 order by month desc, user_id;
```
Probe: two November games (a 2–2 tie, then a 2-vote win) → month MVP = the player with 2 crowns, 4 votes [VERIFIED: local probe p3]. "Votes received in the month" = sum of valid (frozen) votes in that team's settled games, including games where the player was not MVP.

### Remaining functions to write (shapes; not prototyped)
- `team_mvp_history(p_team uuid, p_limit int default 20, p_before date default null)` → `(game_id, starts_at, user_id, name, avatar_url, votes)` for settled games with MVP, newest first; join `profiles` so players who left the team still show name and photo.
- `my_mvps()` → `(kind 'partida'|'mes', team_id, team_name, game_id, day date)` for `active_uid()`, across all their teams (a definer function returns the team name even after the person left; decide in Open Question 3).
- `admin_team_mvp_votes(p_team uuid, p_limit int default 10)` → `(game_id, starts_at, phase, voter_id, voter_name, voted_id, voted_name, updated_at, counted boolean)`, `where public.is_admin()`.
- `admin_delete_mvp_vote(p_game uuid, p_voter uuid) returns int`: `is_admin()` → lock game `FOR UPDATE` → delete → if settled, `update game_mvp_tally set votes = (count of remaining votes from voters present in the tally)` and `update game_mvp_results set voters = ...`. Mirror `admin_delete_ratings` [VERIFIED: 20261217100000_admin.sql:419-429].
- Trigger `team_games_reset_mvp` `after update of status, starts_at on public.team_games`: when `new.status = 'cancelled'` or `starts_at` changed, delete that game's results and votes. Probe: cancel removed the votes (`count 0`) [VERIFIED: local probe p3].

### Anti-Patterns to Avoid
- **Computing the MVP forever from `game_queue`:** it reads the current formation (`game_spots`, 20261215000000_jogo.sql:119-129) and `team_game_players`, which has `foreign key (team_id, user_id) references public.team_members ... on delete cascade` [VERIFIED: 20261215000000_jogo.sql:95]. History would change when someone leaves or the formation changes.
- **Votes referencing `team_members`:** a member leaving would cascade-delete their votes, and would need a `lock_member_ratings`-style trigger to avoid 40P01 [VERIFIED: 20261219000000_ajustes_admin.sql:72-91]. Reference `profiles` instead; eligibility is checked through `game_queue`.
- **Using `team_game_summary` / `readGame`'s game for the vote card:** wrong game after the weekly roll (Pattern 5).
- **Settling inside a STABLE read:** fails under PostgREST (READ ONLY transaction) [CITED: docs.postgrest.org/en/stable/references/transactions.html].
- **Growing `GameBoard.tsx`** (533 lines, client) with MVP logic: keep MVP in its own components so the server-rendered card and history stay out of the client bundle.
- **`Math.random()` for confetti positions:** non-deterministic markup; use a fixed table in `src/lib/mvp.ts`.
- **Writing `transition:` or `animation:` anywhere in a `.tsx`, even in a comment:** the guard greps file text (Pitfall 6).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| "Confirmed with spot" | A new count of presences in the app | `game_queue(game)` `wait = 0` inside definer SQL | Only place with line/goal spots, waitlist and goalkeeper rules |
| Time zone math | JS `Date` comparisons for permissions | `mvp_vote_end` / `mvp_phase` in SQL | Same idiom as `draw_game_day`; the app never decides with the clock |
| Ties (match and month) | Custom loops | `max() over (partition by game)` and `rank()` | Ties fall out naturally ("todos são MVP") |
| Error texts | Showing DB messages | `mvpError(code)` map in `src/lib/mvp.ts`, like `gameError` (src/lib/game.ts:622-644) | "nunca devolve texto do banco" |
| Blocked accounts in actions | Ad-hoc checks | `signedIn()` in `src/app/times/[id]/actions.ts:16-23` (uses `isBlockedNow`) | Existing pattern |
| Confetti | JS physics / library | CSS keyframes with per-piece custom properties (`--i`, `--dx`, `--spin`) | D-18; same technique as `.pitch.enter .spot` with `--i` |
| Month label | `new Date('2026-11-01')` | Slice the `YYYY-MM-DD` string or `Intl` with `timeZone: 'UTC'` | `new Date('2026-11-01')` is UTC midnight = 31/10 in BRT |

**Key insight:** every hard part (eligibility, waitlist, goalkeeper spots, BRT day, ties) already has a database owner; the phase only adds a table, a snapshot and reads.

## Runtime State Inventory

Not a rename/refactor phase. One related runtime fact for the planner: the working tree has **uncommitted phase 6 changes** (D-12 "mais forte", D-13 "campinho em pé") in `src/app/globals.css`, `src/components/Pitch.tsx`, `CLAUDE.md`, `AGENTS.md`, `docs/DESIGN.md`, `.impeccable/surfaces/app.md` on branch `feat/06-movimento` [VERIFIED: `git diff --stat`, 10 files]. Phase 7 edits the same files (crown CSS, confetti token, rule text): commit or merge phase 6 first, then branch for phase 7.

## Common Pitfalls

### Pitfall 1: Weekly roll and early games
**What goes wrong:** vote card disappears or points at next week's game after the roll; or voting closes at the 12 h mark.
**Why:** `roll_team_games` acts when `game_phase = 'past'` (`starts_at + 12h`) and inserts next week's game [VERIFIED: 20261220000000_jogo_semanal.sql:126-143]; for games before 12:00 that is the same BRT day.
**How to avoid:** window from `mvp_vote_end`; MVP game = latest started non-cancelled (Pattern 5).
**Warning signs:** a test with a 09:00 weekly game where the card vanishes at 21:00.

### Pitfall 2: Retroactive history changes
**What goes wrong:** last month's MVP changes after someone leaves the team or the owner changes the formation.
**How to avoid:** frozen `game_mvp_tally`; history and month reads use only frozen tables.

### Pitfall 3: Presence edits after the close
**What goes wrong:** a manager fixes presence at 01:00 for a 20:00 game (allowed until 08:00: `set_game_presence` accepts managers while `game_phase` is `'started'` [VERIFIED: 20261217100000_admin.sql:575-581]) and the unsettled result shifts.
**How to avoid:** settle-on-read already runs when the manager opens the page; add the settle line in `set_game_presence` (Pattern 3) for an exact D-05.
**Accepted edge (document it):** a member removed from the team between midnight and the first read of anyone in the team drops out of that game's eligibility.

### Pitfall 4: Cancel or reschedule after votes
**What goes wrong:** a 10:00 game gets votes, then is cancelled at 15:00 (cancel is allowed while `game_phase` is `'open'`/`'started'` via `lock_managed_game` [VERIFIED: 20261217100000_admin.sql:547-559]); or a 20:00 game is cancelled at 07:00 next day **after** being settled → MVP of a cancelled game.
**How to avoid:** `team_games_reset_mvp` trigger deletes votes and results on `status → cancelled` or `starts_at` change. `cancel_team_game` already deletes presence (20261215000000_jogo.sql:209-215).

### Pitfall 5: Very short windows
**What goes wrong:** a 23:30 game has a 30-minute vote; the notice/card must show the deadline.
**How to avoid:** show `vote_end` as "Votação até 23:59" / "fecha à meia-noite"; text in `src/lib/mvp.ts`. The current clock in this session was 23:16 BRT, so this is a realistic case.

### Pitfall 6: Motion guard rejects the confetti
**What goes wrong:** `npm test` fails.
**Why (rules in `tests/motion-css.test.mjs`, read this session):**
- every `animation:` outside `@keyframes` must be inside `prefers-reduced-motion: no-preference` (or be `none`, or a `fade-in` under `reduce`) [VERIFIED: tests/motion-css.test.mjs:29-34];
- no `cubic-bezier(` and no bare `ease-in` outside `:root` [VERIFIED: :41-48] → a falling piece cannot use `ease-in`; use `linear` (allowed, already used in `fade-in var(--d-press) linear`) or a new `:root` token;
- no `width|height|top|left|right|bottom|margin|padding` in keyframes or transitions [VERIFIED: :50-58];
- no `.tsx` file may contain `cubic-bezier(`, `animation:`, `animationDuration:`, `animationDelay:` or `transition:` anywhere, comments included [VERIFIED: :66-78] → per-piece delay/offset go through custom properties (`style={{ '--i': n }}`), as `Pitch` does (src/components/Pitch.tsx:55).
**How to avoid:** keyframes `confetti-fall` with `translate`/`transform: rotate()`/`opacity`; falling pieces `display: none` by default and enabled only inside `no-preference`; resting pieces static (always visible, also under `reduce`).

### Pitfall 7: Duration rule
**What goes wrong:** a 2 s fall violates "500–800 ms por peça só no momento autoral" and "Nenhuma curva ou duração solta" (CLAUDE.md).
**How to avoid:** add one token in `:root` (e.g. `--d-confetti: 1800ms`) next to `--d-moment`, and update the rule text in CLAUDE.md, AGENTS.md, DESIGN.md (Movimento table) and `.impeccable/surfaces/app.md` ("Momento autoral" gets a second line: the MVP reveal). Optionally extend the token list in `motion-css.test.mjs:60-64`.

### Pitfall 8: Crown inside the pitch dot gets stretched
**Why:** `.spot .dot.face > :not(.no, .answer)` forces children to `width: 100%; height: 100%; border-radius: 50%` [VERIFIED: src/app/globals.css:316].
**How to avoid:** give the crown a class (`.crown`) and add it to that `:not()` list; position it absolutely relative to `.dot.face` (already `position: relative`, :315). `Avatar` returns a bare `<img>`/`<span>` [VERIFIED: src/components/Avatar.tsx:33-53], so outside the pitch a wrapper (`Crowned`) is required.

### Pitfall 9: The existing verify block 1 is already red
**What goes wrong:** running block 1 of `04.3-verify.sql` on a database with all current migrations returns `função que cita e-mail ou autor de nota sem conferir admin: team_player_ratings(uuid,uuid)` instead of "TUDO CERTO" [VERIFIED: local probe, all 17 migrations + prototype applied]. It comes from 20261221000000_notas_gestores.sql (the function contains "rater" and uses `is_team_manager`, not `is_admin`).
**How to avoid:** `07-verify.sql` block 1 copies the 04.3 block 1 and adds an exception for `team_player_ratings` like the one for `my_team_ratings` (e.g. `prosrc ~ 't\.ratings_visible' and prosrc ~ 'is_team_manager\('`). Name new columns `voter_id`/`voted_id`, never `rater…`, so check 5 stays quiet.

### Pitfall 10: Hiding the MVP UI vs breaking the page before the migration is applied
**What goes wrong:** the user applies the migration by hand (blocking step); a deploy that calls missing RPCs would throw.
**How to avoid:** MVP reads are an extra like `RateMates` ("qualquer leitura que falhe só esconde o cartão", src/app/times/[id]/RateMates.tsx:7-10): on error, render nothing. Writes map `PGRST202` to a fixed text (precedent: src/lib/game-write.ts:81-85).

### Pitfall 11: Confetti every visit
**What goes wrong:** the card stays up for a week; a 2 s fall on every visit becomes noise (Emil's `animate` frequency table: celebration is for rare moments).
**How to avoid:** D-18 says "quando o card do MVP aparece"; CSS animations run once per mount and `router.refresh()` keeps the DOM, so in-app refreshes do not replay. Whether a reload replays is Open Question 1.

## Code Examples

### Server read with settle first (mirror of `readGame`)
```typescript
// src/lib/mvp-write.ts — shape follows src/lib/game-write.ts:19-42
export async function readMvp(db: Db, teamId: string): Promise<MvpState | null> {
  await db.rpc('settle_team_mvps', { p_team: teamId }); // erro ignorado: banco sem a migration ou rede
  const [now, history, months] = await Promise.all([
    db.rpc('team_mvp', { p_team: teamId }),
    db.rpc('team_mvp_history', { p_team: teamId }),
    db.rpc('team_month_mvps', { p_team: teamId }),
  ]);
  if (now.error || history.error || months.error) return null; // extra: some o cartão, a página segue
  return toMvpState(now.data, history.data, months.data); // pure, in src/lib/mvp.ts
}
```

### Server Action
```typescript
// src/app/times/[id]/actions.ts — same shape as markPresence (lines 169-177)
export async function voteMvp(teamId: string, gameId: string, votedId: string | null): Promise<MvpResult> {
  const auth = await signedIn(); // isBlockedNow → redirect('/bloqueado')
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || !isUuid(gameId) || (votedId !== null && !isUuid(votedId))) return { ok: false, msg: mvpError(undefined) };
  const { error } = await auth.supabase.rpc('vote_mvp', { p_game: gameId, p_voted: votedId });
  refreshTeam(teamId);
  return error ? { ok: false, msg: mvpError(error.code) } : { ok: true };
}
```

### Crown overlay and confetti (CSS sketch, inside the kit)
```css
/* tokens: add to :root next to --d-moment */
--d-confetti: 1800ms; /* queda dos confetes do MVP (segundo momento autoral) */

.crowned { position: relative; display: inline-grid; }
.crown { position: absolute; top: -45%; right: -20%; width: 70%; rotate: 15deg; pointer-events: none; image-rendering: pixelated; }
.confetti .fall { display: none; }           /* só existe com movimento */
@keyframes confetti-fall { from { opacity: 1; translate: var(--dx, 0) -120px; transform: rotate(0); } to { opacity: 0; translate: 0 80px; transform: rotate(var(--spin, 180deg)); } }
@media (prefers-reduced-motion: no-preference) {
  .confetti .fall { display: block; animation: confetti-fall var(--d-confetti) linear both; animation-delay: calc(var(--i, 0) * var(--d-stagger)); }
  .mvp-card .crown { animation: pop-in var(--d-moment) var(--ease-snap) backwards; animation-delay: var(--d-overlay); }
}
```
Static `rotate: 15deg` on the crown is a resting style, not motion. `rotate` as a property is not in CLAUDE.md's animated list, so animate rotation through `transform` inside keyframes. Colors: no gold token exists today [VERIFIED: src/app/globals.css:3-30 and docs/DESIGN.md token table]; add `--crown` / `--crown-shade` (DESIGN.md table) and outline with `--primary`. SVG: integer-grid `<rect>`s, `shape-rendering="crispEdges"`, `aria-hidden="true"`.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Motion "curto, sem stagger em lista" (phase 6 v1) | D-12 "mais forte": `--d-stagger 40ms`, lists in waves, `--ease-snap` | 2026-12-19 (uncommitted working tree) | MVP history in `.list` gets the wave for free; confetti adds a second authored moment |
| Pitch lying down everywhere | D-13: upright on phones (≤639 px), `--x`/`--y` swapped in CSS | 2026-12-19 (uncommitted) | Crown on the pitch must be placed relative to `.dot`, not to pitch axes |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Admin vote deletion after the close should re-tally the frozen result (the MVP can change) | Remaining functions | If the user wants results immutable once revealed, drop the re-tally; low effort either way |
| A2 | A member removed between midnight and the first team read losing eligibility for that game is acceptable | Pitfall 3 | Small fairness edge; fix would need a settle hook on member deletion with deadlock analysis |
| A3 | Moving `starts_at` after votes exist should wipe them | Reset trigger | Rare (`update_team_game` only moves to the future); alternative is to keep votes |
| A4 | Profile counts include crowns from teams the person has left | `my_mvps` | Privacy is low-risk (it is their own past team); alternative: only current teams |
| A5 | Only the match crown appears on pitch/roster (D-14); the bigger month crown only on cards/history/profile | UI | D-16 only says "maior"; could also go on the pitch |
| A6 | Crown colors as two new tokens (`--crown`, `--crown-shade`) rather than reusing `--warning #d97706` | Code Examples | Visual only |
| A7 | A `--d-confetti` token (~1.8 s) is the right way to allow the 2 s fall | Pitfall 7 | If the user prefers, compose from `--d-moment`; rule text still needs updating |

## Open Questions

1. **Confetti on every page load or once per result per device?**
   - Known: D-18 "caem ... quando o card do MVP aparece"; the card stays up to a week.
   - Recommendation: follow D-18 literally (every mount); offer "uma vez por partida neste aparelho" (a `localStorage` key in a tiny client wrapper adding `.enter`) as a later tweak.
2. **Admin tab or section?** D-19 allows both. `/admin/times/[id]` already has six tabs styled by `.tabs.six` (globals.css:175-178). Recommendation: a section inside the admin "Jogo" tab (no CSS change, keeps 3×2 grid on phones).
3. **"Perfil do jogador" = `/perfil` only?** `/perfil` is own-profile only; other players are seen through the roster "Ficha" (`PlayerSheet`). Recommendation: `/perfil` (required) plus a one-line "3× MVP" in the ficha (cheap, from `team_mvp_history`); admin user page shows the same counts.
4. **History size.** Recommendation: last 20 settled games with MVP, no pagination in this phase.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | tests, build | ✓ | v24.18.1 | — |
| Portable PostgreSQL (embedded-postgres) | local migration proof | ✓ | 16.14 at `C:/Users/iagok/Documents/projetos/lupavagas-postgres/node_modules/@embedded-postgres/windows-x64/native/bin` (also under `fgkb-postgres`) | — |
| `pg` driver (sibling project) | proof scripts | ✓ | `C:/Users/iagok/Documents/projetos/lupa-vagas/web/node_modules/pg` | — |
| psql / Docker | — | ✗ | — | Not needed: Node scripts talk to the server (04.3 precedent) |
| Hosted Supabase SQL Editor | applying the migration | human step | — | Blocking checkpoint, like 04.2/04.3 |

The probe server for this research ran on 127.0.0.1:58707 with a data folder in the session scratchpad; it was stopped, the folder deleted and the port confirmed free. Nothing was installed or committed.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | `node:test` + `node:assert/strict`, native TS type stripping (Node 24) |
| Config file | none — `tests/*.test.mjs` import `../src/lib/*.ts`; tested modules use only `import type` |
| Quick run command | `npm test && npm run typecheck` (257 tests green today) |
| Full suite command | `npm test && npm run typecheck && npm run build` |
| Database, before the user | Throwaway local PostgreSQL 16 from the portable binaries: all migrations + the new one, scenario script, small race, `07-verify.sql` block 1 |
| Database, hosted | `07-verify.sql` run by the user in the Supabase SQL Editor (block 0 preflight, block 1 "TUDO CERTO", scenario blocks inside `begin; … rollback;`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| MVP-01 | Window opens at `starts_at`, closes BRT midnight; 06:00 weekly game rolled at 18:00 still votable; cancelled → no vote | DB scenario (local) + verify block | `node prova/t-window.mjs` (scratch copy) ; `07-verify.sql` block 3 | ❌ Wave 0 |
| MVP-01 | Reset on cancel / reschedule | DB scenario | same script | ❌ |
| MVP-02 | Self-vote 22023, non-confirmed voter 42501, non-confirmed target 22023, change vote ok, remove vote ok | DB scenario | same script | ❌ |
| MVP-03 | Settle once, tie → all, no votes → no rows, leaving team keeps tally, presence edit after close does not change result | DB scenario | same script | ❌ |
| MVP-04 | Member sees only own vote, tally hidden, admin sees all, blocked sees nothing | DB scenario + block 1 | same script ; block 1 | ❌ |
| MVP-04 | No 40P01 with vote ∥ presence ∥ settle ∥ cancel | DB race | `node prova/race-mvp.mjs 2000` | ❌ |
| MVP-05..08 | Texts, counts ("5 de 10 votaram"), deadline text, month label, `toMvpState`, crown selection, notice condition | unit | `node --test tests/mvp.test.mjs` | ❌ Wave 0 |
| MVP-09 | Month ranking: crowns, tie-break by votes, tie → all, only closed months, BRT month of a 21:00 game on day 31 | DB scenario | same script | ❌ |
| MVP-10 | Confetti/crown CSS within kit; falling pieces only in no-preference; `--d-confetti` token exists; no `.tsx` motion literals | unit (CSS guard) | `node --test tests/motion-css.test.mjs` | ✅ (extend) |
| MVP-11 | `admin_delete_mvp_vote` re-tallies; non-admin gets 42501 | DB scenario | same script | ❌ |
| MVP-12 | Every new table has "conta bloqueada"; every definer function references a helper; none executable by anon | verify block 1 | `07-verify.sql` block 1 (local and hosted) | ❌ |
| UI (all) | Vote, reveal with confetti, crown on pitch upright/lying, reduced motion | manual (human-check) | `npm run dev` + browser, reduce-motion toggle | — |

### Sampling Rate
- **Per task commit:** `npm test && npm run typecheck`
- **Per wave merge:** `npm test && npm run typecheck && npm run build`
- **Between DB wave and UI wave:** the plan's SUMMARY records "Migration aplicada: sim" (user, Supabase) before anything that calls the new RPCs reaches main
- **Phase gate:** full suite green + `07-verify.sql` block 1 "TUDO CERTO" on hosted DB + human checks (vote, reveal, crown, reduced motion)

### Wave 0 Gaps
- [ ] `tests/mvp.test.mjs` — pure lib (`src/lib/mvp.ts`)
- [ ] `tests/motion-css.test.mjs` — add `--d-confetti` to the token list; assert `.confetti .fall` animation lives only under no-preference
- [ ] `.planning/phases/FS-07-mvp-da-partida/07-verify.sql` — block 0, block 1 (with `team_player_ratings` exception), scenario blocks
- [ ] Local proof scripts copied from `.planning/phases/FS-04.3-admin-completo/prova/` (lib/seed/stub) into the session temp folder; scenario + race for MVP (not committed, per precedent)

## Security Domain

### Applicable ASVS Categories (Level 1)

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes (inherited) | Supabase Auth; actions call `getUser()` |
| V3 Session Management | no (unchanged) | — |
| V4 Access Control | yes | RLS + definer functions checking `active_uid()`, `is_team_member()`, `is_admin()`; restrictive "conta bloqueada"; execute revoked from `public`, `anon` |
| V5 Input Validation | yes | `isUuid` in actions; SQL re-checks everything (eligibility, self-vote, window) |
| V6 Cryptography | no | — |
| V7 Error handling | yes | Fixed pt-BR texts by SQLSTATE (`mvpError`), never DB messages |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Reading who voted for whom (manager, member) | Information disclosure | Votes select policy = own row or admin; tally admin-only; reads return aggregates only after close |
| Inferring the tally while open (e.g. via "my vote" or counts) | Information disclosure | Only `voters`/`eligible` counts while open; `mvps` only from frozen results |
| Voting for someone else / ballot stuffing | Spoofing / Tampering | `voter_id` = `active_uid()` inside `vote_mvp`; PK `(game_id, voter_id)` |
| Voting after close or on cancelled game | Tampering | `mvp_phase` check under a game row lock; reset trigger on cancel |
| Blocked account acting through an open tab | Elevation | `active_uid()` null → 42501; restrictive policy; action redirects to `/bloqueado` |
| Admin manufacturing an MVP | Tampering | No "set MVP" function (D-19); only vote deletion, logged by the votes table being re-read |
| Deadlock DoS between vote, presence, settle, cancel | Denial of service | Single lock (game row) in all new paths; race probe: 400 rounds × 5 concurrent calls, 0 deadlocks [VERIFIED: local probe p4] |

## Sources

### Primary (HIGH confidence)
- Repo files read this session: `supabase/migrations/20261215000000_jogo.sql`, `20261217100000_admin.sql`, `20261219000000_ajustes_admin.sql`, `20261220000000_jogo_semanal.sql`, `20261221000000_notas_gestores.sql`, `20261222000000_sorteio_do_jogo.sql`; `src/lib/game.ts`, `src/lib/game-write.ts`, `src/lib/blocked.ts`, `src/lib/types.ts`; `src/app/times/[id]/page.tsx`, `actions.ts`, `RateMates.tsx`, `TeamRoster.tsx`, `jogo/page.tsx`; `src/app/perfil/page.tsx`; `src/app/admin/times/[id]/page.tsx`, `GameSection.tsx`, `actions.ts`; `src/components/Avatar.tsx`, `Pitch.tsx`, `GameBoard.tsx`; `src/app/globals.css`; `tests/motion-css.test.mjs`; `docs/DESIGN.md`; `.impeccable/surfaces/app.md`; `.planning/phases/FS-04.3-admin-completo/04.3-verify.sql` and `prova/`.
- Local PostgreSQL 16.14 probes (this session): all 17 migrations + prototype applied; scenarios p1, p3; race p4; verify block 1 output.
- `.claude/skills/impeccable/reference/animate.md`, `craft-floor.md`, `delight.md`; `.claude/skills/animate/SKILL.md`, `choreograph/SKILL.md`.

### Secondary (MEDIUM confidence)
- PostgREST transactions/access mode — STABLE/IMMUTABLE RPC run READ ONLY [CITED: https://docs.postgrest.org/en/stable/references/transactions.html]
- PostgreSQL row-level lock conflicts (FOR SHARE vs FOR UPDATE) [CITED: https://www.postgresql.org/docs/current/explicit-locking.html#LOCKING-ROWS]

### Tertiary (LOW confidence)
- None.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new packages; versions from package.json.
- Database design: HIGH — prototype executed against the real migration chain; remaining functions (history, profile, admin) are straightforward variants, not executed.
- UI/motion: MEDIUM — constraints read from the guard test and CSS; nothing rendered.
- Pitfalls: HIGH — each tied to a line of code or a probe result.

**Research date:** 2026-12-19
**Valid until:** 2027-01-18 (stable stack; re-check if phase 6 changes the motion tokens again)
