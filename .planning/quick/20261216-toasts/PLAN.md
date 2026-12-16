# Quick: mensagens viram toasts

**User (2026-12-16):** "agora precisamos que as mensagens de erro, alerta, sucesso e qualquer outra, seja feitas atraves de toastys, e com as cores de acordo com o que está acontecendo, agora que testei o disparo de email, a mensagem veio com um fundo vermelho, sendo que foi sucesso, então vamos trocar as mensagens por toastys"

**Root cause of the bug:** `src/app/login/actions.ts` sends every outcome through one helper that redirects with `?erro=<free text>`, so the sign-up success ("Confira seu email…") comes back as `?erro=` and `login/page.tsx` draws it as a red `.alert`. The page also renders whatever text is in the URL, and Supabase's English `error.message` reaches the screen.

Before writing code, read `node_modules/next/dist/docs/app/getting-started/linking-and-navigating.md` (section "Native History API") and `node_modules/next/dist/docs/app/api-reference/functions/use-search-params.md` (AGENTS.md). Do not add a dependency (CLAUDE.md). All UI text is pt-BR.

## Rules (apply to every call site)

- **Toast** = the result of something the user just did. **Inline** = text about a field, a persistent state, a failed load or an empty state (see "Stays inline" below).
- What each kind means:
  - `success`: the action is done.
  - `error`: the action failed on the server or the network.
  - `warning`: a check in the browser stopped the action before any request; or the action only partly worked (`sugestoes`); or something needs attention (e-mail not confirmed, rate limit, player no longer on the team, presence list changed).
  - `info`: neutral, nothing saved yet (draw done but not saved, "Link pronto. Toque de novo para enviar.").
- Colors (flat, no shadow, DESIGN.md). Every toast has a 1px border in the kind color and a light background. The label (`.label`, 11px caps) uses the kind's dark text color. The message uses `--on-surface`. Measured label contrast on each background is at least 4.5:1:

| kind | label (pt-BR) | border | background | label color | contrast |
|---|---|---|---|---|---|
| success | Sucesso | `--success` #047857 | `--success-container` #d1fae5 | `--success` | 4.8:1 |
| error | Erro | `--error` #dc2626 | `--error-container` #fef2f2 | `--on-error-container` #b91c1c | 5.9:1 |
| warning | Atenção | `--warning` #d97706 | `--warning-container` #fef3c7 | `--on-warning-container` #92400e | 6.4:1 |
| info | Aviso | `--info` #1d4ed8 | `--info-container` #dbeafe | `--info` | 5.5:1 |

- Each toast shows a word label as well as a color, so the kind does not depend on color alone (WCAG 1.4.1). Text is plain React text: no `dangerouslySetInnerHTML`. Text from the URL is never shown, only fixed codes mapped to text. The one exception already exists: the team name in `/times?ok=saiu&time=`, cut to 40 characters.
- Every `?ok=` and `?erro=` toast is shown once, and then the parameter is removed from the address. A refresh or going back never shows it again. The same message twice in a row (for example saving the name twice) shows twice.

## Task 1 (tracer): toast system + sign-up message, end to end

