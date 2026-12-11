---
phase: 04-varios-esportes-e-painel-admin
reviewed: 2026-12-11T17:25:38Z
depth: standard
files_reviewed: 30
files_reviewed_list:
  - supabase/migrations/20261213000000_esportes.sql
  - src/lib/formation.ts
  - src/lib/sports.ts
  - src/lib/admin.ts
  - src/lib/lineup.ts
  - src/lib/types.ts
  - src/components/Pitch.tsx
  - src/components/RosterPanel.tsx
  - src/components/ConfirmInline.tsx
  - src/components/TopBar.tsx
  - src/components/BottomNav.tsx
  - src/app/admin/actions.ts
  - src/app/admin/page.tsx
  - src/app/admin/esportes/[key]/page.tsx
  - src/app/admin/esportes/[key]/FormationEditor.tsx
  - src/app/admin/esportes/[key]/EntryList.tsx
  - src/app/times/actions.ts
  - src/app/times/page.tsx
  - src/app/times/[id]/actions.ts
  - src/app/times/[id]/page.tsx
  - src/app/times/[id]/LineupBoard.tsx
  - src/app/avaliar/actions.ts
  - src/app/avaliar/page.tsx
  - src/app/perfil/actions.ts
  - src/app/perfil/page.tsx
  - src/app/login/page.tsx
  - src/app/globals.css
  - tests/formation.test.mjs
  - tests/lineup.test.mjs
  - tests/sports.test.mjs
findings:
  critical: 0
  warning: 7
  info: 9
  total: 16
  necessity: 0
status: issues_found
---

# Phase 4: Code Review Report

**Reviewed:** 2026-12-11T17:25:38Z
**Depth:** standard
**Files Reviewed:** 30
**Status:** issues_found

## Summary

Scope: diff `5c7989e..HEAD`, without `.planning/` and `CLAUDE.md`. `npm run typecheck` passes and `npm test` passes (88/88).

**Admin authorization: no gaps found.** All six exported Server Actions in `src/app/admin/actions.ts` and both admin pages call `requireAdmin()` as their first statement. `requireAdmin()` asks the database (`rpc('is_admin')`) and returns 404 for non-admins. There is no service role anywhere. Writes are enforced by RLS plus column grants:
- `sports`, `positions` and `skills` allow insert and update for admins only, with no delete.
- `sport_slots` allows updates to `position` only.
- `admins` has no write grant at all.

Every new definer function (`is_admin`, `sport_team_counts`, `sport_teams_over`, `teams_by_sport`, `sync_sport_slots`) has `search_path = ''`. The read functions filter on `public.is_admin()` and have execute revoked from `anon`. The `team_member_sport` invoker trigger only runs from inside the definer functions `handle_new_team` and `accept_invite`, so `teams` RLS does not hide the row from it.

**Futsal regression: none found.**
- Seeded positions, slots 1..5 and suggestions match the old `SLOT_POSITION`.
- `formationSpots([1,2,1], true)` stays within 1.3 percentage points of the old hard-coded `SPOTS`.
- The "5v5" tag, "Formação 1-2-1", position button order and `set_lineup_slot` semantics are unchanged.
- Existing `team_members.position` and `slot` values satisfy the new composite FKs.

**Main concerns** are in how formation edits interact with existing lineups and in the formation editor's client state:
- Toggling "Tem goleiro" shifts the suggestions but not the players (WR-01).
- Intermediate keystrokes delete suggestions (WR-02).
- `saveFormation` is not atomic (WR-03).
- Skill keys can collide (WR-04).
- Saving the formation silently erases suggestions that point at deactivated positions (WR-06).
- The database enforces `active` for peer ratings and new teams, but not for `team_members.position` or `self_ratings` (WR-07).

## Warnings

### WR-01: Turning "Tem goleiro" on or off shifts the suggestions by one slot but leaves every team's players in place

**File:** `src/app/admin/esportes/[key]/FormationEditor.tsx:82-92`, `src/lib/sports.ts:139-154`, `supabase/migrations/20261213000000_esportes.sql:86-97`
**Issue:** When the goalkeeper box changes, `renumberSuggestions` moves every suggestion by one slot ("as sugestões acompanham a vaga de linha"). On the database side, `sync_sport_slots` only deletes slots above the new total (`slot > new.starters`). `team_members.slot` is never renumbered.

