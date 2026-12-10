# Phase 1: Perfil com foto - Pattern Map

**Mapped:** 2026-12-10
**Files analyzed:** 19 (new + modified)
**Analogs found:** 16 / 19

Note: the project is not a git repo, so the tracked-source gate is not applicable; all analogs are plain source under `src/` and `supabase/` (no mirrors exist).

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `supabase/migrations/20261210000000_perfil_nome.sql` (NEW) | migration | batch (backfill + DDL) | `supabase/migrations/20261209000000_init.sql` (lines 5-21, 143-144, 175-184; read-only, never edit) | exact |
| `src/lib/initials.ts` (NEW) | utility (pure) | transform | none in repo; use RESEARCH Pattern 2 | no analog |
| `src/lib/profile.ts` (NEW) | utility (pure) | transform/validation | `src/app/times/actions.ts` line 11 (`String(form.get('name')).trim()`) | partial |
| `src/lib/avatar-image.ts` (NEW) | utility (DOM) | file-I/O / transform | none; use RESEARCH Pattern 4 | no analog |
| `src/lib/nav.ts` (NEW) | config (constant) | — | none (trivial) | no analog |
| `src/components/Avatar.tsx` (MODIFY → client) | component | request-response (render) | itself + `src/components/CopyButton.tsx` (client+useState) | exact |
| `src/components/Pitch.tsx` (MODIFY) | component (server) | render | itself; Avatar usage from `RosterPanel.tsx` line 11 | exact |
| `src/components/TopBar.tsx` (MODIFY) | component (server, async) | request-response | itself | exact |
| `src/components/BottomNav.tsx` (NEW) | component (server, async) | request-response | `src/components/TopBar.tsx` | exact |
| `src/components/RememberTeam.tsx` (NEW) | component (client, effect) | event-driven | `src/components/RegisterSW.tsx` | exact |
| `src/components/SubmitButton.tsx` (NEW) | component (client) | event-driven | `src/components/CopyButton.tsx` | role-match |
| `src/app/perfil/page.tsx` (NEW) | page (server) | request-response | `src/app/times/page.tsx` | exact |
| `src/app/perfil/actions.ts` (NEW) | server action | CRUD | `src/app/times/actions.ts` | exact |
| `src/app/perfil/PhotoControls.tsx` (NEW) | component (client) | file-I/O + request-response | `src/components/CopyButton.tsx` + `src/lib/supabase/client.ts` | role-match |
| `src/app/layout.tsx` (MODIFY) | config | — | itself line 16 | exact |
| `src/app/times/page.tsx` (MODIFY) | page | request-response | itself | exact |
| `src/app/times/[id]/page.tsx` (MODIFY) | page | request-response | itself | exact |
| `src/app/globals.css` (MODIFY) | style | — | itself lines 77-81, 148-149, 167-168, 198-206 | exact |
| `tests/*.test.mjs` + `package.json` "test" (NEW) | test | — | none (no tests in repo); `node --test` per RESEARCH | no analog |

## Pattern Assignments

### `src/app/perfil/actions.ts` (server action, CRUD)

**Analog:** `src/app/times/actions.ts` (lines 1-16)
```ts
'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function createTeam(form: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('teams')
    .insert({ name: String(form.get('name')).trim() })
    .select('id')
    .single();
  if (error) redirect(`/times?erro=${encodeURIComponent('Não foi possível criar o time')}`);
  redirect(`/times/${data.id}`);
}
```
Copy: `'use server'` header, `createClient()` from `@/lib/supabase/server`, `redirect` outside try/catch.
Deviate (RESEARCH Pattern 3): add `supabase.auth.getUser()` guard in every action; use codes `?erro=nome|salvar`, `?ok=nome` (not raw text in URL); call `revalidatePath('/', 'layout')` before `redirect`. `saveAvatar`/`removeAvatar` return `{ ok: boolean }` instead of redirecting (called from event handler). Server builds the public URL via `storage.from('avatars').getPublicUrl(...)` + `?v=${Date.now()}`.

---

### `src/app/perfil/page.tsx` (server page)

**Analog:** `src/app/times/page.tsx`

Imports + searchParams (lines 1-11):
```tsx
import Link from 'next/link';
import { TopBar } from '@/components/TopBar';
import { createClient } from '@/lib/supabase/server';
import { createTeam } from './actions';

type Props = { searchParams: Promise<{ erro?: string }> };

export default async function TeamsPage({ searchParams }: Props) {
  const { erro } = await searchParams;
  const supabase = await createClient();
```
Frame/header layout (lines 14-23):
```tsx
<div className="frame">
  <TopBar current="times" />
  <main className="workspace w-8-4">
    <div className="main">
      <div className="section strong tinted roomy">
        <div className="stack-xs">
          <span className="label accent">...</span>
          <h1 className="headline">Meus times</h1>
```
Alert (line 25) — map code to fixed pt-BR copy instead of echoing `erro`:
```tsx
{erro && <p className="alert" role="alert">{erro}</p>}
```
Success: `.alert.ok` (globals.css line 149).
Form + field (lines 44-53):
```tsx
<form action={createTeam} className="card strong" style={{ gap: 'var(--gm)' }}>
  <label className="field">
    <span>Nome do time</span>
    <input className="input" name="name" placeholder="..." minLength={2} maxLength={40} required />
  </label>
  <button className="btn btn-dark btn-block">Criar time</button>
</form>
```
For name: same `<label className="field">`, `defaultValue={me.name}`, replace button with `<SubmitButton>`. Use `getUser` from `@/lib/supabase/server` (as TopBar line 2/9) to get `user.id` and `user.app_metadata.provider` ("Conectado via Google/e-mail"). Render `<BottomNav current="perfil" />` inside `.frame`, `<TopBar current="perfil" />`.

