---
phase: 02-escalacao
reviewed: 2026-12-10T00:00:00Z
depth: standard
files_reviewed: 12
files_reviewed_list:
  - src/app/globals.css
  - src/app/times/[id]/LeaveTeam.tsx
  - src/app/times/[id]/LineupBoard.tsx
  - src/app/times/[id]/actions.ts
  - src/app/times/[id]/page.tsx
  - src/app/times/actions.ts
  - src/app/times/page.tsx
  - src/components/ConfirmInline.tsx
  - src/components/Pitch.tsx
  - src/components/RosterPanel.tsx
  - src/lib/lineup.ts
  - supabase/migrations/20261211000000_escalacao.sql
  - tests/lineup.test.mjs
findings:
  critical: 0
  warning: 5
  info: 6
  total: 11
  necessity: 0
status: issues_found
fix_status: WR-01..WR-05 tratados (WR-04 parcial), IN-01 e IN-05 parciais; IN-02, IN-03, IN-04, IN-06 abertos
---

# Phase 2: Code Review Report

**Reviewed:** 2026-12-10
**Depth:** standard
**Files Reviewed:** 13 (12 source files plus the test file)
**Status:** issues_found

## Summary

Diff `ef75ddd..HEAD` (src, tests, supabase). `tsc --noEmit` is clean and `npm test` (34 tests) passes on Node 24.18. I did not apply the migration to a database or run the app in a browser. The migration and RLS conclusions come from reading the SQL against `20261209000000_init.sql`.

Confirmed sound:

- **Authorization sits in the database.**
  - The "dono escala" policy now has a `with check`.
  - `UPDATE` is revoked on the whole table and granted only on `position, number, slot`. That closes D-09: `role`, `user_id` and `team_id` can no longer be changed.
  - `SELECT ... FOR UPDATE` inside `set_lineup_slot` still works, because one column-level `UPDATE` grant is enough.
- **The delete policy blocks the owner.** `role <> 'owner'` stops the owner from leaving or being removed, even through direct PostgREST calls.
- **`set_lineup_slot` is correct.**
  - It is `security invoker`, so it also runs under RLS. It checks `is_team_owner` and has `EXECUTE` revoked from `public` and `anon`.
  - The three-step swap never violates `unique (team_id, slot)`, including when the mover starts on the bench.
  - The `FOR UPDATE` locks on the selected row and the occupant make the swap atomic. Two moves to the same empty slot race, and one gets 23505 (see IN-02).
- **Every Server Action does the same checks.** Each calls `getUser()`, validates uuid, slot, position and number, and writes under RLS. `setPosition`, `setNumber` and `removeMember` treat "0 rows" as failure instead of success. No service role is used. The error maps use `Map`/`Array.find`, so the `__proto__` bug from phase 1 (WR-03) does not recur.
- **Next 16 usage is correct.** `params` and `searchParams` are awaited, `cookies()` is awaited, and `revalidatePath` plus `redirect` are used correctly in actions.
- **The phase 1 `.bottomnav` CSS bug (CR-01) is fixed.** The hide rule now comes after the base rule.

Main concerns: network failures in `save()` are uncaught and crash the page (WR-01). Focus is lost after most panel actions, which hurts the keyboard flow that is the heart of this phase (WR-02). Roster order is unspecified, so rows jump after each edit (WR-03). A removed player can rejoin with the old invite link (WR-04). The pitch slot buttons misuse `aria-pressed` (WR-05).

Necessity category: the reference was read. No finding qualifies; the redundant `.neq('role','owner')` and uuid checks are trust-boundary or defense-in-depth layers, so `necessity: 0`.

## Warnings

### WR-01: Rejected Server Action in `save()` crashes the page (no try/catch, no error boundary)

**File:** `src/app/times/[id]/LineupBoard.tsx:100-113`
**Fix status:** Fixed. `save()` agora captura a rejeição e mostra o erro em pt-BR no painel.

**Issue:** `save()` runs `await call()` inside `startTransition(async ...)` with no `try/catch`. If `moveToSlot`, `setPosition` or `setNumber` rejects, the error is rethrown to the nearest error boundary. A rejection happens on a network failure or a 5xx from the action endpoint. For a PWA used on a phone at the court this is the common failure. The repo has no `src/app/error.tsx`, so the user gets Next's default error screen and loses the selection. The generic copy "Verifique a conexão e tente de novo" (`lineup.ts:46`) is only reachable for database errors that come back normally, never for a real connection failure. `ConfirmInline` does catch (`ConfirmInline.tsx:54-58`), so only the panel's save path is exposed.
**Fix:**
```ts
function save(call: () => Promise<LineupResult>, okText: string) {
  startTransition(async () => {
    let res: LineupResult;
    try {
      res = await call();
    } catch {
      res = { ok: false, error: lineupError(undefined) };
    }
    ...
  });
}
```