Futsal example, `1-2-1`:
- **Goalkeeper off:** the admin sees slot 1 become FIX. Saving benches the player in **slot 5 (the pivô)** in every futsal team. The confirmation does say "vaga 5". The goalkeeper stays in slot 1, which is now drawn as the first back-line spot.
- **Goalkeeper back on:** the total grows, so there is no confirmation. The player in slot 1 of every team silently becomes the goalkeeper, and everyone else is now one column off from their suggested role.

The suggestions and the players use different rules for what a slot is, so lineups are rearranged in every team of that sport without the admin seeing it.
**Fix:** Pick one rule and apply it to both sides. Either:
- keep suggestions keyed by slot number as well (no shift when the goalkeeper box changes, so the preview matches what will happen to players), or
- renumber `team_members.slot` the same way inside the trigger, in the same transaction. Example for goalkeeper off: `update team_members set slot = null where sport = new.key and slot = 1; update team_members set slot = slot - 1 where sport = new.key and slot > 1;`. Watch the `unique (team_id, slot)`; it may need to be deferrable or updated in order. Also require the confirmation whenever `has_goalkeeper` changes and the sport has teams, not only when the total goes down.

### WR-02: Typing a formation deletes suggestions at intermediate valid values

**File:** `src/app/admin/esportes/[key]/FormationEditor.tsx:71-80` (also `:91`)
**Issue:** `changeText` calls `renumberSuggestions(cur, gk, gk, next.starters)` on every keystroke that produces a valid formation. That function only emits slots `1..starters`, so a shorter intermediate value permanently drops the higher slots from state.

Editing `1-2-1` by backspacing to `1-2` and typing `-1` again: after `1-2` (4 starters) the slot 5 suggestion (PIV) is gone, and when `1-2-1` comes back slot 5 is "Sem sugestão". For `4-4-2`, passing through `4-4` drops slots 10-11.

The goalkeeper toggle has the same problem: off then on always loses the slot 1 suggestion (`out[1] = prevGoalkeeper ? at(1) : null`). If the admin does not notice, the next save writes `null` to `sport_slots`.
**Fix:** Keep the suggestions as entered in a separate, never-truncated state, and compute the visible or submitted map from it:
```tsx
const [picked, setPicked] = useState<Record<number, string | null>>(suggest); // never truncated
const slots = useMemo(() => Object.fromEntries(
  Array.from({ length: total }, (_, i) => [i + 1, picked[i + 1] ?? null])), [picked, total]);
```
If the goalkeeper shift is kept (see WR-01), apply it only when the box is toggled and keep the old slot-1 value so a second toggle restores it.

### WR-03: `saveFormation` is not atomic — the formation and the benching are committed before the suggestions are saved

**File:** `src/app/admin/actions.ts:148-185`
**Issue:** The action runs several separate PostgREST calls:
1. `update sports`, which commits and fires `sync_sport_slots`, so players are benched in every team;
2. reads `positions`;
3. runs one `update sport_slots` per suggestion group.

If step 2 or any step-3 call fails, the action returns "Não foi possível salvar…" even though the formation and the benching are already in the database. It also returns before `revalidatePath('/', 'layout')`, so the editor and every team page keep showing the old formation from cache.

In addition, step-3 updates that affect 0 rows are not checked (there is no `.select()`), unlike every other write in this file.
**Fix:** Move the whole save into one `security invoker` RPC (for example `save_sport_formation(p_sport, p_formation, p_goalkeeper, p_shape, p_suggest jsonb)`) that updates `sports` and `sport_slots` in one transaction and checks `is_admin()` itself. At minimum, call `revalidatePath` before any early return that happens after the `sports` update, and tell the admin that the formation was saved but the suggestions were not.

### WR-04: Skill keys can collide (truncation and cross-sport prefix), causing a false "já existe" and skills that cannot be created

**File:** `src/lib/sports.ts:95-100`, `src/app/admin/actions.ts:211-229`
**Issue:** `skillKey` builds `${sport}_${slug}`, cuts it to 40 characters, and the key must be unique across the whole app (`skills.key` is the primary key). Two collision cases:
- **Truncation:** a sport key can be 30 characters, which leaves 9 characters of slug. For a long sport key, "Finalização" and "Finalização forte" produce the same key.
- **Cross-sport prefix:** sport `futebol` with skill "Society passe", and sport `futebol_society` with skill "Passe", both give `futebol_society_passe`.