---

### `src/components/Avatar.tsx` (client component)

**Current** (lines 1-10):
```tsx
/* eslint-disable @next/next/no-img-element */
export function Avatar({ src, name, size }: { src: string | null; name: string; size?: 'sm' }) {
  const cls = `avatar${size ? ` ${size}` : ''}`;
  if (src) return <img className={cls} src={src} alt={name} />;
  return (
    <span className={`${cls} center`} aria-label={name}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
```
Client header convention from `src/components/CopyButton.tsx` lines 1-3:
```tsx
'use client';

import { useState } from 'react';
```
Keep: eslint-disable line, `cls` construction, `center` class on fallback span, `<img>` (not next/image). Change per RESEARCH Pattern 2: add `'use client'`, `size?: 'sm' | 'lg'`, `decorative`, `className`, failed-per-src state, `useEffect` `complete && naturalWidth === 0` check, `initials(name)`. Callers (`RosterPanel.tsx` line 11, `TopBar.tsx` line 29) keep same props — signature stays backward compatible.

---

### `src/components/Pitch.tsx` (server component)

**Analog:** itself, spot markup (lines 17-24):
```tsx
{Object.entries(SPOTS).map(([slot, [x, y]]) => {
  const p = bySlot.get(Number(slot));
  return (
    <div key={slot} className={`spot${p ? '' : ' empty'}`} style={{ left: `${x}%`, top: `${y}%` }}>
      <span className="dot">{p?.number != null ? String(p.number).padStart(2, '0') : '--'}</span>
      <span className="name">{p ? p.name.split(' ')[0] : 'vago'}</span>
    </div>
  );
})}
```
Avatar usage pattern from `RosterPanel.tsx` line 11: `<Avatar src={p.avatar_url} name={p.name} />`.
Change (UI-SPEC §3): when `p`, render `.dot.face` containing `<Avatar ... className=...>` plus `<span className="no">` number badge; empty slot keeps `--`. Number format `String(n).padStart(2, '0')` reused.

---

### `src/components/TopBar.tsx` (server, async)

**Analog:** itself. Props (line 5) → add `'perfil'`: `type Props = { current?: 'times' | 'campinho' | 'perfil'; teamHref?: string };`
Active-state helper (line 14):
```tsx
const page = (key: Props['current']) => (current === key ? { 'aria-current': 'page' as const } : {});
```
User cell to change (lines 28-34):
```tsx
<span className="label-lg">
  <Avatar src={me?.avatar_url ?? null} name={name} size="sm" />
  {name}
  <form action="/auth/signout" method="post" className="mobile-only">
    <button className="linkbtn label muted">Sair</button>
  </form>
</span>
```
Wrap Avatar + name in `<Link href="/perfil" {...page('perfil')}>`; keep `<form>` as sibling, never inside the Link. Note `name` is first name only (line 13); pass full `me.name` to Avatar so 2 initials work.

---

### `src/components/BottomNav.tsx` (server, async)

**Analog:** `src/components/TopBar.tsx` lines 1-14 (imports, parallel `Promise.all` of server client, aria-current helper):
```tsx
import Link from 'next/link';
import { createClient, getUser } from '@/lib/supabase/server';
...
export async function TopBar({ current, teamHref }: Props) {
  const [user, supabase] = await Promise.all([getUser(), createClient()]);
```
Team list query from `src/app/times/page.tsx` line 11: `supabase.from('teams').select('id, name').order('created_at')`. Add `cookies()` from `next/headers` (read-only) + `LAST_TEAM_COOKIE` from `@/lib/nav`. Full body: RESEARCH Pattern 5.

---

### `src/components/RememberTeam.tsx` (client, effect, renders null)

**Analog:** `src/components/RegisterSW.tsx` (lines 1-12):
```tsx
'use client';

import { useEffect } from 'react';

export function RegisterSW() {
  useEffect(() => {
    ...
  }, []);
  return null;
}
```
Same shape; effect writes `document.cookie` with `[id]` dependency.

---

### `src/components/SubmitButton.tsx` and `src/app/perfil/PhotoControls.tsx` (client)

