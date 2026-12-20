---
phase: FS-07-mvp-da-partida
reviewed: 2026-12-20T00:00:00Z
depth: standard
files_reviewed: 26
files_reviewed_list:
  - src/app/admin/times/[id]/MvpSection.tsx
  - src/app/admin/times/[id]/actions.ts
  - src/app/admin/times/[id]/page.tsx
  - src/app/admin/usuarios/[id]/page.tsx
  - src/app/globals.css
  - src/app/perfil/page.tsx
  - src/app/times/[id]/TeamRoster.tsx
  - src/app/times/[id]/actions.ts
  - src/app/times/[id]/page.tsx
  - src/components/Confetti.tsx
  - src/components/Crown.tsx
  - src/components/MvpCard.tsx
  - src/components/MvpHistory.tsx
  - src/components/MvpVote.tsx
  - src/components/Pitch.tsx
  - src/components/RosterPanel.tsx
  - src/components/lineup/LineupBoard.tsx
  - src/lib/admin-text.ts
  - src/lib/mvp-write.ts
  - src/lib/mvp.ts
  - src/lib/types.ts
  - supabase/migrations/20261223000000_mvp_da_partida.sql
  - tests/admin-text.test.mjs
  - tests/motion-css.test.mjs
  - tests/mvp.test.mjs
findings:
  critical: 0
  warning: 3
  info: 5
  total: 8
  necessity: 0
status: issues_found
---

# Phase 7: Code Review Report

**Reviewed:** 2026-12-20
**Depth:** standard
**Files Reviewed:** 26 (25 listed source/test files; the migration was cross-read against `20261215000000_jogo.sql`, `20261217100000_admin.sql` and `20261220000000_jogo_semanal.sql`)
**Status:** issues_found

## Summary

The migration is in good shape on the points the brief asked about. These held up when traced:

- **Ballot secrecy.** `game_mvp_votes` is readable only by the voter or an admin. `game_mvp_tally` is admin-only. The team-facing functions expose only counts, the caller's own vote, and the top vote-getters. I found no path for a team member, the owner or a team manager to learn who voted for whom. The error codes do not leak either.
- **Authorization and blocked accounts.**
  - Every new table has RLS plus the restrictive "conta bloqueada" policy.
  - Every function uses `active_uid()`, `is_team_member()` or `is_admin()`, and `execute` is revoked from `public` and `anon`.
  - The internal helpers are also revoked from `authenticated`.
  - Server Actions run `signedIn()` (blocked check) or `requireAdmin()`.
- **Window and timezone.** `mvp_vote_end` and `mvp_phase` compute midnight of the game day in `America/Sao_Paulo` correctly and do not depend on `game_phase`.
- **Lock order.** `settle_game_mvp` takes the game row `for update` and `vote_mvp` takes it `for share`. The re-check for an existing result covers a vote transaction whose `now()` is stale. I found no lock inversion with `roll_team_games`, `set_game_presence` or `admin_delete_team`.
- **Ties and ranking.**
  - The tally and tie logic is consistent in `team_mvp`, `team_mvp_history`, `player_mvps` and `mvp_month_winners`: `votes > 0` and `= max`.
  - `rank()` is applied before the per-user filter.
- **Types and PL/pgSQL.** No unqualified column reference collides with the `RETURNS TABLE` output names.
- **Build and tests.** `npm test` (284 pass) and `tsc --noEmit` are clean.

The real defects are a gap between the stated "frozen list" guarantee and what the code does (WR-01), and two accessibility problems in the new UI (WR-02, WR-03). The rest are low-severity robustness notes.

## Warnings

### WR-01: The "frozen" list of eligible players is not frozen until someone happens to read the page

**File:** `supabase/migrations/20261223000000_mvp_da_partida.sql:149-173` (also 29-32, 417-464)
**Issue:** `settle_game_mvp` computes `q` from `game_queue(p_game)` at settlement time, and settlement is lazy: it runs only on a read (`settle_team_mvps`) or inside `set_game_presence`. The header promises "o MVP usa a lista de quando a votação fecha". Between midnight and the first read, anything that changes `game_queue` silently changes who counts, and only `set_game_presence` was patched to settle first. The other paths I traced:

- **Member leaves or is removed.** `team_game_players` has `foreign key (team_id, user_id) ... references team_members on delete cascade`, so the presence row disappears. At settlement the leaver's own vote is dropped, because the voter is no longer in `q`. If the leaver was the winner, their crown vanishes and the MVP can flip. This contradicts the stated intent of pointing votes at `profiles` so that "quem sai do time não apaga voto". Anyone removed after the game and before the first post-midnight read loses their effect on the result.
- **Owner edits the game after midnight.** `update_team_game` is allowed up to 12 hours after the start (`lock_managed_game`) and changes `reserves`. `game_spots` is `2*formation + reserves`, so lowering reserves pushes the last confirmed players to `wait > 0`. Their votes, and votes for them, are discarded at settlement.
- **Formation change.** `set_team_formation` changes `game_spots` the same way.

Waitlisted players can also be promoted into `q` retroactively when someone leaves. That does not enlarge the vote set (they could not vote), but it changes `eligible`.

**Fix:** Make the list actually frozen at close, not at first read. The least invasive options are:
```sql
-- 1) settle before every writer that can change game_queue after midnight:
perform public.settle_game_mvp(p_game);   -- at the top of update_team_game / reserves writer
-- and from the team_members delete path (the lock_member_ratings trigger already runs there):
perform public.settle_game_mvp(gp.game_id) from public.team_game_players gp
 where gp.team_id = old.team_id and gp.user_id = old.user_id;

-- 2) or, more robust: snapshot eligibility when each vote is cast
--    (store voter_in / voted_in on game_mvp_votes) and drop the dependency on game_queue at settle time.
```
At minimum, document the residual window in the migration header and `CLAUDE.md`.

### WR-02: `MvpVote` uses real `disabled` during the pending state, so keyboard focus is lost after every pick

**File:** `src/components/MvpVote.tsx:56-58`
**Issue:** The candidate buttons set `disabled={isPending}`. When a keyboard or screen-reader user activates one, the focused button (and all its siblings) become disabled for the duration of the server call. Browsers then drop focus to `<body>`, and the user has to tab back from the top of the page. The existing presence control (`GameBoard.tsx:499`) deliberately uses `aria-disabled={isPending || undefined}` for this reason, and the handler already guards with `if (isPending ...) return`. This is an inconsistency and an accessibility regression against the project's own pattern.
**Fix:**
```tsx
<button
  key={c.user_id}
  type="button"
  className="btn"
  aria-pressed={c.user_id === choice}
  aria-disabled={isPending || undefined}
  onClick={() => pick(c.user_id, c.name)}
>
```
`pick` already returns early while pending. Add a `.vote > .btn[aria-disabled='true']` style only if a dimmed look is wanted.

### WR-03: The MVP crown is the only cue in the pitch, bench and roster, and it is `aria-hidden`

**File:** `src/components/Crown.tsx:49-60`, `src/components/Pitch.tsx:85`, `src/components/lineup/LineupBoard.tsx:454`, `src/components/RosterPanel.tsx:15`
**Issue:** `Crown` renders `aria-hidden="true"` and nothing else tells a non-sighted user that this player is the last match's MVP. On the Escalação tab the crown is information, not decoration. The spot's accessible name comes from `spotLabel`, the roster row is `Avatar` (decorative) plus the name, and the player panel shows the same crowned avatar. A screen-reader user gets no MVP indicator anywhere on that tab. The MVP card on the Jogo tab does say it in text, but the crowned rows are not linked to it.
**Fix:** Expose it as text where the crown appears, for example a `<span className="sr-only">MVP da última partida</span>` next to the name in `RosterPanel`, `TeamRoster` and the panel heading. In `Pitch` and `LineupBoard`, append ", MVP da última partida" to the spot's `aria-label` when `p.crown` is set.

## Info

### IN-01: `MvpVote` keeps its `choice` state across games

**File:** `src/components/MvpVote.tsx:15`, `src/app/times/[id]/page.tsx:285`
**Issue:** `useState(game.myVote)` only reads the prop on first mount. If the page stays open (or `RefreshOnReturn` refreshes it) when a new game's voting card replaces the previous one, the component instance is reused. A stale `choice` from the old game then marks a candidate as pressed ("Seu voto: ...") with no vote cast for the new game.
**Fix:** Key the component by game: `<MvpVote key={mvp.game.gameId} game={mvp.game} ... />`.

### IN-02: Two games on the same Brasília day shadow each other in the UI