### WR-02: Keyboard focus is dropped after most panel actions

**File:** `src/app/times/[id]/LineupBoard.tsx:219`, `:251`, `:279`, `:262`
**Fix status:** Fixed. Os controles do painel deixam de usar `disabled` (usam `aria-disabled` e ignoram toques durante o salvamento); o formulário de número usa `key={sel.user_id}`, sem remontar após salvar.

**Issue:** While saving, every destination, position and number control gets `disabled={isPending}`. A disabled element that has focus loses it. Only the pitch-slot path restores it (`focusSlot`, lines 60-64). After pressing a destination or position button, or pressing Enter in the number field, focus falls back to `<body>` and is not restored. Screen-reader and keyboard users then have to find their way back to the panel after each change. For the number form there is a second cause: after a successful save `key={`${sel.user_id}:${sel.number ?? ''}`}` (line 262) changes and the whole `<form>` remounts, which also discards focus. This is the accessibility of the "select, then destination" interaction the phase is about (D-02).
**Fix:** Do not disable controls during the save. Use `aria-disabled` and ignore clicks while `isPending`. Alternatively generalise `focusSlot` to remember the last activated element (by `data-` attribute) and refocus it when `isPending` goes false. For the number form, do not use the number in `key`. Key on `sel.user_id` only, and sync the input with `defaultValue` plus a ref reset on success.

### WR-03: Roster has no `ORDER BY`, so rows jump after every edit

**File:** `src/app/times/[id]/page.tsx:26-29`, `src/components/RosterPanel.tsx:50-51`
**Fix status:** Fixed. Consulta com `.order('joined_at').order('user_id')`.

**Issue:** `team_members` is read without ordering. Starters are sorted by slot, but the bench (`filter(p => !p.slot)`) keeps whatever order Postgres returns. After an `UPDATE` the new row version normally moves in the heap, so an edited player tends to jump to a different position in the bench on the next revalidation. The owner is repeatedly editing, so the row they just changed (position or number) visibly moves under their cursor while the panel stays open. Not a data bug, but a real usability defect in the main flow.
**Fix:** Add a stable order: `.order('joined_at').order('user_id')` on the query, or sort the bench in `RosterPanel` (for example by `joined_at`, which then has to be selected as well).

### WR-04: A removed player can rejoin immediately with the old invite link, and the confirmation copy says otherwise

**File:** `src/app/times/[id]/LeaveTeam.tsx:10`, `supabase/migrations/20261209000000_init.sql:80-89` (`accept_invite`), `src/app/times/[id]/actions.ts:61`
**Fix status:** Partially fixed (por decisão de produto). O comportamento do convite NÃO mudou; só o texto de "Sair do time" (e o UI-SPEC) deixou de prometer que não dá para voltar. A reentrada com link antigo segue possível e fica como decisão futura.

**Issue:** `team_invites` tokens are team-wide, reusable and valid for 7 days. `accept_invite` re-inserts the caller with `on conflict do nothing`. A player the owner removes (ESC-06) can open the invite link they already hold and be back in the team, with no slot or number, within seconds. The leave dialog also promises "só volta com um novo convite", which is not true while any old token is valid. The ratings are gone (D-08), but the removal itself is not enforceable.
**Fix:** Decide the product rule and enforce it in the DB. Options: invalidate the team's open invites when `removeMember` runs (`delete from team_invites where team_id = ...`, which needs an owner delete policy), make tokens single-use, or keep a `removed` list that `accept_invite` checks. At minimum, change the copy to match the real behaviour.

### WR-05: `aria-pressed` on pitch slot buttons in "destination" mode gives wrong semantics

**File:** `src/components/Pitch.tsx:66`
**Fix status:** Fixed. `aria-pressed` só no slot do jogador selecionado.

**Issue:** Every editable slot button gets `aria-pressed`, which is `false` for empty slots and for other players' slots once a player is selected. In that mode the button is an action ("Mandar Bruno para o slot 3, ALA (vago).", from `spotLabel`), not a toggle. Screen readers announce "toggle button, not pressed" on top of that label, which is misleading. The same applies when nothing is selected and the button means "Selecionar" (also not a toggle). `aria-pressed` is only correct for the currently selected player's own slot.
**Fix:** `aria-pressed={p && p.user_id === selectedId ? true : undefined}`. Do not emit the attribute on the other slots.

