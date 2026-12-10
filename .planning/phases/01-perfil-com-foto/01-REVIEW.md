---
phase: 01-perfil-com-foto
reviewed: 2026-12-10T00:00:00Z
depth: standard
files_reviewed: 23
files_reviewed_list:
  - package.json
  - src/app/globals.css
  - src/app/layout.tsx
  - src/app/login/page.tsx
  - src/app/perfil/PhotoControls.tsx
  - src/app/perfil/actions.ts
  - src/app/perfil/page.tsx
  - src/app/times/[id]/page.tsx
  - src/app/times/page.tsx
  - src/components/Avatar.tsx
  - src/components/BottomNav.tsx
  - src/components/Pitch.tsx
  - src/components/RememberTeam.tsx
  - src/components/SubmitButton.tsx
  - src/components/TopBar.tsx
  - src/lib/avatar-image.ts
  - src/lib/initials.ts
  - src/lib/nav.ts
  - src/lib/profile.ts
  - supabase/migrations/20261210000000_perfil.sql
  - tests/avatar-image.test.mjs
  - tests/initials.test.mjs
  - tests/profile.test.mjs
findings:
  critical: 1
  warning: 8
  info: 6
  total: 15
status: issues_found
---

# Phase 1: Code Review Report

**Reviewed:** 2026-12-10
**Depth:** standard
**Files Reviewed:** 23
**Status:** issues_found

## Summary

Diff `48949a7..HEAD` (src, supabase, tests, package.json). `npm test` (20 tests) and `tsc --noEmit` pass locally on Node 24.

Good points confirmed: no service role anywhere; every Server Action authenticates with `getUser()` and scopes writes with `.eq('id', user.id)` under RLS; the storage path is built on the server (`saveAvatar`/`removeAvatar`) and on the client from the authenticated `userId`, and the existing storage policies pin the first folder to `auth.uid()`; `handle_new_user()` cannot raise on any metadata shape (the name falls back to `'Jogador'`), so sign-up is safe; the `fs_last_team` cookie is only used as a lookup key against the RLS-filtered team list, never as an href.

Main concerns: the bottom nav is not hidden on desktop because of CSS source order (CR-01); the "client never sends the URL" guarantee (D-04) is not enforced by the database (WR-01); the name rule (D-02) is only enforced in the Server Action, not fully in the DB (WR-02); a crafted `?erro=` crashes `/perfil` (WR-03).

Not assessed: the necessity category (the reference file was not loaded for this run), so no `necessity:` count is emitted.

## Critical Issues

### CR-01: Bottom nav is never hidden on desktop (CSS source order)

**File:** `src/app/globals.css:81` and `src/app/globals.css:243`
**Issue:** `.bottomnav { display: none; }` sits inside the `@media (min-width: 1024px)` block at line 81, but the base rule `.bottomnav { ... display: grid; ... }` is declared later, at line 243. Both have identical specificity (one class), so the later `display: grid` wins at every width. The fixed 64px bar therefore shows on desktop too, overlaying the page bottom; the `.frame:has(.bottomnav)` padding only applies below 1024px, so on desktop it also covers content. This contradicts the doc comment ("some a partir de 1024px") and D-09/PERF-04 (mobile bar).
**Fix:** Put the hide rule after the base rule (or move the base rule above the media query):
```css
/* after the .bottomnav base rules, near line 258 */
@media (min-width: 1024px) {
  .bottomnav { display: none; }
}
```
and remove the line at 81.

## Warnings

### WR-01: avatar_url accepts any URL; D-04 is not enforced by the database

**File:** `supabase/migrations/20261210000000_perfil.sql:41` (also `src/app/perfil/actions.ts:30-31`, `supabase/migrations/20261209000000_init.sql:144`)
**Issue:** `saveAvatar` builds the URL on the server "so the client never chooses it", but RLS policy "edita o próprio perfil" allows updating every column. Any logged-in user can call PostgREST directly with the anon key and set `profiles.avatar_url` to an arbitrary external URL. The trigger also copies `raw_user_meta_data->>'avatar_url'` unvalidated, and for e-mail sign-up that metadata is user-supplied (`signUp` options.data). Profiles are readable by every authenticated user and `<Avatar>` renders the value in an `<img>`, so a hostile URL becomes a tracking pixel (IP/UA leak) or unwanted image for every teammate who opens a team page.
**Fix:** Constrain the column in the same migration, for example accept only the project's storage origin or Google's photo host, and apply the same check in the trigger:
```sql
alter table public.profiles add constraint profiles_avatar_url_ok
  check (avatar_url is null
         or avatar_url ~ '^https://(<project-ref>\.supabase\.co/storage/v1/object/public/avatars/|lh3\.googleusercontent\.com/)');
```
(Or null out `avatar_url` in the trigger unless it matches, so sign-up never breaks.)

