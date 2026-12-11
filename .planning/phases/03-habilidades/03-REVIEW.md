---
phase: 03-habilidades
reviewed: 2026-12-11T10:36:06Z
depth: standard
files_reviewed: 19
files_reviewed_list:
  - supabase/migrations/20261212000000_habilidades.sql
  - src/lib/ratings.ts
  - tests/ratings.test.mjs
  - src/components/SkillRatings.tsx
  - src/components/PlayerSheet.tsx
  - src/components/RosterPanel.tsx
  - src/components/BottomNav.tsx
  - src/components/TopBar.tsx
  - src/app/perfil/actions.ts
  - src/app/perfil/page.tsx
  - src/app/perfil/SelfRatingForm.tsx
  - src/app/avaliar/actions.ts
  - src/app/avaliar/page.tsx
  - src/app/avaliar/PeerRatingForm.tsx
  - src/app/times/[id]/page.tsx
  - src/app/times/[id]/TeamRoster.tsx
  - src/app/times/[id]/LineupBoard.tsx
  - src/app/globals.css
  - docs/DESIGN.md
findings:
  critical: 1
  warning: 4
  info: 10
  total: 15
  necessity: 1
status: issues_found
fix_status:
  fixed_at: 2026-12-11
  fixed: 13
  skipped: 2
  open_for_human: [IN-01, IN-08]
---

# Phase 03: Code Review Report

**Reviewed:** 2026-12-11T10:36:06Z
**Depth:** standard
**Files Reviewed:** 19
**Status:** issues_found

## Summary

Scope: `git diff 5d1746f..HEAD`, excluding `.planning/`. I read the migration against `init.sql` and `escalacao.sql`, and traced every Server Action and every page that reads ratings. `npm test` passes 52/52 and `npm run typecheck` is clean.

**RLS and anonymity hold up.** `peer_ratings` SELECT is limited to `rater_id = auth.uid()`. INSERT and UPDATE both check author, membership of both players and the team's sport (with check). `team_skill_stats()` is `security definer` with `search_path = ''`, uses a fully qualified `auth.uid()` and has EXECUTE revoked from `public, anon`. The view is `security_invoker` with grants reset. I found no query a member can use to read another rater's row: neither the view, the RPC, nor `delete ... returning` on own rows. The small-sample inference leak (T-03-21 / HAB-06) is still an accepted product decision. IN-01 notes that per-skill vote counts and time differencing make it a little wider.

**Main defect: "missing field = delete".** The "Não sei" design treats any skill missing from the posted form as a delete. The pages build that form from reads whose `error` is never checked. A transient read failure, or a stale tab, therefore shows previously saved ratings as "Não sei". The user's next ordinary save then silently deletes them (CR-01).

**Other issues:**
- The "player left the team" error path (SQLSTATE 23503) cannot be reached, because the RLS WITH CHECK fails first.
- Upsert followed by delete is not atomic.
- The vote-count copy undercounts how many colleagues rated.
- Keyboard focus is lost on every submit.

The migration is already applied (e2b2333), so every database fix below must go in a new migration.

## Fix Status

Fixes were applied on top of 6d3aae6, one commit per finding. There is no new migration: the database stays as applied. `npm test` passes 56/56, and `npm run typecheck` and `npm run build` are clean. The build ran in an isolated worktree with the main checkout's `node_modules` junctioned in and a temporary `turbopack.root` that was not committed.

