---
phase: 04-varios-esportes-e-painel-admin
plan: 05
subsystem: admin-panel
status: complete
tags: [admin, esportes, formacao, posicoes, habilidades, server-actions, ESP-02, ESP-03]
requires:
  - "04-01 migration (applied): sports update + sync_sport_slots trigger, sport_slots update(position), positions/skills insert+update grants, rpc sport_teams_over"
  - "04-02 src/lib/formation.ts (checkFormation, formationIssue, FORMATION_COPY, countLabel, previewLabel, formationText, sportConfig) and Pitch preview mode"
  - "04-03 src/lib/admin.ts requireAdmin(), src/lib/sports.ts helpers, editor page + section 01, createSport/saveSportStatus"
provides:
  - "Editor section 02 (FormationEditor): live count, preview Pitch, Quadra/Campo, slot suggestions, shrink confirmation"
  - "Editor sections 03/04 (EntryList): add, inline edit, deactivate/reactivate, Subir/Descer, status region, limit, empty state"
  - "Server Actions saveFormation, addEntry, saveEntry, setEntryActive, moveEntry (all return { ok, msg })"
  - "ConfirmInline optional triggerClassName (default 'btn btn-sm danger')"
affects: []
tech-stack:
  added: []
  patterns:
    - "Admin client islands call Server Actions with onSubmit + useTransition (no <form action>), so typed values survive an error"
    - "Admin actions for client components return AdminResult { ok, msg } with fixed pt-BR text and revalidatePath('/', 'layout')"
    - "Entry kind resolved through a Map ('posicao' -> positions, 'habilidade' -> skills) before any query"
key-files:
  created:
    - src/app/admin/esportes/[key]/FormationEditor.tsx
    - src/app/admin/esportes/[key]/EntryList.tsx
  modified:
    - src/app/admin/actions.ts
    - src/app/admin/esportes/[key]/page.tsx
    - src/components/ConfirmInline.tsx
decisions:
  - "FormationEditor and EntryList submit through onSubmit + useTransition with their own aria-disabled buttons instead of SubmitButton/<form action>: React 19 resets a form after a function action, which would wipe controlled selects/radios and the typed values on error (UI-SPEC: keep what was typed)"
  - "With a shrink pending confirmation, Enter in the formation field does nothing; only ConfirmInline saves (confirm=1). After the confirmed save, focus moves to 'Salvar formação'"
  - "Section heading '02 // Formação' lives in page.tsx (like 03/04); the editor component starts at the field"
  - "addEntry checks duplicates on the app side for both kinds (sigla for positions, case-insensitive name for skills) before the insert; 23505 still maps to duplicateMsg. saveEntry also refuses renaming a skill to another skill's name in the same sport"
  - "setEntryActive success closes the inline edit form and returns focus to 'Editar'"
  - "Move focus: the effect waits until the revalidated list shows the row at its new place before focusing (React moves the li node, which blurs the button)"
  - "EntryList takes no sportActive prop: the last-active guard is server-only (setEntryActive reads sports.active)"
metrics:
  duration: "~30 min"
  completed: 2026-12-11
actuals:
  tokens: 10900
  tasks: 3
  commits: 3
plan_head_before: bcf3442730f4058dbbc342fb4aa7274140b8452a
plan_head_after: 9ea24bc02a9017be611f5ff188d15f24c51269a0
---

# Phase 4 Plan 05: Editor do esporte (formação, posições, habilidades) Summary

The sport editor is now complete, so an admin can configure a whole new sport from `/admin`.

- **Section 02** edits the outfield lines, "Tem goleiro", the Quadra/Campo shape and one suggested position per slot. A live count and a preview pitch update on every change. Saving a smaller formation when the sport has teams asks for confirmation first. The server refuses that save without the confirm flag whenever `sport_teams_over` > 0.
- **Sections 03 and 04** add, rename, deactivate, reactivate and reorder positions and skills. Nothing is ever deleted.

## Tasks

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Tracer: section 02 FormationEditor -> saveFormation -> sports update + sport_slots suggestions | fc1d6b6 | src/components/ConfirmInline.tsx, src/app/admin/actions.ts, src/app/admin/esportes/[key]/FormationEditor.tsx, src/app/admin/esportes/[key]/page.tsx |
| 2 | Sections 03/04: EntryList + addEntry / saveEntry / setEntryActive | 7ced68b | src/app/admin/esportes/[key]/EntryList.tsx, src/app/admin/actions.ts, src/app/admin/esportes/[key]/page.tsx |
| 3 | Reorder: moveEntry + Subir/Descer with focus kept on the moved row | 9ea24bc | src/app/admin/actions.ts, src/app/admin/esportes/[key]/EntryList.tsx |