The insert then fails with 23505. `addEntry` maps that to `duplicateMsg('habilidade', label)` ("Já existe a habilidade Passe neste esporte."), which is false for the second sport. The admin can only get around it by renaming the skill.
**Fix:** On 23505, retry with a short suffix (for example `_2`, `_3`), or derive the key from a random or sequence suffix instead of the label. Because the key is never shown and never changes, it does not need to look nice. Only report "já existe" when `sameName` matches.

### WR-05: The "Novo esporte" form clears what the admin typed on every server-side error

**File:** `src/app/admin/page.tsx:156-191`, `src/app/admin/actions.ts:47-83`
**Issue:** `createSport` is used as `<form action={createSport}>` and reports every validation result with `redirect('/admin?erro=…')`: the formation codes, `letras`, `repetido` and `generico`. In React 19 a form action resets an uncontrolled form when it finishes, and the redirect also re-renders the page. So the name and formation are cleared and "Tem goleiro" goes back to checked.

There is no client-side check for the formation, so the most common mistake (for example `4-4-2-1-1-1` or `7-3`) always clears the form. `EntryList` and `FormationEditor` avoid `<form action>` for exactly this reason (see their header comments), so this form is inconsistent with the rest of the panel.
**Fix:** Either use `useActionState` and return `{ erro, values }` from the action, re-filling with `defaultValue={state.values.label}`, or use the same `onSubmit` + `startTransition` pattern as `FormationEditor`, with `formationIssue` checked on the client. Keep the server check.

### WR-06: Saving the formation silently erases suggestions that point at deactivated positions

**File:** `src/app/admin/esportes/[key]/page.tsx:61,167-176`, `src/app/admin/esportes/[key]/FormationEditor.tsx:229`, `src/app/admin/actions.ts:164-169`
**Issue:** `sportConfig` drops suggestions for inactive positions before passing them to the editor. The select shows `''` for any suggestion not in `known`, and the server writes `null` for any key that is not active. So any formation save (even just switching Quadra/Campo) erases `sport_slots.position` for every slot whose suggested position is currently deactivated.

Reactivating that position later does not bring the suggestion back. This contradicts the phase rule "Desativado some do app, não do banco". The admin is not warned that the stored suggestion will be erased.
**Fix:** Send the stored suggestion through unchanged when the slot's select was not touched. For example, give the editor the raw `slotsRes.data` and post a hidden `keep.{n}=1`. Alternatively, have the server only update slots whose submitted value differs from the current value, and treat `''` for an inactive stored key as "no change".

### WR-07: `active` is enforced by the database for peer ratings and new teams, but not for player positions or self-ratings

**File:** `supabase/migrations/20261213000000_esportes.sql:117-124`, `src/app/times/[id]/actions.ts:49-66`
**Issue:** The migration adds `k.active` to both `peer_ratings` policies and `s.active` to team creation. `team_members_position_fkey` only checks that the position exists for that sport, not that it is active. `setPosition` accepts any 2-4 letter code.

So an owner whose `/times/[id]` tab was loaded before the admin deactivated "ALA" still sees the ALA button and can save it. Direct API calls work the same way. `self_ratings` ("autoavaliação própria", `for all`) also still accepts inactive skills and skills from any sport.

The UI-SPEC says a deactivated position leaves the position buttons, and CLAUDE.md says the rules live in the database.
**Fix:** Add `with check` conditions, for example:
- on "dono escala": `position is null or exists (select 1 from public.positions p where p.sport = team_members.sport and p.key = team_members.position and p.active)` — but this blocks owners from editing number or slot for players who keep an old position, so only check when the position changes (use a BEFORE UPDATE trigger comparing `old.position` to `new.position`);
- on `self_ratings`: an `exists (… skills k where k.key = self_ratings.skill and k.active)` condition.

## Info

### IN-01: The "Diminuir titulares" question overstates the impact

**File:** `src/lib/sports.ts:239-242`, `src/app/admin/esportes/[key]/FormationEditor.tsx:55,262`
**Issue:** The question uses `teams`, which is the total number of teams in the sport. It reads "Em 12 times, quem está na vaga 5 vai para o banco" even when nobody is in slot 5 anywhere. The server already computes the real number with `sport_teams_over`.
**Fix:** Pass `sport_teams_over(key, n)` (or a per-slot count) to the editor, or reword the text to "Nos times deste esporte, quem estiver…".

### IN-02: A shrink that lands mid-swap gives the wrong error text

