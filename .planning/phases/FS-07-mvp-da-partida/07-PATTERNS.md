# Phase 7: MVP da partida - Pattern Map

**Mapped:** 2026-12-19
**Files analyzed:** 22 (new + modified)
**Analogs found:** 20 / 22

Working-tree versions (uncommitted phase 6) of `globals.css`, `Pitch.tsx`, `CLAUDE.md`, `AGENTS.md`, `docs/DESIGN.md`, `.impeccable/surfaces/app.md` are the current baseline. All analogs below are git-tracked.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `supabase/migrations/20261223000000_mvp_da_partida.sql` (new) | migration | CRUD + time-window | `supabase/migrations/20261222000000_sorteio_do_jogo.sql` (header/preflight/BRT day), `20261220000000_jogo_semanal.sql` (settle-on-read loop), `20261217100000_admin.sql` (admin read/delete, RLS) | exact |
| `.planning/phases/FS-07-mvp-da-partida/07-verify.sql` (new) | test (SQL) | batch | `.planning/phases/FS-04.3-admin-completo/04.3-verify.sql` | exact |
| `src/lib/mvp.ts` (new, pure) | utility | transform | `src/lib/game.ts` (texts + `gameError` map) | exact |
| `src/lib/mvp-write.ts` (new, server) | service | request-response | `src/lib/game-write.ts` (`rollGames`, `readGame`) | exact |
| `src/app/times/[id]/actions.ts` (modify: `voteMvp`) | controller (Server Action) | request-response | same file, `markPresence` (l.169-177) + `signedIn` (l.16-23) | exact |
| `src/components/MvpVote.tsx` (new, client) | component | request-response | `src/components/GameBoard.tsx` (useTransition + useToast, l.84-150) | role-match |
| `src/components/MvpCard.tsx` (new, server) | component | read | `src/app/times/[id]/RateMates.tsx` | role-match |
| `src/components/MvpHistory.tsx` (new, server) | component | read | `RateMates.tsx` + `.list` markup (staggered via globals.css l.726-735) | role-match |
| `src/components/Crown.tsx` (new) | component (SVG) | static | none (pixel SVG) | no analog |
| `src/components/Crowned.tsx` (new) | component | static | `src/components/Avatar.tsx` (wraps it) | partial |
| `src/components/Confetti.tsx` (new) | component | static/CSS motion | `src/components/Pitch.tsx` l.55 (`--i` custom props) | partial |
| `src/components/Pitch.tsx` (modify: crown) | component | static | self, `face()` l.79-83 | exact |
| `src/app/times/[id]/TeamRoster.tsx` / RosterPanel (modify: crown) | component | static | `Pitch.tsx` face pattern | role-match |
| `src/lib/types.ts` (modify: `Player.crown?`) | model | - | self | exact |
| `src/app/times/[id]/page.tsx` (modify: notice + MVP block in Jogo tab) | route (Server Component) | read | self, `RateMates` wiring l.255, `readGame` l.71, `playedId` l.184-200 | exact |
| `src/app/perfil/page.tsx` (modify: counts) | route | read | self, `section roomy` blocks l.128-180 | exact |
| `src/app/admin/times/[id]/MvpSection.tsx` (new) | component (admin) | CRUD (read+delete) | `src/app/admin/times/[id]/PeerNotes.tsx` / `RatingsTab.tsx` | role-match |
| `src/app/admin/times/[id]/actions.ts` (modify: `deleteMvpVote`) | controller | request-response | same file, `deleteRatings` l.330-350 | exact |
| `src/app/admin/times/[id]/page.tsx` (modify: section in Jogo tab) | route | read | self, `GameSection` l.90,145 | exact |
| `src/lib/admin-text.ts` (modify: texts) | config/text | - | self | exact |
| `src/app/globals.css` (modify: tokens `--d-confetti`, `--crown*`, `.crowned`, `.crown`, `.confetti`) | config (CSS) | - | self, Movimento block l.45-60, keyframes l.700-712 | exact |
| `tests/mvp.test.mjs` (new), `tests/motion-css.test.mjs` (modify) | test | - | `tests/game.test.mjs`, `tests/motion-css.test.mjs` l.60-64 | exact |
| Docs: `CLAUDE.md`, `AGENTS.md`, `docs/DESIGN.md`, `.impeccable/surfaces/app.md` | config/docs | - | existing "Momento autoral" / Movimento text | exact |