**File:** `supabase/migrations/20261223000000_mvp_da_partida.sql:224-226`
**Issue:** `team_mvp` returns only the latest already-started game. `open_team_game` only requires the previous game to be 12 hours past, so a 06:00 game and a 20:00 game on the same day are possible. Once the second one starts, the first game's voting card disappears, although its window runs until midnight and `vote_mvp` would still accept votes through the RPC. The first game still settles correctly at midnight, so only the UI affordance is lost. This is rare and probably acceptable, but it should be a conscious decision.
**Fix:** Document it, or make `team_mvp` prefer the latest game whose window is still `open` over a later one that has none.

### IN-03: Falling confetti uses the loose `linear` curve

**File:** `src/app/globals.css:844` (the `.confetti .fall` rule)
**Issue:** `animation: confetti-fall var(--d-confetti) linear both` uses a keyword curve. `CLAUDE.md` says "Nenhuma curva ou duração solta", only the Movimento tokens. `tests/motion-css.test.mjs` only scans components for `cubic-bezier`, `animation:` and `transition:`, so it does not catch this. Falling at constant speed is a defensible exception, but then the exception should be explicit.
**Fix:** Either add a `--ease-linear: linear` token to the Movimento block and use it, or note the exception in the rule text and the surface brief.

### IN-04: `deleteMvpVote` never checks that the game belongs to the team in the URL

**File:** `src/app/admin/times/[id]/actions.ts:359-381`
**Issue:** `anyTeam(supabase, teamId)` validates the team, but `admin_delete_mvp_vote(p_game, p_voter)` works on `gameId` alone. A mismatched `(teamId, gameId)` pair deletes a vote in a different team than the page being revalidated and toasted. This is admin-only and cannot be triggered from the UI, so there is no privilege issue. It is a missing consistency check on a destructive admin action.
**Fix:** Add `p_team` to the RPC and `raise exception 'not_found' using errcode = 'P0002'` when `team_games.team_id <> p_team`, or read the game's `team_id` first in the action and reject a mismatch.

### IN-05: Owner can erase a published MVP by remarcar or cancelar within 12 hours

**File:** `supabase/migrations/20261223000000_mvp_da_partida.sql:404-415`
**Issue:** `team_games_reset_mvp` deletes votes and the settled result whenever `starts_at` changes or the status becomes `cancelled`. `lock_managed_game` still allows that for the owner or an admin up to 12 hours after the start, which is after the result is revealed at midnight. This matches D-03 and the migration comment, but it means a revealed, congelada result is not immutable and the owner (not an administrator of the team) can wipe the votes with no audit trail. Worth confirming as intended.
**Fix:** If this is not wanted, skip the reset when a `game_mvp_results` row already exists, or refuse the edit with `PT410` once the result exists.

---

_Reviewed: 2026-12-20_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

## Correções (2026-12-20)

- **WR-01, corrigido** com a migration `supabase/migrations/20261224000000_mvp_congelado.sql`. Agora estas mudanças apuram antes, com a lista antiga:
  - sair do time;
  - trocar as reservas do jogo;
  - mudar a formação do time;
  - mudar a formação ou o goleiro do esporte.

  Na saída do time, o jogo é travado com `skip locked`, sem esperar, porque o elenco já está preso. Se a presença estiver segurando o jogo nesse momento, ela mesma apura antes. A prova local está em `prova/t-congelado.mjs`:
  - **Com a migration:** 8 de 8 casos passam (os testes ok, mais o preparo de cada caso).
  - **Sem a migration:** 4 casos falham.

  Os testes anteriores e a concorrência também passaram:
  - `prova/t-mvp.mjs`: 94 de 94.
  - `prova/race-mvp.mjs`: 400 rodadas, agora com troca de formação concorrente, com `40P01: 0 em 3674 chamadas`.

  O bloco 1 do `07-verify.sql` ganhou o item 15 (gatilho faltando) e os nomes novos no item 13. Ele dá TUDO CERTO com a migration e lista os 4 gatilhos sem ela.
- **WR-02, corrigido.** `MvpVote` usa `aria-disabled` no lugar de `disabled`, e o voto escolhido continua aceso enquanto salva.
- **WR-03, corrigido.** A coroa tem o texto "MVP da partida" (`CROWN_LABEL`) na linha do elenco e na ficha. Os nomes acessíveis do banco e da vaga do campinho editável também incluem o texto. Isso ganhou um teste em `tests/lineup.test.mjs`.
- **IN-01, corrigido.** `MvpVote` agora recebe `key={gameId}`.

- **Migration 20261224000000_mvp_congelado.sql aplicada no Supabase: sim** (2026-12-20). O usuário respondeu "Aplicado", que é o sinal combinado de que o bloco 1 deu TUDO CERTO.