**File:** `supabase/migrations/20261213000000_esportes.sql:228-235`, `src/lib/lineup.ts:305`
**Issue:** `set_lineup_slot` checks that `sport_slots` has the slot but does not lock that row. If an admin shrink commits between the check and the `update`, the update fails with 23503 from `team_members_slot_fkey`. `lineupError` maps 23503 to "Essa posição não existe neste esporte.", but the problem is a missing slot, not a missing position.
**Fix:** Add `for share` to the existing-slot check (`select 1 from public.sport_slots … for share`), or map the constraint name to the 22023 text.

### IN-03: Pressing Enter does nothing while the confirmation is required

**File:** `src/app/admin/esportes/[key]/FormationEditor.tsx:114`
**Issue:** When `shrinking` is true, `onSubmit` returns silently. A keyboard user who presses Enter in the formation field gets no feedback and the confirmation does not open.
**Fix:** Open the `ConfirmInline` (for example with a controlled `open` prop) or move focus to its trigger when Enter is pressed while shrinking.

### IN-04: Formation save result may not be announced, and focus can be lost after confirming

**File:** `src/app/admin/esportes/[key]/FormationEditor.tsx:247-256,267-278`
**Issue:**
- The result paragraph is mounted already containing its text (`role="status"` / `role="alert"`). Screen readers often skip `role="status"` regions that appear already filled. `EntryList` handles this correctly with a region that is always mounted.
- `refocus.current = true` is set only after `await send(fd)` returns. If the revalidated props arrive first, `shrinking` becomes false, `ConfirmInline` (which has focus) unmounts, and the effect runs while `refocus` is still false, so focus falls to `<body>`.

**Fix:** Use an always-mounted `sr-only` live region as in `EntryList`. Set `refocus.current = true` before awaiting.

### IN-05: Dead code

**File:** `src/lib/admin.ts:6-10`, `src/lib/formation.ts:51-54`, `src/app/globals.css:236`
**Issue:**
- `isAdmin()` is exported but never imported. `/perfil` calls `rpc('is_admin')` directly.
- `formationError` is only used by tests.
- `.pitch.dense .spot .no { right: -8px; }` repeats the base `.spot .no` value.

**Fix:** Delete them, or use `isAdmin()` in `perfil/page.tsx`.

### IN-06: pt-BR copy inconsistencies

**File:** `src/app/login/page.tsx:87`, `src/app/admin/page.tsx:163,174,177`, `src/app/admin/esportes/[key]/EntryList.tsx:341`
**Issue:**
- The login illustration still says "Notas: 1–10"; the scale has been 40–99 since phase 3.
- The placeholders use "Ex:" while the help text uses "Ex.:".
- The add-skill field is labelled "Sigla" with no "(opcional)", while the edit form says "Sigla curta (opcional)" and the server accepts an empty value.

**Fix:** Change the caption to "Notas: 40–99", use "Ex.:" everywhere, and label the add field "Sigla curta (opcional)".

### IN-07: `/times` treats a failed sports read as "no sports available"

**File:** `src/app/times/page.tsx:22-28,70-89`
**Issue:** The `sports` query error is ignored. A network or RLS failure shows "Nenhum esporte disponível agora. Tente mais tarde." and disables "Criar time", which hides the real failure.
**Fix:** Check `error` and show the generic message (or throw, as the other pages do).

### IN-08: The admin "Times por esporte" list is silently cut at PostgREST `max-rows`

**File:** `src/app/admin/page.tsx:49,131`, `supabase/migrations/20261213000000_esportes.sql:181-191`
**Issue:** `teams_by_sport()` returns every team in the app with no limit. Supabase's default `max-rows` (1000) cuts the result, so the "(N)" header and the groups undercount without any message. `sport_team_counts` stays correct, so the two numbers can disagree.
**Fix:** Paginate, or limit to the latest N per sport and use the counts RPC for the header.

### IN-09: Spots overlap when there are 6 columns (goalkeeper + 5 lines)

**File:** `src/lib/formation.ts:69`, `src/app/globals.css:234-235`
**Issue:** With `k = 6` the columns are `62/5 = 12.4%` apart, about 42 px on a 343 px phone. The `.dense` spot (name pill up to 48 px) is wider than that, so neighbouring slot buttons overlap and long names cover each other. This is allowed by `^[1-6](-[1-6]){0,4}$` with a goalkeeper, for example `1-1-1-1-1` + goalkeeper.
**Fix:** In dense mode, spread the columns wider (for example `x` from 6 to 94) or shrink `.name` to `max-width: 40px`.

---

_Reviewed: 2026-12-11T17:25:38Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