| Finding | Status | Commit | What changed |
|---|---|---|---|
| CR-01 | fixed: requires human verification | 722b29a | `parseRatings`: a missing field leaves the rating unchanged; only an explicit `c.{key}` deletes. `SkillRatings` sends `c.{key}` only for a skill that had a rating when the form mounted or that the user touched. The `/avaliar` and `/perfil` pages throw on a failed rating read. A new pt-BR `src/app/error.tsx` catches it. |
| WR-01 | fixed | 8da0142 | The action reads `team_members` before writing and returns the 23503 text plus `revalidatePath('/avaliar')`. A 42501 on write also revalidates. |
| WR-02 | fixed (partial-report variant, no RPC) | fe472af | The writes are still not atomic. When the delete fails after a successful upsert, both actions revalidate and return the new `PARTIAL_SAVE` text. |
| WR-03 | fixed (copy variant) | 9ca6844 | The ficha, `/perfil` and the team rail now say "Até {n} votos por habilidade". |
| WR-04 | fixed | 8470464 | The submit button stays focusable (`aria-disabled` only), and `onSubmit` ignores submits while pending. |
| IN-01 | skipped (product decision) | n/a | Bring to UAT together with HAB-06. |
| IN-02 | fixed (copy only, RLS unchanged) | af82053 | "Quem usa o app pode ver estas notas; seus colegas as veem na sua ficha." |
| IN-03 | fixed | 31dbb0f | New `SESSION_EXPIRED` text, "Sua sessão expirou. Entre de novo." |
| IN-04 | fixed | 6b9ffb8 | Returns `NOTHING_RATED` when nothing was written or deleted, with a matching client guard. When only clears were applied, shows "Notas da autoavaliação apagadas." |
| IN-05 | fixed | 346cef1 | Always-mounted `sr-only` live regions. The visible `.alert` copies them with `aria-hidden`. |
| IN-06 | fixed | 4d3f1e1 | A `dirty` flag hides the old success message, the "Avaliar {next}" link and the guard after any edit. |
| IN-07 | fixed | 14ed91a | `pointerdown`, Space and Enter on a "Não sei" range set the shown value. |
| IN-08 | skipped (necessity, out of scope) | n/a | Removing the runtime guards is a separate decision about typing. |
| IN-09 | fixed | 8494717 | `startTransition` imported from React, `two()` exported and reused, non-finite `avg_score` filtered on `/times/[id]`. |
| IN-10 | fixed | b8971b6 | Gender-neutral copy ("Autoavaliação", "Autoavaliação: NN", "neste time ({time})"). Added `h1.sr-only.mobile-only` on `/avaliar` for when a colleague is open. |

The UI-SPEC copy and behavior were updated in the same commits as each change.

## Critical Issues

### CR-01: Saved ratings are silently deleted when the form was built from a failed or stale read ("missing = delete")

**Fix status:** fixed: requires human verification (722b29a)

**File:** `src/lib/ratings.ts:26-44`, `src/app/avaliar/page.tsx:151-168,287-291`, `src/app/perfil/page.tsx:234-245,336`, `src/app/avaliar/actions.ts:60-72`, `src/app/perfil/actions.ts:99-106`

**Issue:**
- `parseRatings` puts every allowed skill with no `s.{key}` field into `clear`, and both actions then run `delete ... in('skill', clear)`.
- The form only emits `s.{key}` for skills whose client value is non-null. That value comes from `initialValues(keys, rows)`.
- The rows come from reads whose errors are discarded: `{ data: given }` in `/avaliar` and `{ data: selfData }` in `/perfil`, each followed by `?? []`.
- If the `peer_ratings` or `self_ratings` read fails (timeout, token refresh, PostgREST hiccup), the page renders every skill as "Não sei" and `hadRatings = false`. In `/avaliar` the colleague is also listed as "Pendente".
- The user then rates one skill and submits. The other six previously saved ratings are absent from the form, so they are deleted.

The same lost update happens with no error at all if the form is submitted from a tab loaded before the ratings were saved on another device. The user gets no signal: they see "Avaliação de X salva.", and the deletes change colleagues' averages irreversibly.

**Fix:**
1. Make deletion explicit. Emit a field for clears and treat absence as "unchanged". In `SkillRatings`, when `v === null && initialHad[key]`, render `<input type="hidden" name={`c.${k.key}`} value="1" />`. In `parseRatings`, put a key into `clear` only when `c.{key}` is present, and skip keys with neither field.
2. Never render an editable rating form from a failed read:
```ts
const [{ data: members, error: e1 }, { data: skillRows, error: e2 }, { data: given, error: e3 }, { data: avgs, error: e4 }] = await Promise.all([...]);
if (e1 || e2 || e3 || e4) throw new Error('avaliar: leitura falhou'); // error.tsx / error boundary
```
Do the same for `selfData` and `skillRows` in `src/app/perfil/page.tsx`.