**Analog:** `src/components/CopyButton.tsx` (lines 1-16):
```tsx
'use client';

import { useState } from 'react';

export function CopyButton({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-accent btn-block"
      onClick={() => navigator.clipboard.writeText(text).then(() => setOk(true))}
    >
      {ok ? 'Link copiado' : 'Copiar link de convite'}
    </button>
  );
}
```
Copy: named export, inline prop typing, `btn` classes, pt-BR state labels. SubmitButton uses `useFormStatus` from `react-dom` (no `type="button"`). PhotoControls: browser client from `src/lib/supabase/client.ts`:
```ts
import { createBrowserClient } from '@supabase/ssr';
export function createClient() { return createBrowserClient(URL!, ANON_KEY!); }
```
import as `import { createClient } from '@/lib/supabase/client';`; then `storage.from('avatars').upload(\`${userId}/avatar.webp\`, blob, { upsert: true, contentType: blob.type })`, then `await saveAvatar()`. Errors in `<p className="alert" role="alert">`. File input uses `.sr-only`, not `display:none`.

---

### `src/app/times/page.tsx` / `src/app/times/[id]/page.tsx` (modify)

- Both: add `<BottomNav current="times" />` / `<BottomNav current="campinho" teamId={team.id} />` inside `<div className="frame">` after `</main>` (mirrors `TopBar` placement at line 15 / line 70 of [id]).
- `[id]` only: add `<RememberTeam id={team.id} />`. `[id]` imports (lines 1-9) show convention: `@/components/...` named imports, alphabetical.
- Player mapping already carries `avatar_url` (`[id]/page.tsx` lines 50-62); no data change needed.

---

### `src/app/layout.tsx` (modify)

Line 16: `export const viewport: Viewport = { themeColor: '#f6f8fb', width: 'device-width', initialScale: 1 };` → add `viewportFit: 'cover'`.

---

### `src/app/globals.css` (modify)

Existing anchors to extend:
- line 77-81: `@media (min-width: 1024px) { ... .mobile-only { display: none; } }` → put `.bottomnav { display: none }` in the same desktop block.
- line 148-149: `.alert`, `.alert.ok` (reuse, no new class).
- line 167-168: `.avatar {... font-weight: 600 ...}` → 500; add `.avatar.lg` next to `.avatar.sm`.
- line 198-206: `.spot`, `.spot .dot`, `.spot.empty .dot` → add `.spot .dot.face` (40px) and `.spot .no` after line 204.
- New: `.bottomnav`, `.danger`, `.sr-only`, `.frame:has(.bottomnav)` padding with `env(safe-area-inset-bottom)`. Use existing CSS vars (`--on-surface`, `--surface-container`, `--gs`, `--gm`, `--error`).

---

### `supabase/migrations/20261210000000_perfil_nome.sql` (new migration)

**Analog:** `supabase/migrations/20261209000000_init.sql` (read-only). Relevant: `profiles` table lines 5-10, `handle_new_user()` lines 16-21 (to be `create or replace`d with `nullif(btrim(..),'')`, `left(..,40)`, `'Jogador'` fallback), policies 143-144, bucket/policies 175-184 (no change needed for upsert/remove). Order: backfill → `add constraint profiles_name_len check (char_length(name) between 2 and 40)` → replace trigger function → optional bucket limits (`image/webp`, `image/jpeg`). Full SQL: RESEARCH Pattern 1. Apply manually (SQL Editor) = human checkpoint.

## Shared Patterns

### Supabase clients
- Server: `import { createClient, getUser } from '@/lib/supabase/server';` (TopBar line 2). Apply to page, actions, BottomNav, TopBar.
- Browser: `import { createClient } from '@/lib/supabase/client';` only in PhotoControls.

### Error/success display
`<p className="alert" role="alert">` / `.alert.ok` (times/page.tsx line 25; globals.css 148-149). For /perfil, use codes in searchParams mapped to fixed pt-BR strings.

### Active nav state
`current === key ? { 'aria-current': 'page' as const } : {}` (TopBar line 14; also [id]/page.tsx line 107). Apply to TopBar and BottomNav.

### Client component shape
`'use client';` + blank line + react imports + named export (RegisterSW, CopyButton). Applies to Avatar, SubmitButton, RememberTeam, PhotoControls.

### Page frame
`<div className="frame"><TopBar .../><main className="workspace ...">...</main>{BottomNav}</div>` (times/page.tsx 14-57).

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `src/lib/initials.ts` | utility | transform | No pure util modules in `src/lib` besides types; use RESEARCH Pattern 2 |
| `src/lib/avatar-image.ts` | utility | file-I/O | No canvas/file handling exists; use RESEARCH Pattern 4 (WebP→JPEG fallback) |
| `tests/*.test.mjs` | test | — | No tests/runner in repo; use `node --test` per RESEARCH (pure modules must avoid `@/` imports) |
| `src/lib/nav.ts` | config | — | Trivial constant module |

## Metadata

**Analog search scope:** `src/app`, `src/components`, `src/lib`, `supabase/migrations`
**Files scanned:** 14
**Pattern extraction date:** 2026-12-10