## Pattern Assignments

### Migration `20261223000000_mvp_da_partida.sql`

**Analog:** `supabase/migrations/20261222000000_sorteio_do_jogo.sql` lines 1-25 + last lines
```sql
-- F-sports: <o que faz em pt-BR>. Aplicar colando no SQL Editor do Supabase, depois de 20261222000000_sorteio_do_jogo.sql. Pode ser colada de novo.
begin;
do $$ begin
  if to_regprocedure('public.roll_team_games(uuid)') is null then
    raise exception 'Falta aplicar antes o arquivo 20261220000000_jogo_semanal.sql. Nada foi alterado.';
  end if;
end $$;
-- ───────── 1. ... ─────────
create or replace function public.draw_game_day(p_team uuid) returns date
language sql stable security definer set search_path = '' as $$
  select greatest((now() at time zone 'America/Sao_Paulo')::date, ...);
$$;
revoke execute on function public.draw_game_day(uuid) from public, anon, authenticated;
...
commit;
```
(For MVP: preflight should check `draw_game_day` / `20261222` exists. End with `notify pgrst, 'reload schema';` if precedent requires.)

**Settle-on-read loop** — copy from `20261220000000_jogo_semanal.sql` l.110-124:
```sql
create function public.roll_team_games(p_team uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare t uuid; ... n int := 0;
begin
  for t in
    select m.team_id from public.team_members m
     where m.user_id = public.active_uid() and (p_team is null or m.team_id = p_team)
    union
    select p_team where p_team is not null and public.is_admin()
    order by 1
  loop
    -- Sem trava primeiro: quase sempre não há nada a virar.
```
Apply to `settle_team_mvps(p_team default null)`.

**Admin read/delete** — copy from `20261217100000_admin.sql` l.406-429:
```sql
create function public.admin_player_ratings(p_team uuid, p_rated uuid)
returns table (rater_id uuid, rater_name text, updated_at timestamptz, scores jsonb)
language sql stable security definer set search_path = '' as $$
  select ... from public.peer_ratings r join public.profiles p on p.id = r.rater_id
   where r.team_id = p_team and r.rated_id = p_rated and public.is_admin() ...
$$;
revoke execute on function public.admin_player_ratings(uuid, uuid) from public, anon;
grant execute on function public.admin_player_ratings(uuid, uuid) to authenticated;

create function public.admin_delete_ratings(p_team uuid, p_rater uuid, p_rated uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.peer_ratings where ...;
  get diagnostics n = row_count;
  return n;
end $$;
```
→ `admin_team_mvp_votes`, `admin_delete_mvp_vote` (add `for update` on game + re-tally, see RESEARCH Pattern 3).

**Bodies already prototyped in RESEARCH.md** (use verbatim): `mvp_vote_end`, `mvp_phase` (Pattern 1), `vote_mvp` (Pattern 2), `settle_game_mvp` (Pattern 3), RLS block (Pattern 4), month query (Pattern 6). `set_game_presence` re-create: body from `20261217100000_admin.sql` l.562-605 + one `perform public.settle_game_mvp(p_game)` after the game lock. Error codes: reuse `PT410`, `PT423`, `42501`, `22023` (`20261215000000_jogo.sql` l.185-186, 250-254). Columns named `voter_id`/`voted_id` (never `rater…`).

### `07-verify.sql`
**Analog:** `.planning/phases/FS-04.3-admin-completo/04.3-verify.sql` — copy block 0/1 structure; add exception for `team_player_ratings` (Pitfall 9 in RESEARCH); scenario blocks wrapped in `begin; … rollback;`.

### `src/lib/mvp.ts` (pure utility)
**Analog:** `src/lib/game.ts` l.615-645
```ts
const GENERIC = 'Não foi possível salvar. Verifique a conexão e tente de novo.';
// Map (e não objeto) para que chaves como '__proto__' nunca encontrem nada.
const ERRORS: ReadonlyMap<string, string> = new Map([
  ['PT410:presenca', GAME_OVER],
  ['PT423:presenca', GAME_STARTED],
  ...
]);
/** Texto fixo em pt-BR para um código SQLSTATE; nunca devolve texto do banco. */
export function gameError(code: string | undefined, who: GameWho, scope: 'jogo' | 'presenca'): string {
  return ERRORS.get(`${code}:${scope}:${who}`) ?? ERRORS.get(`${code}:${scope}`) ?? GENERIC;
}
```
→ `mvpError(code)` with `PT410`, `PT423`, `42501`, `22023`, `PGRST202`. Only `import type` (tests import the `.ts` directly). Confetti positions as a fixed exported table (no `Math.random`). Month label: slice `YYYY-MM-DD`, never `new Date('YYYY-MM-01')`.