## Warnings

### WR-01: The "colleague left the team" path (23503) cannot be reached; that case shows a misleading error and the list is not refreshed

**Fix status:** fixed (8da0142)

**File:** `src/app/avaliar/actions.ts:54-57,75,82-86`, `src/lib/ratings.ts:56`, `supabase/migrations/20261212000000_habilidades.sql:70-78`

**Issue:**
- PostgreSQL evaluates RLS WITH CHECK (`ExecWithCheckOptions`) before table constraints. Foreign keys are checked later still, as AFTER triggers.
- The INSERT policy requires `exists (team_members ... user_id = peer_ratings.rated_id)`. When the colleague has left, the upsert therefore fails with **42501**, not 23503.
- The user sees "Você só pode avaliar colegas dos seus times." instead of "Esse jogador não está mais no time. A lista foi atualizada.".
- `fail()` only calls `revalidatePath('/avaliar')` for 23503, so the departed colleague stays in the list.

If the user had marked everything "Não sei", the cascade has already removed the rows, `deleted === 0`, and they get "Dê nota a pelo menos uma habilidade.", which is wrong.

The 23503 map entry and the revalidate branch are effectively dead code: only a sub-millisecond race between the policy check and the FK trigger can reach them.

**Fix:** Before writing, check membership in the action. That read is allowed by RLS "membros veem elenco":
```ts
const { data: member } = await supabase.from('team_members').select('user_id')
  .eq('team_id', teamId).eq('user_id', ratedId).maybeSingle();
if (!member) { revalidatePath('/avaliar'); return { ok: false, error: ratingError('23503', 'peer') }; }
```
Alternatively, treat 42501 the same as 23503 in `fail()` and revalidate on both.

### WR-02: Upsert and delete are not atomic; a partial save is reported as a failure and the list is not revalidated

**Fix status:** fixed: partial-save message + revalidate, no RPC (fe472af)

**File:** `src/app/avaliar/actions.ts:43-72`, `src/app/perfil/actions.ts:94-106`

**Issue:** The rated skills are upserted in one PostgREST request and the "Não sei" skills are deleted in a second one. If the delete fails, the upsert stays committed, yet the user sees "Não foi possível enviar a avaliação…". Because of the early `return`, `revalidatePath` is never called, so the colleague's "Nota NN" and the averages stay stale until the next navigation. The database ends up in a state the user was told was not saved.

**Fix:** Do both writes in one statement or transaction. One option is a `security invoker` RPC, e.g. `save_peer_ratings(p_team uuid, p_rated uuid, p_set jsonb, p_clear text[])`, that upserts and deletes in a single function body, so RLS still applies (new migration). At minimum, call `revalidatePath` on every exit after the first successful write.

### WR-03: Vote copy undercounts colleagues ("Avaliado por 1 colega" when two colleagues rated)

**Fix status:** fixed: copy variant (9ca6844)

**File:** `src/lib/ratings.ts:140,145-154`, `src/app/perfil/page.tsx:48`, `src/app/times/[id]/page.tsx:68,144`

**Issue:** `votes` is the maximum per-skill vote count. Because of "Não sei", two colleagues who rated disjoint skills (A only rated "Chute", B only rated "Passe") give `votes = 1`. The ficha then says "Avaliado por 1 colega", `/perfil` says "1 colega avaliou você", and the rail says "Baseado em 1 avaliação dos colegas". The number shown is a vote count, but the copy says it counts people, so in this case it is simply wrong. The function comment ("never reveals distinct raters") explains the choice, but the copy contradicts it.