### WR-02: Name rule not fully enforced in the DB; JS and SQL trim differently

**File:** `supabase/migrations/20261210000000_perfil.sql:57` (also `src/lib/profile.ts:9`)
**Issue:** `check (char_length(name) between 2 and 40)` accepts `'  '` (two spaces), `' a'` or two NBSPs written directly through PostgREST, so D-02 ("trimmed, 2 to 40") exists only in `cleanName`. The trigger's `btrim(..., E' \t\r\n')` also does not strip NBSP/Unicode spaces that JS `trim()` strips, so an e-mail sign-up named with two NBSPs gets a blank-looking name that `cleanName` would reject. Blank names then render as an empty `<h1>` and the `initials()` fallback `?`.
**Fix:** Make the constraint carry the trim rule:
```sql
alter table public.profiles add constraint profiles_name_len
  check (name = btrim(name) and char_length(name) between 2 and 40);
```
(step 2 of the migration already trims existing rows) and, in the trigger, use `regexp_replace(n, '^\s+|\s+$', '', 'g')` so the Unicode definition of whitespace matches.

### WR-03: `/perfil?erro=__proto__` crashes the page (prototype lookup on message maps)

**File:** `src/app/perfil/page.tsx:35-36`
**Issue:** `ERROS[erro]` / `OKS[ok]` index plain objects with an attacker-controlled key. `?erro=__proto__` returns `Object.prototype`, which is then rendered as a React child ("Objects are not valid as a React child") and the route returns a 500; `?erro=constructor`/`toString` returns a function child. A crafted link breaks `/perfil` for whoever opens it. The comment claims "só códigos fixos viram texto", which is not true for inherited keys.
**Fix:**
```ts
const erroMsg = erro && Object.hasOwn(ERROS, erro) ? ERROS[erro] : undefined;
const okMsg = ok && Object.hasOwn(OKS, ok) ? OKS[ok] : undefined;
```
(or declare the maps with `Object.create(null)` / `Map`).

### WR-04: Storage policies do not enforce the fixed object name or any size bound

**File:** `supabase/migrations/20261210000000_perfil.sql:69-72` (policies in `20261209000000_init.sql:179-184`)
**Issue:** Policies only check the first folder equals `auth.uid()`. A user can upload any number of objects with any name under `avatars/<uid>/` (not only `avatar.webp`, contradicting D-04), each up to the 5 MB bucket limit, to a public bucket. The 5 MB limit is the input limit; the processed blob is 256x256 (tens of KB). Orphans are never cleaned (`removeAvatar` only deletes `avatar.webp`).
**Fix:** In a new migration, recreate the insert/update/delete policies with `name = auth.uid()::text || '/avatar.webp'` and lower the bucket `file_size_limit` to something like 512 KB (the encoded 256x256 image is far below that).

### WR-05: Accessible name of the profile link hides the visible text (WCAG 2.5.3)

**File:** `src/components/TopBar.tsx:30`
**Issue:** `aria-label="Meu perfil"` replaces the link's content, but the visible label is the user's first name. The accessible name does not contain the visible text, so speech-control users saying the name cannot activate it, and screen readers never announce which account is shown.
**Fix:** Drop the `aria-label` (the avatar is decorative and the first name is visible text) or use a name that includes the visible text, e.g. `aria-label={`Meu perfil, ${firstName}`}`.

### WR-06: Second file can be picked while the first is still being processed

**File:** `src/app/perfil/PhotoControls.tsx:61-88`
**Issue:** `busy` stays `'idle'` while `toAvatarBlob(file)` runs (decode + canvas, which can take noticeable time on large photos), so the file input is still enabled. Choosing another file starts a second concurrent `onPick`; two uploads race to the same `avatar.webp` path with upsert and the first one to finish sets `busy` back to `'idle'` while the other is still uploading. The final photo is whichever request lands last, not necessarily the last one chosen.
**Fix:** Set `setBusy('upload')` before `toAvatarBlob` (after validation) and reset it in a single `finally` that also covers the early-return error path.

### WR-07: Focus loss and non-announced messages after removing a photo