## Info

### IN-01: Escape handler duplicates `close()`

**File:** `src/app/times/[id]/LineupBoard.tsx:66-85`
**Fix status:** Fixed. Esc chama `close()` via ref e o listener só existe com painel aberto. (Limpar `selected` quando o jogador sai não foi feito: `sel` já é derivado.)

**Issue:** The effect body (lines 76-82) copies the logic of `close()` instead of calling it. Any later change to focus restoration has to be made twice. The effect also stays attached when `selected` points to a player who has since left the team (`sel` is undefined but `selected` is still set).
**Fix:** Reuse `close` through a ref or `useEffectEvent`-style pattern, and clear `selected` when `sel` is missing.

### IN-02: Concurrent same-slot moves report "Verifique a conexão"

**File:** `src/lib/lineup.ts:46-57`, `src/app/times/[id]/actions.ts:26`
**Issue:** If two moves target the same empty slot, the loser gets 23505 from `unique (team_id, slot)`. It is not mapped and falls to GENERIC, which blames the connection. Same for 22023 (invalid slot) and for deadlocks (40P01) on simultaneous swaps. The list refreshes through `revalidatePath` only on `P0002`, so the user also sees stale state.
**Fix:** Map `23505` and `40P01` to something like "Alguém mexeu na escalação ao mesmo tempo. A lista foi atualizada." and call `revalidatePath` for them too.

### IN-03: `removeMember` failure on an already-removed player gives no feedback

**File:** `src/app/times/[id]/LineupBoard.tsx:139-152`, `src/app/times/[id]/actions.ts:79`
**Issue:** If the player was already gone (second device, or they left), the delete matches 0 rows and the action returns `ok: false`. But `revalidatePath` has already dropped them from `players`, so `sel` is undefined and the panel, including its `ConfirmInline` error message, is unmounted. The owner sees the row vanish with neither message nor notice.
**Fix:** Return a distinct `gone` result (as `moveToSlot` does) and set the `notice`.

### IN-04: `/times?ok=saiu&time=...` lets anyone author the text of a trusted alert

**File:** `src/app/times/page.tsx:11-13`
**Issue:** Any link can render a green `role="status"` alert "Você saiu do <up to 40 chars of attacker text>." The text is escaped, so it is not XSS, only content spoofing, but it is trivially avoidable.
**Fix:** Drop the name from the URL and read it from a short-lived cookie, or just show "Você saiu do time.".

### IN-05: Small accessibility and consistency nits

**File:** `src/app/times/[id]/LineupBoard.tsx:175`, `:187`, `:209`, `:243`; `src/components/Pitch.tsx:46`
**Fix status:** Partially fixed. `Pitch` usa `firstName()`. Os demais itens (aria-live duplicado, role redundante, estilos inline) ficam abertos.

**Issue:**
- `ownerHint` is an `aria-live` region and the picker also moves focus to the heading, so a selection is announced twice.
- `role="region"` on a `<section>` with `aria-label` is redundant.
- The destination and position grids use inline `style` objects although CLAUDE.md prefers existing classes (the UI-SPEC lists the allowed new classes, and a grid class is not among them).
- `Pitch` uses `p.name.split(' ')[0]` while everything else uses `firstName()`. With a leading space or double space the slot shows an empty name.
**Fix:** Drop `aria-live` from the hint (or from the focus move), remove the redundant role, move the grids to a class, and use `firstName(p.name)` in `Pitch`.

### IN-06: Mobile bottom sheet may hide the pitch it is supposed to target (not verified in a browser)

**File:** `src/app/globals.css:305-319`
**Issue:** On narrow viewports `.picker` is `position: fixed` and up to `70dvh` tall. The D-02 flow ("with a player selected, tap a pitch slot") needs the pitch visible, but on a short phone the sheet can cover most of it. `.workspace:has(.picker)` adds `70dvh` of bottom padding so the page can be scrolled, but the pitch and the sheet then fight for the screen. Destinations remain reachable inside the sheet, so this is usability, not a blocker.
**Fix:** Check on a 360x640 viewport. If the pitch is mostly covered, cap the sheet lower (for example `45dvh` with inner scroll) or collapse the number and remove sections behind a toggle.

---

_Reviewed: 2026-12-10_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