**Fix:** Either change the copy so it describes what is counted, or return a distinct-rater count:
- Copy: e.g. "Até {n} votos por habilidade" / "Ainda sem notas dos colegas"; the per-skill counts are already in the "Votos" column.
- Distinct count: add `count(distinct rater_id)` per `(team_id, rated_id)` in a new function.

### WR-04: Disabling the focused submit button drops keyboard focus to `<body>` on every save

**Fix status:** fixed (8470464)

**File:** `src/app/avaliar/PeerRatingForm.tsx:126,151`, `src/app/perfil/SelfRatingForm.tsx:68,85`

**Issue:** While pending, both forms set `disabled` on the submit button and on the whole `<fieldset>`. Under the HTML focus-fixup rule, Chromium moves focus off an element that becomes disabled. A keyboard or screen-reader user who presses "Enviar avaliação" therefore ends up at the top of the document. On `/avaliar` they then have to tab back through the TopBar, the team switcher and the whole colleague list to reach "Avaliar {next}". The UI-SPEC sets a focus order; this breaks it after every submit. `aria-disabled` is set as well, but `disabled` wins.

**Fix:** While pending, keep the button focusable: use only `aria-disabled={isPending}` and ignore clicks in `onSubmit` when `isPending`. After success, move focus to the status message (`tabIndex={-1}` + `ref.focus()`) or to the "Avaliar {next}" link.

## Info

### IN-01: Per-skill "Votos" and time differencing widen the accepted inference leak (T-03-21)

**Fix status:** skipped: accepted product decision, take to UAT

**File:** `src/components/PlayerSheet.tsx:69`, `supabase/migrations/20261212000000_habilidades.sql:101-106`
**Issue:** The accepted leak is described as "1-2 votes". The ficha also shows the vote count for each skill. Together with "Não sei", that lets members fingerprint raters: for example, the only person who rates "Goleiro". Any member who reloads before and after a known colleague says "I just rated you" can also recover that colleague's exact score from `n·avg_n − (n−1)·avg_{n−1}`, at any team size. This is still D-01-compliant (no row exposes `rater_id` together with `score`).
**Fix:** Bring this to UAT along with HAB-06. If it matters, hide the per-skill vote counts, or use the same minimum-vote threshold.

### IN-02: `/perfil` copy says only colleagues see self-ratings; any logged-in user can read them

**Fix status:** fixed: copy only (af82053)

**File:** `src/app/perfil/page.tsx:124`
**Issue:** "Seus colegas veem estas notas na sua ficha." The policy "autoavaliação visível" is `using (true)`, so any authenticated user can query anyone's `self_ratings` (accepted decision 2). The copy understates who can see them.
**Fix:** Use "Quem usa o app pode ver estas notas; seus colegas as veem na sua ficha.", or tighten the policy to "self or shares a team" in a new migration.

### IN-03: An expired session is reported as an authorization error

**Fix status:** fixed (31dbb0f)

**File:** `src/app/avaliar/actions.ts:24`, `src/app/perfil/actions.ts:81`
**Issue:** `!user` returns the 42501 text "Você só pode avaliar colegas dos seus times." (and the generic self text for `/perfil`). A user whose session expired gets a wrong explanation and no way to log back in.
**Fix:** Add a fixed `SESSION_EXPIRED` message ("Sua sessão expirou. Entre de novo.") or `redirect('/login?next=/avaliar')`.

### IN-04: The self-assessment form reports "Autoavaliação salva." when nothing was saved

**Fix status:** fixed (6b9ffb8)

**File:** `src/app/perfil/actions.ts:110`, `src/app/perfil/SelfRatingForm.tsx:77-80`
**Issue:** If everything is "Não sei" and nothing existed before, nothing is written, yet the form shows success. `cleared` is computed but never used. This is inconsistent with the peer flow, which returns `NOTHING_RATED`.
**Fix:** Count deleted rows (as the peer action does), and either return `NOTHING_RATED` or show a "notas apagadas" message when `cleared`.

### IN-05: Live regions are mounted together with their text, so announcements are unreliable