### `src/lib/mvp-write.ts` (server service)
**Analog:** `src/lib/game-write.ts` l.1-42
```ts
// Módulo comum de servidor, sem a diretiva de Server Actions: só páginas e actions que já autenticaram chamam estas funções.
import { ..., type GameSummary } from './game';
import type { createClient } from './supabase/server';
type Db = Awaited<ReturnType<typeof createClient>>;

export async function rollGames(db: Db, teamId?: string): Promise<void> {
  await db.rpc('roll_team_games', teamId ? { p_team: teamId } : {});
}
```
Difference: `readMvp` returns `null` on any read error (extra, hides the card — RateMates semantics), unlike `readGame` which throws. Write `writeVote(db, gameId, votedId)` → `{ ok } | { ok:false, msg: mvpError(code) }`.

### `src/app/times/[id]/actions.ts` → `voteMvp`
**Analog:** same file l.16-23 and l.169-177
```ts
async function signedIn() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user && (await isBlockedNow(supabase))) redirect(BLOCKED_PATH);
  return user && { supabase, userId: user.id };
}
export async function markPresence(teamId: string, gameId: string, userId: string, answer: unknown): Promise<PresenceResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || !isUuid(gameId) || !isUuid(userId)) return { ok: false, msg: gameError(undefined, who, 'presenca') };
  const result = await writePresence(auth.supabase, gameId, userId, answer, who);
  refreshGame(teamId);
  return result;
}
```

### `src/components/MvpVote.tsx` ('use client')
**Analog:** `src/components/GameBoard.tsx` l.4, 84-150
```ts
import { useEffect, useId, useRef, useState, useTransition } from 'react';
const toast = useToast();
const [isPending, startTransition] = useTransition();
function refused(msg: string) { setStatus(''); toast.error(msg); ... }
function answered(r: PresenceResult, ...) { if (!r.ok) return refused(r.msg); toast.success(...); }
```
Action passed by prop (admin reuse pattern, CLAUDE.md "actions por props"). Candidates rendered with `Avatar`. No `transition:`/`animation:` text in the file.

### `src/components/MvpCard.tsx` / `MvpHistory.tsx` (server)
**Analog:** `src/app/times/[id]/RateMates.tsx` l.1-30
```tsx
import { Avatar } from '@/components/Avatar';
/** ... É um extra: qualquer leitura que falhe só esconde o cartão. */
export async function RateMates({ teamId, gameId, meId, players }: {...}) {
  ...
  if (list.error || !Array.isArray(list.data) || given.error) return null;
  return (
    <section className="section" style={{ gap: 'var(--gs)' }} aria-label="Avaliar quem jogou">
      <span className="label accent">Avalie quem jogou com você</span>
```
Prefer receiving data as props from the page (one `readMvp` call) rather than each component querying. History uses `<ul className="list">` to get the wave stagger for free (globals.css l.726-735).

### `Crowned.tsx` / `Pitch.tsx` crown
**Analog:** `src/components/Avatar.tsx` (client; returns bare `<img>`/`<span>` with `className` override) and `Pitch.tsx` l.79-83:
```tsx
<span className="dot face">
  <Avatar src={p.avatar_url} name={p.name} className="" />
```
Add `{p.crown && <Crown size="sm" />}` inside `.dot.face`; add `.crown` to the `:not(.no, .answer)` list at globals.css l.316 (`.spot .dot.face > :not(.no, .answer) { width:100%; height:100%; border-radius:50% }`), `.dot.face` already `position: relative` (l.315). `Crowned` = `<span className="crowned"><Avatar .../><Crown .../></span>`; Crown/Confetti have no hooks (`aria-hidden`).

### `Confetti.tsx`
**Analog:** `Pitch.tsx` l.55
```ts
const place = (x: number, y: number, i: number) => ({ '--x': `${x}%`, '--y': `${y}%`, '--i': i }) as React.CSSProperties;
```
→ per-piece `style={{ '--i': n, '--dx': ..., '--spin': ... } as React.CSSProperties}`; motion only in CSS.