**File:** `src/app/perfil/PhotoControls.tsx:56`, `:165-171`
**Issue:** After a successful removal, `setConfirming(false)` unmounts the focused "Remover foto" button in the confirm group and, because `avatarUrl` becomes null after `router.refresh()`, the original "Remover foto" button disappears too. The `cancelled` ref only restores focus for the cancel path, so focus falls to `<body>` and keyboard/screen-reader users lose their place. Success messages (`role="status"`) are inserted into the DOM together with their text, which many screen readers do not announce (live regions should exist before content changes). The confirm group also has no Escape-to-cancel.
**Fix:** After remove, focus the "Enviar foto" input/label (or the status text with `tabIndex={-1}`); render one persistent `<p role="status" aria-live="polite">` and put both the upload progress and success text in it; handle `onKeyDown` Escape to cancel.

### WR-08: `npm test` requires a newer Node than `engines` declares

**File:** `package.json:10` (and `:25`), `tests/*.test.mjs`
**Issue:** The tests import `../src/lib/*.ts` directly under `node --test`, which only works with built-in TypeScript type stripping (Node 22.18+/23.6+/24). `engines` allows `>=20.9.0`, where the suite fails with `ERR_UNKNOWN_FILE_EXTENSION`. It passes here only because the local Node is 24.
**Fix:** Raise `engines.node` to `>=22.18.0` (or document it), or run the tests through `node --experimental-strip-types` / `tsx` in the script.

## Info

### IN-01: Storage-limit statement is in the same transaction as the schema change

**File:** `supabase/migrations/20261210000000_perfil.sql:69-72`
**Issue:** `update storage.buckets` shares one `begin/commit` with the check constraint and trigger. If the storage statement fails (column names, privileges), the whole migration rolls back, including the name rule; the header comment even tells the operator to delete the statement by hand. Also leaves `file_size_limit`/mime config outside versioned, repeatable form.
**Fix:** Move the bucket update to its own migration (or wrap it so a failure does not roll back the profile rule).

### IN-02: Old avatar flashes after a successful upload

**File:** `src/app/perfil/PhotoControls.tsx:99-108`
**Issue:** `router.refresh()` is not awaited, and `finally` immediately revokes the preview and sets `preview` to null, so the old photo (or initials) shows until the refreshed props arrive.
**Fix:** Keep the preview until `avatarUrl` changes (e.g. clear it in an effect keyed on `avatarUrl`), or use `startTransition` and clear when the transition ends.

### IN-03: Redundant pending styling in SubmitButton

**File:** `src/components/SubmitButton.tsx:19-21`
**Issue:** The button sets `disabled`, `aria-disabled` and an inline opacity/cursor style, while the new global rule `.btn:disabled, .btn[aria-disabled='true']` already does this. Duplicated, and `aria-disabled` is redundant with `disabled`.
**Fix:** Remove the inline `style` and `aria-disabled`.

### IN-04: Writes are not verified

**File:** `src/app/perfil/actions.ts:21`, `:30-35`
**Issue:** `updateName` reports "Nome salvo" even when zero rows were updated (missing profile), and `saveAvatar` writes a public URL without checking that the object exists (a user can store a URL that 404s; the Avatar fallback masks it).
**Fix:** Add `.select('id').single()` on the update and check the result; optionally `storage.from('avatars').list(user.id, { search: AVATAR_FILE })` before saving.

### IN-05: Profile page uses `.single()` and has no fallback for a missing profile

**File:** `src/app/perfil/page.tsx:28`
**Issue:** If the profile row is missing, `name` becomes `''` and the page renders an empty `<h1>` and an empty name field (that then fails the 2-character rule). `TopBar` uses `maybeSingle()` and a `'Jogador'` fallback, so the two disagree.
**Fix:** Use `maybeSingle()` and the same `'Jogador'` fallback.

### IN-06: Small semantic and naming nits

**File:** `src/app/perfil/PhotoControls.tsx:139`, `src/components/BottomNav.tsx:64`, `src/lib/avatar-image.ts:9`
**Issue:** `aria-disabled` on a `<label>` and on a plain `<span>` has no accessibility semantics without a role (the "Avaliar em breve" item is announced as plain text, which is acceptable, but the attribute is misleading); a JPEG blob (Safari fallback) is stored as `avatar.webp`; `via` in `page.tsx:32` reads `app_metadata.provider`, which is only the first provider for linked accounts.
**Fix:** Drop the meaningless `aria-disabled`s (the CSS already targets the real `disabled` input); name the file `avatar` or document the mismatch; use `app_metadata.providers` if linked accounts matter.

---

_Reviewed: 2026-12-10_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