**Fix status:** fixed (346cef1)

**File:** `src/app/avaliar/PeerRatingForm.tsx:131-147`, `src/app/perfil/SelfRatingForm.tsx:72-81`
**Issue:** The `role="status"` and `role="alert"` paragraphs are created with their content already inside. NVDA and VoiceOver often skip a live region that is inserted already filled, so the success message may never be read (worse with WR-04).
**Fix:** Always render an empty `<p role="status" aria-live="polite">` container and change only its text.

### IN-06: Success and guard messages stay visible after the user edits again

**Fix status:** fixed (4d3f1e1)

**File:** `src/app/avaliar/PeerRatingForm.tsx:53,110-115,136-147`, `src/app/perfil/SelfRatingForm.tsx:77-80`
**Issue:** After "Avaliação de X salva.", moving a slider leaves the success message (and the "Avaliar {next}" link) visible even though the change is unsaved. `guard` (NOTHING_RATED) also stays until the next submit.
**Fix:** In `onChange`, clear `guard` and keep a `dirty` flag that hides the success block.

### IN-07: Clicking the thumb of a "Não sei" slider does nothing

**Fix status:** fixed (14ed91a)

**File:** `src/components/SkillRatings.tsx:74-84`
**Issue:** When `v === null`, the range still shows its last position `p`. Clicking or tapping the thumb at that same value fires no `input` event, so the skill stays "Não sei". The user has to drag or uncheck the box, which is confusing on mobile.
**Fix:** Add an `onPointerDown` (and `onKeyDown` for Space/Enter) that calls `onChange(k.key, p)` when `v === null`.

### IN-08: Impossible-state guard: `typeof k === 'string'` filters on NOT NULL text columns

**Fix status:** skipped: necessity finding, out of scope

**File:** `src/app/avaliar/actions.ts:37`, `src/app/perfil/actions.ts:87`, `src/app/perfil/page.tsx:256`
**Category:** necessity
**Issue:** `skills.key` is `text primary key` (init.sql) and `teams.sport` is `text not null` (habilidades.sql:41), so these values can never be non-strings. The filters only exist to narrow types on untyped Supabase rows. This is a judgment call: the values come from your own database, not across a trust boundary.
**Fix:** Generate Supabase types (`supabase gen types`) or cast once (`as { key: string }[]`), and drop the runtime filters.

### IN-09: Small code-quality items

**Fix status:** fixed (8494717)

**File:** `src/app/avaliar/PeerRatingForm.tsx:4,62`, `src/app/perfil/SelfRatingForm.tsx:3,44`, `src/app/avaliar/page.tsx:210`
**Issue:**
- `useTransition()` is called only to get `startTransition`, and `isPending` comes from `useActionState`. Import `startTransition` from `react` directly.
- `two()` in `avaliar/page.tsx` duplicates the private `two()` in `ratings.ts:156`.
- `/times/[id]/page.tsx:45` turns `avg_score` into a number without the `Number.isFinite` filter that every other call site uses.
**Fix:** Import `startTransition` directly; export and reuse `two`; filter in the same way everywhere.

### IN-10: Accessibility and pt-BR copy notes

**Fix status:** fixed (b8971b6)

**File:** `src/app/avaliar/page.tsx:131,140`, `src/app/avaliar/PeerRatingForm.tsx:91`, `src/app/avaliar/page.tsx:196`
**Issue:**
- On mobile with a colleague open, `.main.desktop-only` hides the page's only `<h1>`, so the heading outline starts at `h2`.
- "Auto dele" / "Autoavaliação dele" and "dentro do {time}" / "no {time}" assume a masculine player and a masculine team name. The UI-SPEC requires them, but they read wrong for women players and for team names like "Unidas".
**Fix:** Keep an `sr-only` `h1` on mobile. Consider neutral copy such as "Autoavaliação: NN" and "Sua avaliação entra na média de {nome} apenas neste time ({time})."

---

_Reviewed: 2026-12-11T10:36:06Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