## What changed

- **ConfirmInline:** new optional `triggerClassName`, defaulting to `'btn btn-sm danger'`. LeaveTeam and LineupBoard are unchanged.
- **saveFormation(sport, FormData):**
  1. `requireAdmin` and `isSportKey`.
  2. Checks the formation with `formationIssue`; problems return FORMATION_COPY text. Then checks the shape with `parseShape`.
  3. Reads the current `starters`. When the new total is lower, it calls `rpc('sport_teams_over')`. If that count is > 0 and `confirm` is not `'1'`, it returns "Recarregue a página e confirme para diminuir os titulares.".
  4. Updates `sports` with formation, has_goalkeeper and shape, using `.select('starters')`. 0 rows maps to 42501.
  5. Writes slots 1..T, one `update({ position }).in('slot', …)` per group. Only active positions of the sport are accepted; anything else is saved as null.
  6. Revalidates and returns "Formação salva: {formação}, {T} titulares.".
- **FormationEditor:**
  - Controlled formation, goalkeeper, shape and suggestion state, keeping the last valid lines.
  - Count line with `aria-live="polite"` (shows "-- titulares" in muted when the formation is invalid).
  - The preview Pitch keeps the last valid drawing at opacity 0.5 while the formation is invalid.
  - Slot selects ("Sem sugestão" + "{SIGLA} · {nome}") resize through `renumberSuggestions`. Toggling the goalkeeper renumbers them.
  - The formation error shows on blur or submit, uses `role="alert"`, and is linked with `aria-describedby` and `aria-invalid`.
  - Result alerts. The ConfirmInline shrink path has focus on "Manter {M} titulares".
- **addEntry / saveEntry / setEntryActive / moveEntry:**
  - Each starts with `requireAdmin()`, then `isSportKey`, the kind Map and `isEntryKey`; `moveEntry` also requires `dir` in {-1, 1}.
  - Every update uses `.select('key')`, so 0 rows maps to 42501. DB errors only ever reach the UI as `adminError` text.
  - addEntry checks: sigla 2-4 letters (stored upper case); name 2..30; skill key `${sport}_${slug}`; duplicates; the 12-active limit. It sets sort = max + 1.
  - setEntryActive blocks deactivating the last active item of an active sport (`lastActiveMsg`) and enforces the limit on reactivation.
  - moveEntry uses `moveOrder` (sort, then key) and writes only the rows whose sort changes.
- **EntryList:**
  - Always-mounted `p.sr-only role="status"`, plus a visible alert with `aria-hidden`.
  - `li.entry` rows show the order number, sigla/short tag, name and "Desativada". Each row has Subir, Descer and Editar buttons, with full accessible names.
  - Inline edit form (`aria-label` "Editar {nome}"):
    - Focus moves to Nome when it opens.
    - Esc and "Cancelar edição" close it and return focus to "Editar".
    - It has "Salvar alteração" and "Desativar"/"Reativar".
  - Add form:
    - Positions: Sigla + Nome. Skills: Nome + optional Sigla.
    - On success it resets and refocuses the first field.
    - It is replaced by the limit text at 12 active items.
  - Empty state copy. Buttons use `aria-disabled` (never `disabled`) and inputs are `readOnly` while a request runs.
- **Editor page:**
  - Reads all positions (sort, then key), sport_slots and all skills (sort, then key).
  - Builds `sportConfig` (throws if it is null).
  - Renders sections 02, 03 and 04 in `div.stack`, max-width 640.

## Verification

- `npm test`: 88 pass, 0 fail. `npm run typecheck`: clean. `npm run build`: green after each task.
- `<automated>` grep chains for Tasks 1-3 all pass:
  - the number of `export async function` equals the number of `await requireAdmin()` (7 = 7);
  - no `upsert(` or `.delete(` appears in the admin actions.
- Acceptance:
  - `triggerClassName` appears 3 times in ConfirmInline.
  - `rpc('sport_teams_over'` appears once.
  - "03 // Posições" appears once in page.tsx.
  - `export async function moveEntry` appears once.
  - `moveEntry(` appears in EntryList.