Files: `src/lib/toast.ts`, `src/lib/login.ts`, `tests/toast.test.mjs`, `tests/login.test.mjs`, `src/components/Toaster.tsx`, `src/components/Flash.tsx`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/login/actions.ts`, `src/app/login/page.tsx`, `src/app/auth/callback/route.ts`.

1. **`src/lib/toast.ts`** (pure, no runtime imports; the tests import it straight from `node --test`):
   - `ToastKind` = `'success' | 'error' | 'warning' | 'info'`. `Toast = { id: number; kind; text }`. `TOAST_LABEL` (the labels in the table). `TOAST_MAX = 3`.
   - `toastDuration(kind, text)`: `min(20000, max(MIN[kind], 80 ms × characters))`, with MIN success 5000, info 6000, warning 8000, error 10000. Error toasts stay up the longest, and long text gets more time to read.
   - `pushToast(list, toast, max = TOAST_MAX)`: returns a new array. A toast with the same kind and text that is already showing is removed. The new toast goes at the end (new id, so screen readers read it again and its timer restarts). If there are more than `max`, the oldest is dropped. The input array is never changed.
   - `toastUrgent(kind)`: true for `error` and `warning`.
   - `stripParams(search, keys)`: removes every occurrence of the given keys. Other parameters keep their order and their encoding. Accepts input with or without a leading `?`. Returns `''` or `'?…'`.
2. **`src/lib/login.ts`** (pure; may only use `import type` from `./toast`). Use a `Map` so codes like `__proto__` never match. Codes and texts:
   - `erro`:
     - `credenciais` (error) "E-mail ou senha inválidos."
     - `confirmar` (warning) "Confirme seu e-mail antes de entrar. O link de confirmação está na sua caixa de entrada."
     - `existe` (error) "Já existe uma conta com esse e-mail. Entre com sua senha ou com Google."
     - `senha` (error) "Senha fraca. Use pelo menos 6 caracteres."
     - `email` (error) "E-mail inválido. Confira e tente de novo."
     - `limite` (warning) "Muitas tentativas seguidas. Espere alguns minutos e tente de novo."
     - `cadastro` (error) "Não foi possível criar a conta. Tente de novo."
     - `google` (error) "Não foi possível entrar com Google. Tente de novo."
     - `link` (error) "Não foi possível entrar por esse link. Ele pode ter expirado: entre de novo."
   - `ok`: `confirme-email` (success) "Conta criada! Enviamos um link de confirmação para o seu e-mail. Abra o link para entrar."
   - `loginFlash(ok, erro)` returns `{ kind, text } | null`. `erro` wins when both are present. Anything that is not a string, or not a known code, returns null.
   - `signInCode(code)`: `email_not_confirmed` → `confirmar`, `over_request_rate_limit` → `limite`, anything else → `credenciais`.
   - `signUpCode(code)`: `user_already_exists` → `existe`, `weak_password` → `senha`, `email_address_invalid` → `email`, `over_email_send_rate_limit` and `over_request_rate_limit` → `limite`, anything else → `cadastro`. These names come from `@supabase/auth-js` `ErrorCode`.
3. **Tests first** (`tests/toast.test.mjs`, `tests/login.test.mjs`, same style as `tests/profile.test.mjs`):
   - Durations: each kind's minimum, the cap, and that error ≥ 10000.
   - `pushToast`: appends; replaces the same kind and text (new id at the end, same length); keeps the same text when the kind differs; drops the oldest above the cap; never changes its input.
   - `toastUrgent`.
   - `stripParams`: keeps other parameters such as `next` and `modo`; removes repeated keys; keeps encoded values; empty input gives `''`.
   - `loginFlash('confirme-email', undefined)` has kind `success`. This is the regression test for the red success message.
   - `erro` wins over `ok`. Unknown codes, `__proto__`, arrays and the old free text "Email ou senha inválidos" all return null.
   - Every mapping in `signInCode` and `signUpCode`.
4. **`src/components/Toaster.tsx`** (`'use client'`). Exports `ToastProvider` and `useToast()`.
   - `useToast()` returns a stable object `{ show(kind, text), success, error, warning, info, dismiss(id) }`. It throws when used outside the provider.
   - State goes through `pushToast`. Ids come from a counter held in a ref.
   - When `usePathname()` changes, clear all toasts during render (the "store the previous value in state" pattern, not an effect). A child `Flash` runs its effect before the parent's effects, so clearing in an effect would wipe the toast the new page just added. This rule also stops an old login error from showing after a successful login.
   - Accessibility, following the IN-05 pattern already in the app:
     - Two `sr-only` live regions are always mounted: `role="status" aria-live="polite"` for success and info, `role="alert"` for error and warning (`toastUrgent`). Each holds one `<p key={id}>` per toast, reading "Label: text".
     - A visible list `<div className="toasts">`, newest first. Each toast is `<div className="toast {kind}">` with the label and text in a `<p aria-hidden="true">`, and a close button `type="button" className="toast-close" aria-label={`Fechar aviso: ${text}`}` showing "×".
     - A toast never takes focus.
   - Timers: each toast closes after `toastDuration`. While the pointer is over the list or focus is inside it, timers are paused. Use `onPointerEnter`/`onPointerLeave` and `onFocus`/`onBlur`; onBlur only resumes when `relatedTarget` is outside the list. When the pause ends, the timer starts over with the full duration.
5. **`src/components/Flash.tsx`** (`'use client'`). Signature: `Flash({ kind, text, keys = ['ok', 'erro'] })`.
   - Renders `<Suspense fallback={null}>` around an inner component that uses `useSearchParams()` and `useToast()`.
   - Effect, depending on the search params and `keys.join()`: read `new URL(window.location.href)`. If none of the `keys` is present, return. Otherwise call `toast.show(kind, text)`, then `window.history.replaceState(null, '', pathname + stripParams(search, keys) + hash)`.
   - Reading `window.location` (not the props) is what makes refresh, back and StrictMode's double effect safe. Depending on the search params is what makes a second redirect to the same `?ok=` fire again.
6. **`src/app/layout.tsx`**: wrap `{children}`, `<InstallPrompt />` and `<RegisterSW />` in `<ToastProvider>`.
7. **`src/app/globals.css`**:
   - Add to `:root` the tokens from the table (`--success-container`, `--error-container`, `--on-error-container`, `--warning`, `--warning-container`, `--on-warning-container`, `--info`, `--info-container`).
   - `.alert` text uses `--on-error-container` and its background uses `--error-container` (the current #dc2626 on #fef2f2 is 4.4:1).
   - Add `.alert.warn`, colored with the warning tokens.
   - `.toasts`: `position: fixed; z-index: 45`. That is above the topbar (20), bottom nav (30), install card (25) and picker (40), and below the drag ghost (50).
     - `top: calc(env(safe-area-inset-top) + var(--gs))`.
     - Left and right: `calc(env(safe-area-inset-left/right) + var(--gs))`.
     - `max-width: 480px; margin-inline: auto`.
     - A column with `gap: var(--gs)` and `pointer-events: none`.
     - Toasts sit at the top, so they never cover the bottom nav, the picker sheet or the install card, and the on-screen keyboard does not hide them.
   - `.toast`: `pointer-events: auto`, flex row, padding `var(--gs) var(--gs) var(--gs) var(--gm)`, 1px border, `--r-md` corners, `overflow-wrap: anywhere`, one modifier class per kind.
   - `.toast-close`: at least 44×44px, no border, focus ring `--accent`.
   - `@keyframes toast-in`: opacity plus `translateY(-8px)`, 100ms ease-out. Under `@media (prefers-reduced-motion: reduce)`, set `.toast { animation: none; }`; the global rule only turns off transitions.
   - Remove the `.alert.ok` rule. No inline success remains after Task 5.
8. **Login fix**:
   - `actions.ts`: replace the free-text redirect helper with one that only puts fixed codes in the URL:
     - `signIn` errors: `?erro=${signInCode(error.code)}`.
     - `signUp` errors: `?erro=${signUpCode(error.code)}&modo=cadastro`, so the form stays on "Criar conta".
     - `signUp` with no session (the e-mail was sent): `?ok=confirme-email`. **This is the bug fix.** No `modo`, so the "Entrar" tab opens.
     - Google: `?erro=google`.
     - Always keep `next`.
   - `page.tsx`: add `ok` to the props. Render `{flash && <Flash kind={flash.kind} text={flash.text} />}` from `loginFlash(ok, erro)`. Delete the `<p className="alert" role="alert">` line.
   - `auth/callback/route.ts`: redirect to `/login?erro=link&next=…` (with the safe `next`), not to the free-text error.

Verify: `npm test` and `npm run typecheck` pass. With `npm run dev`:
- `/login?ok=confirme-email&next=/times` shows a green "Sucesso" toast, and the address becomes `/login?next=/times`.
- Refresh and Back do not show it again.
- `/login?erro=credenciais` is red.
- `/login?erro=Email%20ou%20senha` shows nothing.
- A real sign-up with a new e-mail shows the green toast.

Commit.

## Task 2: other pages that redirect with `?ok=` / `?erro=`

Each page keeps its own fixed-code maps. They now return `{ kind, text } | null` for a `<Flash>`, not an inline `<p>`.

- `src/app/perfil/page.tsx`: `OKS` → success, `ERROS` → error. Remove the two `alert` paragraphs at the "Seu nome" form.
- `src/app/times/page.tsx`:
  - `ok=saiu` → success. Error codes → error. Use `keys={['ok', 'erro', 'time']}`.
  - Keep the `auto` redirect condition as it is.
  - "Nenhum esporte disponível agora…" becomes `className="alert warn"` with no `role`. It is an empty state.
  - The failed sports load (`.alert`) and the `gamesFailed` line stay inline.
- `src/app/convite/[token]/page.tsx`: `erro=entrar` → error. Remove the inline alert.
- `src/app/admin/esportes/[key]/page.tsx`:
  - `createdMsg` and `statusOk` → success, `statusErro` → error. Keep the existing whitelists of codes, `adminOk` and `adminErro`.
  - Remove the three alert paragraphs.
  - `NewSportForm` already pushes `?ok=criado`, so it needs no change here.
- `src/app/admin/times/page.tsx`: `{ok === 'apagado' && <Flash kind="success" text="Time apagado." />}`.
- `src/app/admin/times/TeamSearch.tsx`: drop the `deleted` prop, the notice, its ref, its focus effect and `onSubmitCapture`.

Verify: typecheck passes. In dev:
- Save the name on `/perfil` twice: two green toasts, and the address goes back to `/perfil`.
- Leave a team: the green toast includes the team name.
- In `/admin`, create a sport, save its status, and try to activate an incomplete sport (red).

Commit.

## Task 3: shared client components

In each component, call `const toast = useToast()` and remove the message state, the `sr-only` result region and the visible `.alert` / `.alert ok`.

- `src/components/ConfirmInline.tsx`: when the component has its own trigger and `onConfirm` returns a non-empty string, call `toast.error(message)`. Remove the `error` state and its paragraph. An empty string only closes; `GameBoard.finish` relies on this. In `onClose` mode, keep passing the message to `onClose`.
  - This covers `LeaveTeam`, `DeleteTeam`, `InvitesTab`, `PeerNotes`, `AccessCard`, `GameBoard`, `LineupBoard`, `FormationEditor`, `TeamFormationForm` and `DrawSection`.
- `src/components/PhotoControls.tsx`:
  - Type, size and read problems → warning.
  - Upload or remove failure → error.
  - "Foto atualizada." and `copy.removed` → success.
  - Keep the "Enviando foto…" status line.
- `src/components/ShareButton.tsx`: copied → success. Failed or retry → error. Remove `note` and its span.
- `src/components/InviteButton.tsx`: copied → success. Retry → info. Failure to create the link → error. Remove `note` and its span. Keep the manual link input.
- `src/components/RatingsOpen.tsx`: in `save`, call `toast.show(r.ok ? 'success' : 'error', r.msg)`. When `onClose` gets an error, call `toast.error(ratingsOpenError(undefined))`. Remove `result`. Keep the focus handling.
- `src/app/perfil/SelfRatingForm.tsx`:
  - Call the toast inside the `useActionState` action wrapper, after the await and in the `catch`: success with `SELF_CLEARED` or `SELF_SAVED`, or error. Do not use an effect, so StrictMode cannot fire it twice.
  - `NOTHING_RATED` → warning in `onSubmit`.
  - Remove `guard`, `dirty`, the two live regions and the alerts.
- `src/app/avaliar/PeerRatingForm.tsx`: same as above, with `peerSaved(first, cleared)`. Keep the `dirty` logic only to show the "Avaliar {next}" link after a save. That link stays inline: it is the next step, not a message.

Verify: typecheck passes. In dev:
- On `/perfil`, save the self-rating twice (two toasts). Submitting with no rating shows a yellow toast.
- Upload a `.gif`: yellow toast.
- Copy an invite: green toast.

Commit.

## Task 4: team boards

- `src/components/GameBoard.tsx`:
  - Remove `problem`, the `alert` element and its three uses.
  - `refused(msg)` → `toast.error(msg)`, keeping its focus move.
  - `goneText(name)` → warning.
  - The `onFail` that opens a game → error.
  - Results → success: `myStatus`, `theirStatus`, "Jogo cancelado.", "Jogo encerrado.", and `saved('aberto' | 'atualizado', …)`.
  - The status region now only ever holds "Salvando…"; clear it when the result arrives.
  - The `GAME_STARTED` note always shows while the game has started.
- `src/components/GameForm.tsx`: remove the `alert` prop (type and render). The field `issue` paragraph tied to the field through `aria-describedby` stays.
- `src/components/GameStrip.tsx`:
  - Remove `problem`, the `at`/`moment` match and the `visibilitychange` effect.
  - The line reads "Salvando…" while saving, otherwise `mySituation(live)`.
  - `onDone` → `toast.success(myStatus(…))` or `toast.error(r.msg)`.
  - Return null when there is no live game, no cancelled game and no `canOpen`.
- `src/components/DrawBoard.tsx`:
  - Remove `error`, `status`, `said` and `say`.
  - `presenceIssue` → warning.
  - `DRAW_DONE` → info.
  - `DRAW_SAVED` → success.
  - A save failure whose `r.msg === DRAW_PRESENCE` → warning; any other failure, or `leftText(gone)`, → error.
  - The status region that is always mounted keeps only `{stale && <p className="alert warn">{DRAW_PRESENCE}</p>}`.
- `src/app/admin/times/[id]/DrawSection.tsx`:
  - `DRAW_CLEARED` → success.
  - Remove `cleared`.
  - Keep the `tabIndex={-1}` div as the focus target, without `role` or `aria-live`.
- `src/components/lineup/LineupBoard.tsx`:
  - Remove the `Message` type and the `message`, `notice` and `dropped` states.
  - Every `{kind: 'ok'}` → success, every `{kind: 'erro'}` → error. The `gone` case and the client-side number check → warning.
  - `closeFormation(saved)` → success. A failed `chooseTeams` → error. A removed player gives "{name} saiu do elenco." as success.
  - `hint()` falls back to `ownerHint(...)`.
  - The picker's status line keeps only `isPending ? 'Salvando…' : ''`. The drag hint line stays.
- `src/components/TeamFormationForm.tsx`:
  - The format check (`FORMATION_COPY`) stays inline as `.alert`.
  - The moved-formation notice (`formationMoved`, or `r.moved`) stays inline as `.alert warn`, tied to the field by `${id}-erro`.
  - Any other server failure → `toast.error(r.msg)`, keeping the focus rule for `r.moved` and `CONFIRM_SHRINK`. On the confirm path, return `r.msg` so `ConfirmInline` shows the toast.

Verify: typecheck passes. In dev, on `/times/[id]` as owner, at 360px and 1280px:
- Open, edit and cancel a game.
- Mark presence (from the team page and from `/times`).
- Draw (blue), save the draw (green), drag a player, change a number, remove a player.
- With the picker open, toasts show at the top above the sheet.
- Toasts never cover the bottom nav.

Commit.

## Task 5: admin cards, docs, final checks

- `src/app/admin/NewSportForm.tsx`:
  - The client-side formation check (including the one when "Tem goleiro" changes) stays inline as `<p className="alert" id="novo-erro" role="alert">`. Keep `describedBy`.
  - Server failures (`r.msg`) → error.
- `src/app/admin/SearchBox.tsx`: a failed search → `toast.error(SEARCH_FAILED)`, called in the action when it fails. Remove `failed` from the render. The `sr-only` status "Buscando…" and the result count stay.
- Change these the same way: result `{ ok, msg }` → `toast.show(r.ok ? 'success' : 'error', r.msg)`, then remove `result`/`message`, the `sr-only` region and the visible alert.
  - `src/app/admin/esportes/[key]/EntryList.tsx`.
  - `src/app/admin/esportes/[key]/FormationEditor.tsx`. Here `!r.ok && r.saved` → warning. The `formacao-erro` field paragraph stays.
  - `src/app/admin/times/[id]/InvitesTab.tsx`.
  - `src/app/admin/times/[id]/PeerNotes.tsx`.
  - `src/app/admin/times/[id]/TeamTab.tsx`, for the name card and for passing the owner. `dono-vazio` stays inline.
  - `src/app/admin/usuarios/[id]/AccessCard.tsx`.
  - `src/app/admin/usuarios/[id]/NameCard.tsx`.
- For the two name cards (`TeamTab` and `NameCard`), keep a `failed` boolean that sets `aria-invalid` and moves focus to the field. `aria-describedby` points only to the help id.
- `docs/DESIGN.md`:
  - The "Estado" row lists the new tokens.
  - In Componentes, replace `.alert.ok` with:
    - Toasts (`ToastProvider`/`useToast` in `src/components/Toaster.tsx`, `Flash` for `?ok=`/`?erro=`, the kinds and their meaning).
    - `.alert` / `.alert.warn` only for inline errors on a field, failed loads and persistent warnings.

Final checks (all must pass):
- `npm test`, `npm run typecheck`, `npm run build`.
- `grep -rn "alert ok" src | wc -l`: [HEAD=19 EXPECT==0].
- `grep -c "\.alert\.ok" src/app/globals.css`: [HEAD=1 EXPECT==0].
- `grep -rn "erro=\${encodeURIComponent" src | wc -l`: [HEAD=2 EXPECT==0].
- `grep -rlE "className=\"alert|'alert" src`: lists exactly the inline sites below. [HEAD=27 files EXPECT==7]: `GameForm.tsx`, `TeamFormationForm.tsx`, `FormationEditor.tsx`, `NewSportForm.tsx`, `TeamTab.tsx`, `times/page.tsx`, `DrawBoard.tsx`.
- `grep -rln "useToast" src | wc -l`: [HEAD=0 EXPECT>=24]. Counted files: Toaster, Flash and the 22 components in Tasks 3–5.
- Screen reader spot check (NVDA or VoiceOver): a success is read politely, an error at once, and the same message twice is read twice.
- With reduced motion turned on, toasts appear without animation.

Commit.

## Stays inline (not a toast)

| Where | What | Why |
|---|---|---|
| `GameForm` `${id}-erro`, `TeamFormationForm` `${id}-erro`, `FormationEditor` `formacao-erro`, `NewSportForm` `novo-erro`, `TeamTab` `dono-vazio` | check of one field, tied by `aria-describedby` | it belongs to the field |
| `TeamFormationForm` moved formation | `.alert warn`, tied to the field | conflict state of the field |
| `DrawBoard` stale presence | `.alert warn` in its status region | the preview stays unsaveable while it is true |
| `/times` sports load failure / "Nenhum esporte disponível" / `gamesFailed` | `.alert` / `.alert warn` / muted | load failure and empty state |
| `GameBoard`/`GameStrip` situation lines and notes (`GAME_STARTED`, full, wait, cancelled), `DrawBoard` few/confirmed notes, convite invalid link, `/avaliar` `raterNotice`, `error.tsx`, `Skeleton`, `InstallPrompt`, help texts and empty lists | persistent text | describes state, not an action result |
| "Salvando…", "Enviando foto…", "Buscando…", LineupBoard drag hint, SearchBox result count, live formation counts | live progress or state | not a result |
| InviteButton manual link input, PeerRatingForm "Avaliar {next}" link | controls | next step, not a message |

## Out of scope

- No changes to server action logic, the database or `/admin` features. The messages and their codes stay the same, except on login.
- No dark mode, no toast actions or buttons other than close, no new dependency.