### `src/app/times/[id]/page.tsx`
Read in `Promise.all` next to `readGame(supabase, id)` (l.71); render MVP block in the Jogo tab near `RateMates` (l.255); notice at top of page. Do NOT use `team_game_summary`/`playedId` (l.184-200) for the MVP game — use `team_mvp`.

### `src/app/perfil/page.tsx`
New `<section className="section roomy">` like l.128-153, reading `my_mvps()` alongside `supabase.rpc('is_admin')` (l.47); render nothing on error.

### Admin `MvpSection.tsx` + `deleteMvpVote`
**Analog action:** `src/app/admin/times/[id]/actions.ts` l.330-350
```ts
export async function deleteRatings(teamId: string, raterId: string, ratedId: string): Promise<RatingsResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId) || !isUuid(raterId) || !isUuid(ratedId)) return { ok: false, msg: adminFail(undefined, 'notas') };
  const found = await anyTeam(supabase, teamId);
  if (!found.team) { refresh(teamId); return { ok: false, msg: adminFail(found.code, 'notas') }; }
  ...
  const { data, error } = await supabase.rpc('admin_delete_ratings', { ... });
  // Com ou sem sucesso: a lista da tela pode estar velha.
  refresh(teamId);
```
**Analog component:** `PeerNotes.tsx` / `RatingsTab.tsx` (who-gave-what list + delete). Mount as a section of the admin Jogo tab (`GameSection`, page.tsx l.145) — no 7th tab. Texts in `src/lib/admin-text.ts`.

### `src/app/globals.css`
Tokens next to l.45-46:
```css
--d-moment: 560ms;  /* cada jogador no sorteio (momento autoral) */
--d-stagger: 40ms;  /* passo da onda: listas, vagas, entrada */
```
Keyframes alongside l.700-708 (use only `opacity`/`scale`/`translate`/`transform`); usage inside `@media (prefers-reduced-motion: no-preference)` (l.710). Reuse `pop-in` for the crown. Falling confetti `display:none` outside that media query; resting pieces static. No `ease-in`/`cubic-bezier` outside `:root`.

### Tests
- `tests/mvp.test.mjs`: copy header of `tests/game.test.mjs` (`import { test } from 'node:test'; import assert from 'node:assert/strict';` then named imports from `../src/lib/mvp.ts`).
- `tests/motion-css.test.mjs` l.60-64: add `--d-confetti` to the token array:
```js
for (const t of ['--ease-out', '--ease-drawer', '--ease-snap', '--d-press', '--d-state', '--d-overlay', '--d-moment']) {
```

## Shared Patterns

- **Auth/blocked in actions:** `signedIn()` (`src/app/times/[id]/actions.ts` l.16-23); admin: `requireAdmin()` + `anyTeam` (admin actions.ts l.331-333).
- **Errors:** fixed pt-BR by SQLSTATE via `Map` (`src/lib/game.ts` l.623-645); never DB text.
- **Optional extras hide on failure:** `RateMates.tsx` l.7-17 (`return null`).
- **Compute on read, no scheduler:** `rollGames` (`game-write.ts` l.23-25); `settle_team_mvps` called the same way, error ignored.
- **SQL security:** `security definer set search_path = ''`, helpers `active_uid()`/`is_team_member()`/`is_admin()`, `revoke ... from public, anon`, restrictive "conta bloqueada" per table, explicit `revoke all on table ... from anon, authenticated` then `grant select`.
- **Motion:** tokens only, inside `no-preference`, no motion literals in `.tsx`, `--i` custom props for delays.

## No Analog Found

| File | Role | Reason |
|---|---|---|
| `src/components/Crown.tsx` | component (pixel SVG) | No SVG art component exists; use RESEARCH Code Examples (integer `<rect>`s, `shape-rendering="crispEdges"`, `aria-hidden`, new `--crown`/`--crown-shade` tokens) |
| Confetti keyframes | CSS motion | No multi-second authored effect exists; follow RESEARCH Pitfall 6/7 sketch |

## Metadata

**Analog search scope:** `supabase/migrations/`, `src/lib/`, `src/components/`, `src/app/times/[id]/`, `src/app/admin/times/[id]/`, `src/app/perfil/`, `src/app/globals.css`, `tests/`
**Files scanned:** ~20
**Pattern extraction date:** 2026-12-19