- Tracer gate (Task 1): the automated verify was re-run end to end and passed before expanding to Tasks 2 and 3.

## Human checks pending (live DB; this executor cannot reach it)

- **Vôlei (no goalkeeper):**
  - Typing "3-3" shows "6 titulares (3-3)" and a preview with 2 columns of 3.
  - Typing "1-0" shows "Cada linha vai de 1 a 6 jogadores." after blur, and the preview dims.
  - Choosing Campo and saving shows "Formação salva: 3-3, 6 titulares.".
- **Futsal with a team that has 5 starters:**
  - Typing "1-2" shows the confirmation "Diminuir para 4 titulares? Em 1 time, quem está na vaga 5 vai para o banco.", with focus on "Manter 5 titulares".
  - Confirming moves the slot-5 player to the bench on the team page.
  - Setting "1-2-1" again brings back an empty slot 5.
- **Positions and skills:**
  - Adding "lev"/"Levantador" shows "Posição LEV adicionada." and focus returns to Sigla.
  - Adding LEV again gives the duplicate message.
  - Deactivating the only position of an active sport is refused.
  - Deactivating and then reactivating "Passe" on Futsal hides it from and restores it to /perfil, /avaliar and the ficha.
- **Reorder:**
  - "Descer Goleiro" keeps focus on the same button and announces "Goleiro foi para o 2º lugar.".
  - Moving it back to the top moves focus to "Descer Goleiro".
- **Visual backstops (360px):** `.entry` wrapping, and the add form wrapping its button below the fields.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Manual submit instead of `<form action>` + SubmitButton (FormationEditor, EntryList add/edit)**
- **Found during:** Task 1, and again in Task 2
- **Issue:** React 19 automatically resets a form after a function `action` completes, on both success and error.
  - In FormationEditor this would desync the controlled selects and radios from the DOM.
  - In EntryList it would erase what the admin typed after an error, which goes against the UI-SPEC rule "mantém o que foi digitado nos campos". The phase-3 SelfRatingForm avoids `<form action>` for the same reason.
- **Fix:** Both components use `onSubmit` + `useTransition` with their own buttons. The buttons use `aria-disabled` and show the same pending text ("Salvando…", "Adicionando…"). The add form calls `form.reset()` only after a success.
- **Files modified:** src/app/admin/esportes/[key]/FormationEditor.tsx, src/app/admin/esportes/[key]/EntryList.tsx
- **Commits:** fc1d6b6, 7ced68b

**2. [Rule 2 - Missing critical] Shrink cannot be submitted with Enter**
- **Found during:** Task 1
- **Issue:** When ConfirmInline replaces the submit button, pressing Enter in the formation field still submits the form implicitly.
- **Fix:** `onSubmit` ignores the submit while a shrink is pending; only the confirmation saves. The server gate still applies.
- **Commit:** fc1d6b6

**3. [Rule 2 - Missing critical] Duplicate skill name on rename**
- **Found during:** Task 2
- **Issue:** The plan checks for duplicate skill names only in addEntry, so renaming a skill could create two skills with the same name.
- **Fix:** saveEntry runs the same case-insensitive check.
- **Commit:** 7ced68b

### Tooling (not committed)
- `node_modules` is a junction to the main checkout.
- For the build runs only, `next.config.ts` had `turbopack.root` set. It was restored with `git checkout -- next.config.ts` and was never committed.

## Known Stubs

None.

## Threat Flags

None beyond the plan's threat model:
- **T-04-26:** `requireAdmin` is the first line of each of the 7 exported actions, and 0-row updates map to 42501.
- **T-04-27:** the kind goes through a Map; `isSportKey`, `isEntryKey` and `dir ∈ {-1, 1}` are checked; suggestions are limited to active position keys.
- **T-04-28:** confirm=1 is required when `sport_teams_over` > 0.
- **T-04-29:** there is no upsert or delete.
- **T-04-30:** only fixed pt-BR text reaches the UI.
- **T-04-SC:** no packages were installed.

## Self-Check: PASSED

- FOUND: src/app/admin/esportes/[key]/FormationEditor.tsx, src/app/admin/esportes/[key]/EntryList.tsx, src/app/admin/actions.ts, src/app/admin/esportes/[key]/page.tsx, src/components/ConfirmInline.tsx
- FOUND commits (ancestors of HEAD): fc1d6b6, 7ced68b, 9ea24bc
