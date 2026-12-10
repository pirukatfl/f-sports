# Phase 1: Perfil com foto - Research

**Researched:** 2026-12-09 (2026-12-10 UTC)
**Domain:** Next.js 16 App Router (Server Actions, forms, viewport) + Supabase (Postgres check/backfill, Storage RLS, public URLs) + browser canvas image processing
**Confidence:** HIGH for the repo, Next 16 and Supabase SDK APIs (read from installed sources). MEDIUM for Supabase hosted behavior (official docs). LOW to MEDIUM for iOS Safari image specifics (caniuse/WebKit bugs, no device test).

## Summary

Most of the plumbing already exists. `profiles(name, avatar_url)` sits behind an "edit your own profile" RLS policy. The public `avatars` bucket has insert, update, delete and select policies keyed on `<auth.uid()>/...`. `Avatar` is already used by `RosterPanel` and `TopBar`, and `/times/[id]` already passes `avatar_url` into `Player`. The phase is mostly UI wiring plus one migration. There are four non-obvious traps the planner must handle:

1. **Safari cannot encode WebP from canvas.** caniuse lists `toBlob('image/webp')` as unsupported in every Safari and iOS Safari version, and per spec an unsupported type silently comes back as PNG. D-03's "256×256 WebP" is therefore impossible on iPhones. The code needs a detect-and-fallback step (WebP, else JPEG). This is a deviation from the locked decision and must be logged (see Open Questions, Q1).
2. **The new `check (char_length(name) between 2 and 40)` will break sign-up** unless `handle_new_user()` is replaced in the same migration. The current trigger can insert `''` (sign-up form with blank `full_name`), a 1-character name, or a Google `full_name` over 40 characters. With the check in place, that `INSERT` fails and the whole `auth.users` insert rolls back.
3. **`Avatar` must become a client component, and `onError` alone is not enough.** An image that fails before hydration never fires React's `onError`. Add a `complete && naturalWidth === 0` check in an effect.
4. **The "last opened team" cannot be written by a Server Component.** Next 16 only allows `cookies().set` in Server Functions and Route Handlers. The proxy is a bad place too: it cannot tell prefetches apart because Next strips `next-router-prefetch`. Use a tiny client effect that writes a non-sensitive cookie, and have the server `BottomNav` read it.

**Primary recommendation:** One new migration (`20261210000000_perfil_nome.sql`) that backfills names, adds the check, replaces `handle_new_user()` and optionally hardens the bucket. A client `Avatar` with 2 initials and a robust fallback. `/perfil` as a Server Component with a Server Action form for the name (redirect with `?ok=`/`?erro=` codes plus `revalidatePath('/', 'layout')`). A client `PhotoControls` that resizes on canvas and uploads straight to Storage with `upsert: true`, then calls Server Actions `saveAvatar()` / `removeAvatar()` that compute the URL on the server and revalidate. A server `BottomNav` rendered per private page, reading a `fs_last_team` cookie. No new dependencies. Tests use built-in `node --test` on pure modules (verified working on the installed Node 24).

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
#### Dados do perfil
- **D-01:** O perfil global tem só **nome + foto**. Apelido, camisa, posição e pé dominante, que aparecem no protótipo 03, ficam de fora. Camisa e posição já são por time (`team_members`), e a fase 2 cuida delas.
- **D-02:** O nome tem de 2 a 40 caracteres, com espaços das pontas removidos (trim). Uma **migration nova** adiciona `check (char_length(name) between 2 and 40)` em `profiles.name`. Antes de aplicar o check, a migration corrige perfis antigos fora da regra, por exemplo nome vazio vindo do default `''`. Nunca editar `20261209000000_init.sql`.

#### Foto
- **D-03:** A foto é recortada em quadrado (centro) e reduzida para **256×256 em WebP** no navegador, com canvas e sem lib nova. A entrada aceita imagens de até **5 MB**, e o erro aparece em pt-BR quando o arquivo passa disso ou não é imagem.
- **D-04:** O caminho é fixo: `avatars/<user_id>/avatar.webp`, com upsert. `profiles.avatar_url` recebe a URL pública com `?v=<timestamp>` para furar o cache depois de uma troca.
- **D-05:** O botão **"Remover foto"** apaga o arquivo do bucket e grava `avatar_url = null`. O usuário volta para o avatar de iniciais, e **não** para a foto do Google.
- **D-06:** O avatar de iniciais usa até 2 iniciais (primeiro e último nome). Hoje o `Avatar` mostra só 1 letra. Nunca exibir imagem quebrada: se a `src` falhar, cai para as iniciais.

#### Rota e navegação
- **D-07:** Nova rota privada `/perfil` ("Meu perfil"), com só o bloco de identidade do protótipo 03: foto, nome e o vínculo "Conectado via Google/email". A seção de autoavaliação e "Média por time" entra na fase 3.
- **D-08:** No `TopBar`, o avatar e o nome do usuário viram link para `/perfil`.
- **D-09:** A barra inferior mobile (PERF-04) entra **nesta fase**, com 4 itens: Campinho, Times, Avaliar e Perfil. **"Avaliar" aparece desabilitado com o rótulo "em breve"** até a fase 3. "Campinho" leva ao último time aberto, ou ao primeiro time, ou a `/times` quando o usuário não tem time (critério do planejador).

#### Fora desta fase
- **D-10:** Não existe tela de perfil de outro jogador. Tocar num jogador no elenco ou no campinho continua sem ação.

#### Decisão que vale para fases futuras
- **D-11 (fase 3):** As notas de habilidade usam a escala **40 a 99** (inteiros), como no protótipo, e não 1 a 10. A fase 3 precisa de: uma migration nova trocando os `check` de `self_ratings.score` e `peer_ratings.score` para `between 40 and 99`; atualizar HAB-01/HAB-02 no REQUIREMENTS.md e a Key Decision "Notas de 1 a 10" no PROJECT.md; atualizar o DESIGN.md (nota inteira, ex.: `88`, e não mais `8.4`). O HAB-05 ("uma casa decimal") também precisa ser revisto.

### Claude's Discretion
- Como a foto aparece no campinho (dentro do `.dot` com o número em selo, ou ao lado do nome), desde que siga o DESIGN.md.
- Upload pelo cliente (`@/lib/supabase/client` direto no Storage, com a RLS do bucket garantindo o caminho) ou por Server Action. A preferência é o cliente, porque o redimensionamento já acontece no navegador.
- Layout exato da tela `/perfil` e da barra inferior, usando as classes existentes (`.field`, `.card`, `.section`).

### Deferred Ideas (OUT OF SCOPE)
- Perfil público de outro jogador (tocar no elenco) — fase futura.
- Apelido e pé dominante no perfil — talvez junto com Habilidades.
- Escala 40–99 — aplicar na fase 3 (ver D-11).
</user_constraints>

**UI contract:** `01-UI-SPEC.md` is approved. It fixes the face-in-`.dot` + number badge on the pitch, immediate upload, the inline remove confirmation, all pt-BR copy, the new CSS classes (`.avatar.lg`, `.spot .dot.face`, `.spot .no`, `.bottomnav`, `.danger`, `.sr-only`) and `viewportFit: 'cover'`. This research does not re-decide any of that. It only supplies the technical "how".

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| PERF-01 | Usuário edita o próprio nome de exibição | Migration with backfill + check + trigger fix (Pattern 1). `updateName` Server Action with redirect + `revalidatePath('/', 'layout')` (Pattern 3). Code-point length validation matching Postgres `char_length` (Pitfall 4). `useFormStatus` submit button |
| PERF-02 | Usuário envia uma foto de perfil (salva em `avatars/<user_id>/`) e pode trocá-la | Canvas center-crop/resize with WebP→JPEG fallback (Pattern 4, Pitfall 1). Browser `upload(..., { upsert: true })`, which needs SELECT+INSERT+UPDATE policies, all present. Server Action `saveAvatar()` builds the `getPublicUrl` + `?v=` URL. `removeAvatar()` (D-05) |
| PERF-03 | A foto aparece ao lado do nome no elenco, no campinho e nas listas de times; sem foto, iniciais | Client `Avatar` with `initials()` and a pre-hydration-safe fallback (Pattern 2, Pitfall 3). `Pitch` face (UI-SPEC §3). `TopBar` link. `RosterPanel` inherits |
| PERF-04 | Barra inferior no mobile: Campinho, Times, Avaliar, Perfil | Server `BottomNav` per private page + `RememberTeam` client cookie writer (Pattern 5). `viewportFit: 'cover'` + `env(safe-area-inset-bottom)` |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

Quoted from `./CLAUDE.md` (read this session):
- "Economia: código enxuto, sem dependências novas sem necessidade clara. Sem Tailwind, UI kit, ORM ou lib de estado." So: **no new npm packages** (no image libs, no test frameworks).
- "Server Components e Server Actions por padrão; `'use client'` só quando houver interação no navegador." Only `Avatar` (onError), `PhotoControls` (file/canvas), `SubmitButton` (useFormStatus), `RemoveConfirm` (inside PhotoControls) and `RememberTeam` (cookie) are client components.
- "Supabase: `@/lib/supabase/server` no servidor, `@/lib/supabase/client` no navegador. Nunca usar service role no app."
- "Autorização vive no banco (RLS). Toda tabela nova precisa de RLS e policies na mesma migration." No new tables in this phase. Storage policy changes, if any, go in the new migration.
- "Schema só muda via nova migration em `supabase/migrations/` (nunca editar uma já aplicada)."
- "Rotas privadas são protegidas em `src/lib/supabase/proxy.ts` (lista `PUBLIC`)." `/perfil` is not in `PUBLIC`, so it is protected with no change.
- "Visual: siga `docs/DESIGN.md` e os protótipos ...; use as classes e variáveis existentes antes de criar novas."
- "Textos da UI em português (pt-BR)."
- Commands: `npm run dev` · `npm run build` · `npm run typecheck`.
- AGENTS.md: "This version has breaking changes ... Read the relevant guide in `node_modules/next/dist/docs/` ... before writing any code." The guides used are listed under Sources.

No project skills: `.claude/skills/` and `.agents/skills/` do not exist (verified with `ls`).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Name rule 2–40 (trim) | Database (check constraint) | API (Server Action validation) + Browser (`minLength`/`maxLength`) | The DB is the source of truth (CLAUDE.md: authorization and rules live in the DB). The app validates first for friendly errors |
| Name update | API (Server Action `updateName`) | Database (RLS "edita o próprio perfil") | Server Actions by default. RLS enforces ownership |
| Crop/resize/encode photo | Browser (canvas) | — | D-03: done in the browser, no lib |
| Photo binary upload | Browser → Supabase Storage (direct) | Database (storage.objects RLS by folder) | CONTEXT prefers the client. Avoids the 1 MB Server Action body limit and a double hop |
| Writing `avatar_url` / removing the photo | API (Server Actions `saveAvatar`, `removeAvatar`) | Database/Storage RLS | The server builds the URL itself, so the client never supplies an arbitrary URL. Revalidation happens in the same roundtrip |
| Avatar render + fallback | Browser (client `Avatar`) | Frontend Server (SSR initial markup) | `onError` needs client JS |
| BottomNav destination ("last team") | Frontend Server (reads cookie + teams via RLS) | Browser (`RememberTeam` writes cookie) | Server Components can read cookies but not write them |
| Route protection `/perfil` | Proxy (`src/proxy.ts` → `updateSession`) | — | Already private by default |

## Standard Stack

### Core (all already installed, no installs needed)
| Library | Version (installed) | Purpose | Why Standard |
|---------|---------|---------|--------------|
| next | 16.5.1 [VERIFIED: node_modules/next/package.json] | App Router, Server Actions, `next/cache` `revalidatePath`, `Viewport` | Project stack |
| react / react-dom | ^19.3.1 [VERIFIED: package.json] | `useFormStatus` (react-dom), `useState`/`useEffect`/`useRef` | React 19 form hooks |
| @supabase/supabase-js (+ storage-js) | 2.120.0 [VERIFIED: node_modules/@supabase/*/package.json] | `storage.from().upload/getPublicUrl/remove`, PostgREST update | Project stack |
| @supabase/ssr | 0.12.7 [VERIFIED] | `createBrowserClient` / `createServerClient` (existing wrappers) | Project stack |
| Browser Canvas 2D API | platform | crop/resize/encode | D-03 (no lib) |
| `node:test` + `node:assert` | Node 24.18.1 built-in [VERIFIED: ran in this session] | Unit tests for pure modules | Zero-dependency test runner |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Plain `<img>` in `Avatar` | `next/image` | `next.config.ts` already has `remotePatterns`, but the docs say patterns without `search` allow any query (fine for `?v=`). `next/image` adds an optimizer hop for a 256px image that is already optimized, needs a client component for `onError` anyway, and would not match a local Supabase (`http://127.0.0.1`). UI-SPEC says to keep `<img>`. **Use `<img>`.** |
| Client upload | Server Action receiving the 256px blob in FormData | Feasible (blob ~10–30 KB, under the 1 MB default limit [CITED: node_modules/next/dist/docs/app/guides/server-actions.md:84]), but CONTEXT prefers the client. **Use the client upload + a Server Action for the DB write.** |
| Cookie for last team | `localStorage` | localStorage is invisible to the server, so `BottomNav` would SSR the wrong href and patch it after hydration (flash/mismatch). **Use the cookie.** |
| `createImageBitmap(file)` | `HTMLImageElement` + `decode()` | WebKit has a report of ImageBitmap ignoring EXIF orientation [LOW: WebSearch, WebKit bugzilla]. **Use `<img>` + `decode()`.** |

**Installation:** none.

## Package Legitimacy Audit

No external packages are installed in this phase. The Package Legitimacy Gate does not apply.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| (none) | — | — | — | — | — | — |

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Existing Code Facts (verified by Read this session)

`profiles` table [VERIFIED: supabase/migrations/20261209000000_init.sql:5-10]:
```sql
create table public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  name        text not null default '',
  avatar_url  text,
  created_at  timestamptz not null default now()
);
```

Sign-up trigger body [VERIFIED: init.sql:16-21]. Note that `coalesce` does not skip `''`:
```sql
  insert into public.profiles (id, name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  );
```
The sign-up form sends `data: { full_name: String(form.get('name') ?? '') }` [VERIFIED: src/app/login/actions.ts:32]. The input is `<input className="input" name="name" placeholder='Ex: Rafael "Canhoto"' required />` with no min/max length [grep only, file not fully Read: src/app/login/page.tsx:61. Treat as ASSUMED until opened], so `" "`, `"a"` or a 60-character name all reach the trigger.

Profile policies [VERIFIED: init.sql:143-144]:
```sql
create policy "perfis visíveis para logados" on public.profiles for select to authenticated using (true);
create policy "edita o próprio perfil" on public.profiles for update to authenticated using (id = auth.uid());
```
There is no `with check`. For UPDATE, Postgres reuses `USING` as the check, so the row cannot be re-keyed to another id [ASSUMED: standard Postgres RLS semantics].

Storage bucket + policies [VERIFIED: init.sql:175-184]:
```sql
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true)
  on conflict (id) do nothing;

create policy "avatar público" on storage.objects for select using (bucket_id = 'avatars');
create policy "sobe o próprio avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "troca o próprio avatar" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "apaga o próprio avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
```
Supabase requires "SELECT, INSERT, and UPDATE" for upsert and "SELECT and DELETE" for remove [CITED: supabase.com/docs/guides/storage/security/permissions]. All of these exist, so **upsert and remove at `<uid>/avatar.webp` work with no policy change.** The bucket has **no** `file_size_limit` or `allowed_mime_types` (none set in the insert).

Other facts:
- `Avatar` today [VERIFIED: src/components/Avatar.tsx:2-9]: `size?: 'sm'`, `<img ... alt={name} />`, else `{name.slice(0, 1).toUpperCase()}`. It is a Server Component (no `'use client'`).
- `TopBar` [VERIFIED: src/components/TopBar.tsx:5]: `type Props = { current?: 'times' | 'campinho'; teamHref?: string };`. The user cell is `<span className="label-lg">` with Avatar, name and a mobile "Sair" form (lines 28-34).
- `Pitch` [VERIFIED: src/components/Pitch.tsx:21]: `<span className="dot">{p?.number != null ? String(p.number).padStart(2, '0') : '--'}</span>`. No photo today.
- `Player` type [VERIFIED: src/lib/types.ts:4-13] already has `avatar_url: string | null`. `/times/[id]` selects `'user_id, role, position, number, slot, profiles(name, avatar_url)'` [VERIFIED: src/app/times/[id]/page.tsx:24].
- Viewport today [VERIFIED: src/app/layout.tsx:16]: `export const viewport: Viewport = { themeColor: '#f6f8fb', width: 'device-width', initialScale: 1 };`
- Proxy `PUBLIC` list [VERIFIED: src/lib/supabase/proxy.ts:4]: `const PUBLIC = ['/', '/login', '/auth', '/convite'];`. The matcher excludes `.*\\.(?:png|svg|ico|webp)$` [VERIFIED: src/proxy.ts:9].
- `.avatar` CSS [VERIFIED: src/app/globals.css:167-168]: `width: 28px; height: 28px; border-radius: 50%; border: 1px solid var(--on-surface); object-fit: cover; background: var(--surface-container); font-size: 11px; font-weight: 600; flex: none;` and `.avatar.sm { width: 24px; height: 24px; }`.
- `.spot .dot` [VERIFIED: globals.css:199-203] is 32px today. UI-SPEC wants `.dot.face` at 40px.
- The topbar breakpoint is `@media (min-width: 1024px)` and `.mobile-only { display: none; }` lives inside it [VERIFIED: globals.css:77-81].
- `public/sw.js` only intercepts same-origin requests (`if (url.origin !== location.origin) return;`) [VERIFIED: public/sw.js:21], so Supabase avatar URLs are never cached by the SW.
- Existing error pattern: `redirect(\`/times?erro=${encodeURIComponent('Não foi possível criar o time')}\`)` [VERIFIED: src/app/times/actions.ts:14], rendered as `{erro && <p className="alert" role="alert">{erro}</p>}` [VERIFIED: src/app/times/page.tsx:25].
- `User.app_metadata.provider?: string` ("The first provider that the user used to sign up with") [VERIFIED: node_modules/@supabase/auth-js/dist/main/lib/types.d.ts:385-395]. Use it for "Conectado via Google/e-mail" (`'google'` → Google, anything else → e-mail) [ASSUMED: the value strings `'google'`/`'email'`].

## Architecture Patterns

### System Architecture Diagram

```
                ┌──────────────────────────── Browser ──────────────────────────────┐
 /perfil  ───►  │ <form action={updateName}> ──POST──┐                              │
                │  SubmitButton(useFormStatus)       │                              │
                │                                    │                              │
                │ PhotoControls (client)             │                              │
                │  file ─► validate(type,≤5MB) ─► <img>.decode ─► canvas 256 center │
                │        └─err► .alert            crop ─► toBlob(webp)?─no─► jpeg   │
                │  blob ─► supabase.storage.upload(<uid>/avatar.webp, upsert) ──────┼──► Supabase Storage
                │        ─► await saveAvatar()  ─────────────┐                      │     (RLS: foldername[1]=uid)
                │  "Remover" ─► confirm ─► await removeAvatar()                     │
                └────────────────────────────────────┼───────┼──────────────────────┘
                                                     ▼       ▼
                ┌──────────── Next server (Server Actions, src/app/perfil/actions.ts) ┐
                │ getUser() ─► validate ─► supabase.from('profiles').update(...)      │──► Postgres (RLS id=auth.uid(),
                │ saveAvatar: getPublicUrl(uid/avatar.webp)+'?v='+Date.now()          │     check 2..40)
                │ removeAvatar: storage.remove([uid/avatar.webp]) + avatar_url=null   │──► Storage (server client = user JWT)
                │ revalidatePath('/', 'layout') ─► RSC payload in same roundtrip      │
                │ updateName ends with redirect('/perfil?ok=nome' | '?erro=…')        │
                └─────────────────────────────────────────────────────────────────────┘
 Any private page render:  TopBar(avatar→/perfil) · Pitch/RosterPanel(Avatar) · BottomNav
   BottomNav (server): cookies().get('fs_last_team') ∩ teams(RLS) ─► Campinho href
   /times/[id] also renders <RememberTeam id> (client) ─► document.cookie = fs_last_team
   Avatar (client): src && src≠failed ? <img onError> : initials(name)
```

### Recommended Project Structure (new/changed files)
```
supabase/migrations/20261210000000_perfil_nome.sql   # NEW: backfill + check + trigger + (opt) bucket limits
src/lib/initials.ts            # NEW pure: initials(name)            (no '@/' imports → node:test-able)
src/lib/profile.ts             # NEW pure: cleanName(), NAME_MIN/MAX
src/lib/avatar-image.ts        # NEW: checkFile(), centerSquare() (pure) + toAvatarBlob() (DOM)
src/lib/nav.ts                 # NEW: LAST_TEAM_COOKIE constant (shared by server + client)
src/components/Avatar.tsx      # CHANGE → 'use client', 2 initials, fallback, sizes sm/default/lg, decorative
src/components/Pitch.tsx       # CHANGE: .dot.face with Avatar + .no badge
src/components/TopBar.tsx      # CHANGE: user cell → <Link href="/perfil">, current 'perfil'
src/components/BottomNav.tsx   # NEW server component
src/components/RememberTeam.tsx# NEW client (writes cookie)
src/components/SubmitButton.tsx# NEW client (useFormStatus)
src/app/perfil/page.tsx        # NEW server page
src/app/perfil/actions.ts      # NEW 'use server': updateName, saveAvatar, removeAvatar
src/app/perfil/PhotoControls.tsx # NEW client (upload/remove flow, inline confirm)
src/app/layout.tsx             # CHANGE: viewportFit: 'cover'
src/app/times/page.tsx, src/app/times/[id]/page.tsx  # CHANGE: add <BottomNav>, <RememberTeam>
src/app/globals.css            # CHANGE: .avatar weight 500, .avatar.lg, .dot.face, .no, .bottomnav, .danger, .sr-only
tests/*.test.mjs               # NEW node:test files
package.json                   # CHANGE (optional): "test": "node --test \"tests/*.test.mjs\""
```

### Pattern 1: Migration — backfill, then check, then a sanitizing trigger
**What:** The single new migration must make every existing row satisfy the check *before* `add constraint`, and must replace `handle_new_user()` so future sign-ups always satisfy it.
**Example:**
```sql
-- 20261210000000_perfil_nome.sql
-- 1) Corrige nomes existentes: trim + corta em 40
update public.profiles
   set name = btrim(left(btrim(name), 40))
 where name <> btrim(name) or char_length(name) > 40;

-- 2) Nomes curtos/vazios: usa a parte local do email; senão "Jogador"
update public.profiles p
   set name = btrim(left(split_part(u.email, '@', 1), 40))
  from auth.users u
 where u.id = p.id and char_length(p.name) < 2;

update public.profiles set name = 'Jogador' where name is null or char_length(name) < 2;

-- 3) Regra do nome (D-02)
alter table public.profiles
  add constraint profiles_name_len check (char_length(name) between 2 and 40);

-- 4) Cadastro sempre gera um nome válido (senão o check derruba o signup)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n text;
begin
  n := btrim(left(btrim(coalesce(
         nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
         nullif(btrim(new.raw_user_meta_data->>'name'), ''),
         split_part(new.email, '@', 1))), 40));
  if n is null or char_length(n) < 2 then n := 'Jogador'; end if;
  insert into public.profiles (id, name, avatar_url)
  values (new.id, n, new.raw_user_meta_data->>'avatar_url');
  return new;
end $$;
```
- `create or replace function` keeps the existing `on_auth_user_created` trigger bound [ASSUMED: standard Postgres; the trigger references the function by name/oid, and `OR REPLACE` keeps the oid].
- Keep the exact check text from D-02. Optionally also `alter column name drop default`: the `''` default can never pass the check. That is harmless but misleading, so dropping it is the planner's call.
- Postgres `btrim(x)` with no second argument trims only spaces, while JS `trim()` trims all whitespace [ASSUMED]. The app trims more, which is fine.
- **Optional hardening (recommended, security domain):** in the same migration, limit what the public bucket accepts:
  ```sql
  update storage.buckets
     set file_size_limit = 1048576,  -- 1 MB (avatar real ≈ 10–40 KB)
         allowed_mime_types = array['image/webp','image/jpeg']
   where id = 'avatars';
  ```
  [ASSUMED: column names `file_size_limit` (bytes) and `allowed_mime_types text[]` on `storage.buckets`. Supabase docs confirm these limits exist per bucket ("Upload restrictions like max file size and allowed content types are also defined at the bucket level" [CITED: supabase.com/docs/guides/storage/buckets/fundamentals]) but show only the JS `updateBucket` form.] If unsure, the human applying the migration can set the same limits in Dashboard → Storage → avatars → Edit bucket. **Include `image/jpeg`**, because of the Safari fallback (Pitfall 1).

How migrations are applied here: the init file says "Aplicar com `supabase db push` ou colando no SQL Editor do Supabase." [VERIFIED: init.sql:2]. There is no `supabase/config.toml`, the Supabase CLI is not installed, and there is no psql or Docker on this machine (Environment Availability). **Applying the migration is a `checkpoint:human-action`** (paste into the SQL Editor), followed by verification SQL (see Validation Architecture).

### Pattern 2: Client `Avatar` with 2 initials and a hydration-safe fallback
```tsx
// src/components/Avatar.tsx
'use client';
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from 'react';
import { initials } from '@/lib/initials';

type Props = {
  src: string | null;
  name: string;
  size?: 'sm' | 'lg';
  decorative?: boolean;   // true quando o nome já aparece ao lado (TopBar, elenco, campinho)
  className?: string;     // ex.: Pitch usa a própria classe de preenchimento
};

export function Avatar({ src, name, size, decorative = true, className }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  const ref = useRef<HTMLImageElement>(null);
  const showImg = !!src && src !== failed;          // reseta sozinho quando src muda (?v= novo)

  // Erro antes da hidratação não dispara onError no React → confere no mount.
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(src);
  }, [src]);

  const cls = className ?? `avatar${size ? ` ${size}` : ''}`;
  if (showImg) {
    return (
      <img ref={ref} className={cls} src={src} referrerPolicy="no-referrer"
           alt={decorative ? '' : 'Sua foto de perfil'} aria-hidden={decorative || undefined}
           onError={() => setFailed(src)} />
    );
  }
  return (
    <span className={`${cls} center`}
          {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': `Sem foto: iniciais de ${name}` })}>
      {initials(name)}
    </span>
  );
}
```
```ts
// src/lib/initials.ts  (no imports → testable with node --test)
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const first = Array.from(words[0])[0];
  const last = words.length > 1 ? Array.from(words[words.length - 1])[0] : '';
  return (first + last).toLocaleUpperCase('pt-BR');
}
```
- `Array.from(word)[0]` takes a full code point, so names starting with an emoji or astral character are not split in half [ASSUMED: standard JS string semantics]. This exact function passed 4 tests in this session (`'Rafael Canhoto Mendes'`→`RM`, `'Dudu'`→`D`, `'   '`→`?`, `'élio ávila'`→`ÉÁ`).
- Server Components (`Pitch`, `RosterPanel`, `TopBar`) can import a client `Avatar`. Pass only serializable props, never functions.
- `referrerPolicy="no-referrer"` is a cheap guard for Google `lh3.googleusercontent.com` photos, which are known to refuse some hotlinked requests [ASSUMED]. The `onError` fallback covers it either way.
- `.avatar` font-weight changes from 600 to 500 (UI-SPEC typography).

### Pattern 3: Name Server Action (redirect + revalidate), Next 16 APIs
```ts
// src/app/perfil/actions.ts
'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { cleanName } from '@/lib/profile';

export async function updateName(form: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/perfil');

  const name = cleanName(form.get('name'));
  if (!name) redirect('/perfil?erro=nome');

  const { error } = await supabase.from('profiles').update({ name }).eq('id', user.id);
  if (error) redirect(`/perfil?erro=${error.code === '23514' ? 'nome' : 'salvar'}`);

  revalidatePath('/', 'layout');   // TopBar/elenco/campinho de qualquer rota já visitada
  redirect('/perfil?ok=nome');     // redirect lança exceção: nada depois executa, nunca dentro de try/catch
}
```
```ts
// src/lib/profile.ts
export const NAME_MIN = 2;
export const NAME_MAX = 40;
/** Trim + 2..40 em code points (igual a char_length do Postgres). */
export function cleanName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const n = v.trim();
  const len = Array.from(n).length;
  return len >= NAME_MIN && len <= NAME_MAX ? n : null;
}
```
```tsx
// src/components/SubmitButton.tsx
'use client';
import { useFormStatus } from 'react-dom';
export function SubmitButton({ children, pendingText, className }:
  { children: React.ReactNode; pendingText: string; className?: string }) {
  const { pending } = useFormStatus();          // só funciona DENTRO do <form>
  return <button className={className} disabled={pending} aria-disabled={pending}>{pending ? pendingText : children}</button>;
}
```
- Next 16 docs: Server Functions "are reachable via direct POST requests ... Always verify authentication and authorization inside every Server Function" [CITED: node_modules/next/dist/docs/app/getting-started/mutating-data.md:31-32]. Hence the `getUser()` inside each action.
- "Calling `redirect` throws a framework handled control-flow exception ... If you need fresh data, call `revalidatePath` ... beforehand." [CITED: mutating-data.md, "Redirect after a mutation"].
- `revalidatePath(path, type?)`. With Server Functions it "Updates the UI immediately (if viewing the affected path). Currently, it also causes all previously visited pages to refresh when navigated to again." [CITED: node_modules/next/dist/docs/app/api-reference/functions/revalidatePath.md]. `revalidatePath('/', 'layout')` makes the intent explicit (every route under the root layout).
- `useFormStatus` comes from `react-dom` and needs a separate child component [CITED: node_modules/next/dist/docs/app/guides/forms.md:316-343].
- Error/success **codes** (`?erro=nome|salvar`, `?ok=nome`) mapped to fixed pt-BR copy on the page, not raw text in the URL. This avoids content spoofing through crafted links. (The existing `/times?erro=<text>` pattern renders arbitrary URL text, so don't copy it verbatim.)
- `error.code === '23514'` is Postgres `check_violation`, surfaced by PostgREST as `code` [ASSUMED].

### Pattern 4: Photo pipeline (client) + Server Actions for the DB
```ts
// src/lib/avatar-image.ts
export const AVATAR_SIZE = 256;
export const MAX_BYTES = 5 * 1024 * 1024;
export const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

export type FileProblem = 'tipo' | 'tamanho' | null;
export function checkFile(f: { type: string; size: number }): FileProblem {
  if (!ACCEPTED.includes(f.type)) return 'tipo';
  if (f.size > MAX_BYTES) return 'tamanho';
  return null;
}
export function centerSquare(w: number, h: number) {
  const s = Math.min(w, h);
  return { sx: Math.floor((w - s) / 2), sy: Math.floor((h - s) / 2), s };
}

const encode = (c: HTMLCanvasElement, type: string, q: number) =>
  new Promise<Blob | null>((resolve) => c.toBlob(resolve, type, q));

/** Recorta o quadrado central, reduz para 256 e codifica (WebP; Safari → JPEG). */
export async function toAvatarBlob(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();                                  // rejeita se ilegível → "Não deu para ler essa imagem…"
    const { sx, sy, s } = centerSquare(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.fillStyle = '#fff';                              // PNG transparente não vira preto no JPEG
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, s, s, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    const webp = await encode(canvas, 'image/webp', 0.85);
    if (webp && webp.type === 'image/webp') return webp; // Safari devolve PNG aqui
    const jpeg = await encode(canvas, 'image/jpeg', 0.85);
    if (jpeg) return jpeg;
    throw new Error('encode');
  } finally {
    URL.revokeObjectURL(url);
  }
}
```
```ts
// inside PhotoControls ('use client'), on <input type="file"> change:
const problem = checkFile(file);              // 'tipo' | 'tamanho' → alert, nada é enviado
const blob = await toAvatarBlob(file);        // catch → "Não deu para ler essa imagem. Tente outra foto."
const supabase = createClient();              // '@/lib/supabase/client'
const { error } = await supabase.storage.from('avatars')
  .upload(`${userId}/avatar.webp`, blob, { upsert: true, contentType: blob.type, cacheControl: '3600' });
if (error) { /* "Não foi possível enviar a foto. Verifique a conexão e tente de novo." */ }
const res = await saveAvatar();               // Server Action; revalida no mesmo roundtrip
```
```ts
// src/app/perfil/actions.ts (continued)
const AVATAR_FILE = 'avatar.webp';
export async function saveAvatar(): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  const { data } = supabase.storage.from('avatars').getPublicUrl(`${user.id}/${AVATAR_FILE}`);
  const { error } = await supabase.from('profiles')
    .update({ avatar_url: `${data.publicUrl}?v=${Date.now()}` }).eq('id', user.id);
  if (error) return { ok: false };
  revalidatePath('/', 'layout');
  return { ok: true };
}
export async function removeAvatar(): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  // remove de objeto inexistente (ex.: só tinha foto do Google) não é erro
  const { error: rmErr } = await supabase.storage.from('avatars').remove([`${user.id}/${AVATAR_FILE}`]);
  if (rmErr) return { ok: false };
  const { error } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', user.id);
  if (error) return { ok: false };
  revalidatePath('/', 'layout');
  return { ok: true };
}
```
- storage-js signatures [VERIFIED: node_modules/@supabase/storage-js/dist/index.d.mts:331-349, 1056, 1663, 1716]: `upload(path: string, fileBody: FileBody, fileOptions?: FileOptions)` with `FileOptions { cacheControl?: string; contentType?: string; upsert?: boolean; ... }`. `getPublicUrl(path, options?: { download?; transform?; cacheNonce?: string; versionId? }): { data: { publicUrl: string } }`. `remove(paths: DeleteObjectEntry[])` where `type DeleteObjectEntry = string | { path: string; versionId: string; }`.
- `getPublicUrl` "builds the URL in the client without a request", and the server Supabase client (`@/lib/supabase/server`) can call it. `remove` on the server client runs with the user's JWT from cookies, so storage RLS applies (no service role).
- Cache busting: Supabase Smart CDN says a unique query parameter makes "The CDN ... recognize it as a new object" [CITED: supabase.com/docs/guides/storage/cdn/smart-cdn]. The SDK's own `cacheNonce` option does the same thing with a different parameter name. **D-04 locks `?v=`, so append it manually as above.**
- Calling Server Actions from an event handler (`await saveAvatar()`) is a documented pattern [CITED: mutating-data.md "Event Handlers"]. When the action calls `revalidatePath`, "Next.js re-renders the current route server-side and includes a newly rendered RSC Payload in the action's response" [CITED: node_modules/next/dist/docs/app/guides/server-actions.md:151]. So `router.refresh()` is **not** needed; it is harmless if the executor adds it.
- **The server computes the URL itself.** The client never sends a URL, so the app cannot be used to plant an arbitrary `avatar_url`. (Direct PostgREST can still do it. See Security.)
- Order on remove: deleting the file first and then nulling the column is fine. If the second step fails, the stored URL 404s and `Avatar` falls back to initials (D-06), so no broken image ever appears.

### Pattern 5: BottomNav (server) + RememberTeam (client cookie)
```ts
// src/lib/nav.ts  (constante compartilhada; NÃO importar next/headers aqui)
export const LAST_TEAM_COOKIE = 'fs_last_team';
```
```tsx
// src/components/RememberTeam.tsx
'use client';
import { useEffect } from 'react';
import { LAST_TEAM_COOKIE } from '@/lib/nav';
export function RememberTeam({ id }: { id: string }) {
  useEffect(() => {
    document.cookie = `${LAST_TEAM_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=31536000; samesite=lax`;
  }, [id]);
  return null;
}
```
```tsx
// src/components/BottomNav.tsx (server)
import Link from 'next/link';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { LAST_TEAM_COOKIE } from '@/lib/nav';

type Props = { current: 'campinho' | 'times' | 'perfil'; teamId?: string };
export async function BottomNav({ current, teamId }: Props) {
  let campinho = teamId ? `/times/${teamId}` : '/times';
  if (!teamId) {
    const [store, supabase] = await Promise.all([cookies(), createClient()]);
    const { data: teams } = await supabase.from('teams').select('id').order('created_at'); // RLS: só os meus
    const last = store.get(LAST_TEAM_COOKIE)?.value;
    const pick = teams?.find((t) => t.id === last) ?? teams?.[0];  // valida o cookie contra a lista
    if (pick) campinho = `/times/${pick.id}`;
  }
  const cur = (k: Props['current']) => (current === k ? { 'aria-current': 'page' as const } : {});
  return (
    <nav className="bottomnav" aria-label="Navegação principal">
      <Link href={campinho} {...cur('campinho')}>{/* svg */}<span className="label">Campinho</span></Link>
      <Link href="/times" {...cur('times')}>{/* svg */}<span className="label">Times</span></Link>
      <span aria-disabled="true">{/* svg */}<span className="label">Avaliar</span><span className="label soon">em breve</span></span>
      <Link href="/perfil" {...cur('perfil')}>{/* svg */}<span className="label">Perfil</span></Link>
    </nav>
  );
}
```
- Next 16: `cookies()` "allows you to read the HTTP incoming request cookies in Server Components, and read/write outgoing request cookies in Server Functions or Route Handlers". Also: "**Setting cookies** is not supported during Server Component rendering." [CITED: node_modules/next/dist/docs/app/api-reference/functions/cookies.md:6, 82]. That is why the write happens on the client.
- Proxy rejected as a writer: "Next.js strips internal Flight headers from the `request` instance in Proxy. For example, headers like `rsc`, `next-router-state-tree`, and `next-router-prefetch` are not exposed" [CITED: node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md:476]. A `<Link>` prefetch of another team (the rail lists all teams) would then overwrite "last team".
- Placement: render `<BottomNav>` **inside each private page's `.frame`** (`/times`, `/times/[id]`, `/perfil`), mirroring how `TopBar` is used. The root layout cannot know the route and would also show the nav on `/login` and `/convite`. A route-group layout would need `usePathname` (client) for the active state.
- Viewport (UI-SPEC, spacing exceptions): `export const viewport: Viewport = { themeColor: '#f6f8fb', width: 'device-width', initialScale: 1, viewportFit: 'cover' };`. The field `viewportFit: 'auto' | 'cover' | 'contain'` [VERIFIED: node_modules/next/dist/lib/metadata/types/extra-types.d.ts:52; CITED: node_modules/next/dist/docs/app/api-reference/functions/generate-viewport.md:166-195]. "The `viewport` object and `generateViewport` function exports are only supported in Server Components" (layout.tsx already is one).
- Desktop: `.bottomnav { display: none }` at `min-width: 1024px`. `.frame:has(.bottomnav)` gets `padding-bottom: calc(64px + env(safe-area-inset-bottom))` below 1024px (UI-SPEC).

### Anti-Patterns to Avoid
- **Editing `20261209000000_init.sql`** (forbidden by CLAUDE.md and D-02).
- **Adding the check without replacing `handle_new_user()`.** This breaks sign-ups (Pitfall 2).
- **Trusting `toBlob('image/webp')` to return WebP.** Always check `blob.type`.
- **Sending the public URL from the client to a Server Action.** Compute it on the server.
- **`useFormStatus` in the same component that renders `<form>`.** It returns `pending: false` forever. It must be a child.
- **`redirect()` inside `try/catch`.** The thrown control-flow error gets swallowed.
- **Wrapping the sign-out `<form>` inside the new `<Link>` in TopBar.** That is invalid HTML; keep them siblings (UI-SPEC §4).
- **`display:none` on the file input.** Use `.sr-only` so keyboard focus works (UI-SPEC).
- **Importing `@/lib/nav` constants from a file that also imports `next/headers` into a client component.** That is a build error. Keep constants in their own module.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Ownership check on profile/photo | App-side "is this my id?" logic as the only guard | Existing RLS (`id = auth.uid()`, `foldername(name)[1] = auth.uid()`) | Server Actions are public POST endpoints. RLS is the real gate |
| Pending state of the name form | Manual `useState` + `onSubmit` | `useFormStatus` (react-dom) | Built in, works with progressive enhancement |
| CDN/browser cache invalidation | Purge calls (need the service role) | `?v=<timestamp>` (D-04) | The CDN treats a new query as a new object |
| Router refresh after mutation | Manual fetch/refetch | `revalidatePath` inside the Server Action | Same-roundtrip RSC payload |
| Image resize library | pica / browser-image-compression | Canvas `drawImage` 9-arg form + `imageSmoothingQuality` | No new deps (CLAUDE.md). 256px avatar quality is adequate |
| Test framework | vitest/jest | `node --test` with native TS type stripping | Verified working on Node 24.18.1. No deps |

**Key insight:** every security-relevant rule already lives in Postgres/Storage RLS. The phase only adds a data-integrity check and must keep the sign-up trigger compatible with it.

## Runtime State Inventory

This is not a rename phase, but the migration touches existing data and a live trigger:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | Existing `profiles.name` rows may be `''`, 1 char, untrimmed or more than 40 chars (from the `default ''` and the trigger) | **Data migration** (UPDATE backfill) before `add constraint` |
| Live service config | Supabase project: the migration is applied manually (SQL Editor). The `avatars` bucket limits (optional) can be set in SQL or in the Dashboard | Human action + verification SQL |
| OS-registered state | None (verified: no schedulers or services in the repo) | None |
| Secrets/env vars | None new. Uses the existing `NEXT_PUBLIC_SUPABASE_URL`/`ANON_KEY` (names from `.env.example`) | None |
| Build artifacts | None | None |

## Common Pitfalls

### Pitfall 1: Safari/iOS never produces WebP from canvas
**What goes wrong:** On iPhone, `canvas.toBlob(cb, 'image/webp')` returns a PNG blob (about 60–120 KB for 256²) or, if the type isn't checked, a PNG uploaded with `contentType: image/webp`.
**Why:** caniuse lists toBlob WebP as unsupported on "Safari (desktop) 3.1 through 27.3" and "Safari on iOS 3.2 through 27.2" [CITED: caniuse.com/mdn-api_htmlcanvaselement_toblob_type_parameter_webp]. MDN: "if the given format is not supported, then the data will be exported as `image/png`." [CITED: developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob].
**How to avoid:** Check `blob.type === 'image/webp'`. Otherwise encode `image/jpeg` at 0.85 and upload with `contentType: blob.type`. Keep the fixed path `avatar.webp` (D-04), since the browser renders by the `Content-Type` header Supabase stores, not by extension [ASSUMED]. Fill the canvas with a background first so transparent PNGs don't turn black in JPEG.
**Warning signs:** Uploaded objects of 100 KB+ or `content-type: image/png` in the Storage dashboard.

### Pitfall 2: The new name check breaks sign-up
**What goes wrong:** After the migration, sign-up with name `" "` or `"A"`, or Google accounts with a long `full_name`, fail with "Database error saving new user".
**Why:** `handle_new_user()` inserts the raw `coalesce(...)`. `coalesce` does not skip `''`. Nothing truncates to 40. The trigger runs inside the `auth.users` insert transaction.
**How to avoid:** `create or replace function public.handle_new_user()` in the same migration with `nullif(btrim(..),'')`, `left(..,40)` and a `'Jogador'` fallback, including the case where `n` is null (Pattern 1). Optionally add `minLength={2} maxLength={40}` to the sign-up name input in `src/app/login/page.tsx` (small, in-scope as a guard).
**Warning signs:** Sign-up test with a 1-char name fails after the migration.

### Pitfall 3: Broken image before hydration
**What goes wrong:** A 404 avatar URL (deleted file, expired Google URL) shows the broken-image icon despite `onError`.
**Why:** The `error` event can fire before React hydrates and attaches the listener, and React does not replay it [ASSUMED: known React behavior for SSR'd `<img>`].
**How to avoid:** Use the `useEffect` check `img.complete && img.naturalWidth === 0` (Pattern 2), and track failure **per src** so a new `?v=` URL gets retried.
**Warning signs:** Broken icon on hard reload but not on client navigation.

### Pitfall 4: JS length ≠ Postgres char_length
**What goes wrong:** A name passes the app check and fails the DB check, or the reverse.
**Why:** `'😀'.length === 2` (UTF-16 units), while Postgres `char_length` counts characters (code points in UTF-8).
**How to avoid:** Use `Array.from(n).length` in `cleanName`. Still map `23514` to the friendly message as a backstop. HTML `maxLength` counts UTF-16 units, so it is slightly stricter, which is acceptable.

### Pitfall 5: Redirect-based form loses the typed value on server error
**What goes wrong:** UI-SPEC says the typed value stays in the field on an invalid name, but `redirect('/perfil?erro=nome')` re-renders with `defaultValue` = the stored name.
**How to avoid:** Native validation (`required minLength={2} maxLength={40}`) blocks almost every invalid input client-side **without** a round trip, so the value stays. The only server-rejected inputs are whitespace-padded ones like `"  a "`, where losing the text is acceptable. If the planner wants strict compliance, switch to `useActionState` returning `{ error, name }` and render `defaultValue={state.name ?? current}`. This conflicts with UI-SPEC's "`?erro=`/`?ok=` na URL" (see Open Questions, Q3).

### Pitfall 6: Bottom bar covers content / safe area
**What goes wrong:** On iPhone, the last row of the roster or the "Convidar por link" button hides under the fixed bar, or the bar sits under the home indicator.
**How to avoid:** `viewportFit: 'cover'` (otherwise `env(safe-area-inset-*)` resolves to 0 on iOS [ASSUMED]). Bar `padding-bottom: env(safe-area-inset-bottom)`. `.frame:has(.bottomnav)` padding below 1024px. With `viewport-fit=cover`, also check landscape (side insets) and the sticky TopBar in standalone mode. `appleWebApp.statusBarStyle` is `'default'` [VERIFIED: layout.tsx:12], so content should not slide under the status bar [ASSUMED].

### Pitfall 7: HEIC and `accept` on iOS
**What goes wrong:** iPhone photos are HEIC.
**How to avoid:** Keep `accept="image/jpeg,image/png,image/webp"` exactly (UI-SPEC). WebKit reports that iOS converts HEIC to JPEG when the accepted types are restricted and exclude HEIC. Adding `image/heic` or `image/*,image/heic` causes the opposite conversion [LOW: WebKit bugzilla 292350/303803 via WebSearch]. Validate by `file.type` (not extension). A `.heic` filename may carry JPEG content.

### Pitfall 8: Large photos and iOS memory
**What goes wrong:** A 5 MB JPEG decodes to roughly 12–48 MP in memory. Very large images can fail to decode on older iPhones.
**How to avoid:** The 5 MB cap helps. Draw straight from the source rect into a 256² canvas (no full-size intermediate canvas). Catch the `decode()` rejection and show "Não deu para ler essa imagem. Tente outra foto." [ASSUMED: device memory behavior].

### Pitfall 9: EXIF orientation
**What goes wrong:** Sideways avatars.
**Why/How:** Modern engines apply EXIF orientation by default when drawing an `HTMLImageElement`, and `naturalWidth/Height` are post-orientation [LOW: WebSearch, browser bug trackers]. Safari ImageBitmap was reported not to, so use `<img>` + `decode()`, not `createImageBitmap`. iOS often bakes orientation during HEIC→JPEG conversion anyway. Verify on a real phone (manual UAT).

### Pitfall 10: Parallel plans editing `globals.css`
**What goes wrong:** Merge conflicts if Avatar/Pitch, BottomNav and /perfil plans run in parallel and all append CSS.
**How to avoid:** Put all new CSS in one plan/task, or give each plan a clearly separated comment block and serialize the waves that touch `globals.css`.

## Code Examples

The patterns above are the examples, sourced from the installed Next 16 docs and storage-js type definitions. Additional snippets:

### `/perfil` page data (server)
```tsx
// src/app/perfil/page.tsx (excerpt)
type Props = { searchParams: Promise<{ ok?: string; erro?: string }> };
const ERROS: Record<string, string> = {
  nome: 'O nome precisa ter de 2 a 40 caracteres.',
  salvar: 'Não foi possível salvar o nome. Tente de novo.',
};
export const metadata = { title: 'Meu perfil' };

export default async function PerfilPage({ searchParams }: Props) {
  const [{ ok, erro }, supabase, user] = await Promise.all([searchParams, createClient(), getUser()]);
  if (!user) redirect('/login?next=/perfil');                 // proxy já protege; defesa extra
  const [{ data: me }, { count }] = await Promise.all([
    supabase.from('profiles').select('name, avatar_url').eq('id', user.id).single(),
    supabase.from('team_members').select('team_id', { count: 'exact', head: true }).eq('user_id', user.id),
  ]);
  const via = user.app_metadata.provider === 'google' ? 'Google' : 'e-mail';
  const times = !count ? 'Ainda sem times' : count === 1 ? 'Participa de 1 time' : `Participa de ${count} times`;
  // … <TopBar current="perfil" /> … <PhotoControls userId={user.id} name={me.name} avatarUrl={me.avatar_url} />
  // … <form action={updateName}> … <SubmitButton pendingText="Salvando…" className="btn btn-accent">Salvar nome</SubmitButton>
  // … <BottomNav current="perfil" />
}
```
`team_members` SELECT is allowed by the policy `"membros veem elenco" ... using (public.is_team_member(team_id))` [VERIFIED: init.sql:151], so the user's own memberships are visible.

### Pitch face (server, uses client Avatar)
```tsx
<div className={`spot${p ? '' : ' empty'}`} style={{ left: `${x}%`, top: `${y}%` }}>
  {p ? (
    <span className="dot face">
      <Avatar src={p.avatar_url} name={p.name} className="face-fill" />
      {p.number != null && <span className="no num">{String(p.number).padStart(2, '0')}</span>}
    </span>
  ) : <span className="dot">--</span>}
  <span className="name">{p ? p.name.split(' ')[0] : 'vago'}</span>
</div>
```
(`.face-fill` is an illustrative name. UI-SPEC only allows `.spot .dot.face` and `.spot .no` as new classes, so style the inner element as `.spot .dot.face > img, .spot .dot.face > span` rather than adding a class.)

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `middleware.ts` | `proxy.ts` (`export function proxy`) | Next 16 [CITED: node_modules/next/dist/docs/messages/middleware-to-proxy.md exists] | Project already migrated (`src/proxy.ts`) |
| `router.refresh()` after mutation | `revalidatePath`/`refresh()` from `next/cache` inside the Server Action | Next 15/16 [CITED: refresh.md: "`refresh` can only be called from Server Actions"] | Single roundtrip |
| Client router cache for dynamic pages (30s) | `staleTimes.dynamic` default 0 | v15.0.0 [CITED: node_modules/next/dist/docs/app/api-reference/config/next-config-js/staleTimes.md:42] | Little stale-name risk on navigation |
| `useFormState` | `useActionState` (react) / `useFormStatus` (react-dom) | React 19 | Use these names |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `storage.buckets` columns are `file_size_limit` (bigint bytes) and `allowed_mime_types` (text[]) | Pattern 1 (optional hardening) | Migration error on that statement. Fallback: set limits in the Dashboard |
| A2 | Supabase serves the object with the stored `contentType`, so JPEG bytes at `avatar.webp` render correctly | Pitfall 1 | Image might not render. Fallback: Avatar shows initials; then switch the extension per format |
| A3 | React does not replay `<img>` `error` events that fire before hydration | Pitfall 3 | None (the extra check is harmless) |
| A4 | PostgREST surfaces a check violation as `error.code === '23514'` | Pattern 3 | Wrong error copy ("salvar" instead of "nome"). Cosmetic |
| A5 | `app_metadata.provider` is `'google'` for Google sign-ups and `'email'` for password | `/perfil` page | Wrong "Conectado via" text. Cosmetic |
| A6 | `create or replace function` keeps the `on_auth_user_created` trigger bound | Pattern 1 | The trigger would need re-creating. Verify with a test sign-up after the migration |
| A7 | iOS converts HEIC to JPEG with the restricted `accept` list; drawImage of `<img>` honors EXIF | Pitfalls 7, 9 | Format error or rotated avatar on iPhone. Needs a real-device check |
| A8 | `viewportFit: 'cover'` is required for non-zero `env(safe-area-inset-bottom)` on iOS | Pitfall 6 | Bar overlaps the home indicator |
| A9 | `referrerPolicy="no-referrer"` helps Google avatar hotlinking | Pattern 2 | None (fallback covers it) |
| A10 | The Supabase SQL Editor runs the pasted migration atomically | Pattern 1 | Partial application if a statement fails. Mitigation: verification SQL. The planner may wrap the file in `begin; … commit;` for SQL Editor use |

## Open Questions

1. **WebP on Safari/iOS (deviation from D-03).**
   - What we know: no Safari version encodes WebP from canvas. The spec falls back to PNG.
   - What's unclear: whether the owner accepts JPEG for iPhone uploads.
   - Recommendation: implement WebP-first with a JPEG fallback (q 0.85) at the same path `avatar.webp` (honors D-04) and record it as a deviation in the plan/SUMMARY. Alternative: keep PNG on Safari (bigger, about 100 KB). Not recommended.
2. **"Aparece na lista de times" (criterion 2).**
   - What we know: `/times` lists team names only. CONTEXT and UI-SPEC adopt "TopBar avatar + team page lists" as satisfying it.
   - Recommendation: follow UI-SPEC (no player avatars on `/times`) and note it in verification so UAT checks the TopBar avatar on `/times`.
3. **Typed value on server-side name error vs `?erro=` in the URL (UI-SPEC internal tension).**
   - Recommendation: keep the redirect + `?erro=` pattern (matches UI-SPEC and the codebase) and rely on native validation to preserve input in practice. Document the whitespace-only edge case.
4. **Optional bucket hardening (size/MIME limits; pinning object name to `<uid>/avatar.webp` via new storage policies).**
   - Recommendation: include the size/MIME `update storage.buckets` in the migration (cheap, closes "free public file hosting" abuse). Pinning the name requires dropping and recreating three policies. Optional, defer unless the security review asks.
5. **Should sign-up's name input get `minLength={2} maxLength={40}`?** It is outside the listed scope, but it prevents users from silently getting "Jogador". Recommend yes (one-line change).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | build, `node --test` (native TS stripping) | ✓ | v24.18.1 | — |
| npm | scripts | ✓ | 11.16.0 | — |
| Next build/typecheck | gates | ✓ | `npm run typecheck` passes (≈3s). `npm run build` passes (≈8s) — run this session | — |
| Supabase CLI | applying migrations | ✗ (`npx supabase` not installed) | — | Paste the SQL into the Supabase SQL Editor (human action), as init.sql instructs |
| psql / Docker / local Postgres | SQL verification | ✗ | — | Verification queries run in the SQL Editor (human) |
| Real iPhone + Android device | WebP fallback, HEIC, EXIF, safe-area UAT | unknown | — | Manual UAT checkpoint. Desktop Safari covers the WebP fallback partially |
| Supabase project (hosted) with `avatars` bucket | upload/remove | assumed ✓ (app already logs in) | — | — |

**Missing dependencies with no fallback:** none blocking. Migration application and device testing are human checkpoints.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Node built-in `node:test` + `node:assert/strict` (no install). Native TypeScript type stripping on Node 24 |
| Config file | none. Test files `tests/*.test.mjs` import `../src/lib/*.ts` directly (relative paths; the modules must avoid `@/` imports and non-erasable TS such as enums) |
| Quick run command | `node --test "tests/*.test.mjs"` (glob in quotes. **Passing a bare directory fails**, verified this session) |
| Full suite command | `node --test "tests/*.test.mjs" && npm run typecheck && npm run build` |
| Optional script | add `"test": "node --test \"tests/*.test.mjs\""` to package.json (not a dependency) |

Why `.mjs` tests: `tsconfig.json` includes `**/*.ts` and has no `allowImportingTsExtensions`, so a `.ts` test importing `'../src/lib/x.ts'` would fail `tsc` (TS5097). `.mjs` is outside `tsc` (`allowJs: false`), and Node strips the types of the imported `.ts` at runtime. Verified in the scratchpad: 4/4 passing for `initials()`.

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| PERF-01 | `cleanName` trims, rejects <2 / >40 code points, accepts accents/emoji correctly | unit | `node --test tests/profile.test.mjs` | ❌ Wave 0 |
| PERF-01 | DB rejects invalid names, backfill left no invalid rows, sign-up trigger sanitizes | SQL (manual, SQL Editor) | `select count(*) from public.profiles where char_length(name) not between 2 and 40;` → 0. `update public.profiles set name='a' where id=auth.uid()` (as user) → 23514. Constraint exists: `select conname from pg_constraint where conname='profiles_name_len';` | ❌ (checkpoint) |
| PERF-01 | Save name → TopBar and roster show the new name | manual UAT / smoke | `npm run dev`, then edit at /perfil and open /times/[id] | — |
| PERF-02 | `checkFile` (MIME set, 5 MB boundary: 5·1024·1024 ok, +1 rejected), `centerSquare` (landscape, portrait, square) | unit | `node --test tests/avatar-image.test.mjs` | ❌ Wave 0 |
| PERF-02 | Upload on a phone → photo in roster, pitch, TopBar; swap → new photo (cache busted); remove → initials | manual UAT (iOS Safari + Android Chrome) | — | — |
| PERF-03 | `initials()` 2 letters, 1 word, empty → "?", accents, extra spaces | unit | `node --test tests/initials.test.mjs` | ❌ Wave 0 |
| PERF-03 | Broken URL → initials, no broken icon (set `avatar_url` to a 404 URL in the SQL Editor, hard reload) | manual | — | — |
| PERF-04 | Bottom bar shows 4 items <1024px, hidden ≥1024px. "Avaliar" disabled "em breve". Campinho → last team | manual UAT (360×740 + iPhone) | — | — |
| all | Types + build | static | `npm run typecheck && npm run build` | ✅ (scripts exist) |

### Sampling Rate
- **Per task commit:** `node --test "tests/*.test.mjs" && npm run typecheck`
- **Per wave merge:** add `npm run build`
- **Phase gate:** full suite green + migration verification SQL + manual UAT on a real phone before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `tests/initials.test.mjs` — covers PERF-03
- [ ] `tests/profile.test.mjs` — covers PERF-01 (`cleanName`)
- [ ] `tests/avatar-image.test.mjs` — covers PERF-02 (`checkFile`, `centerSquare`). Keep DOM-only `toAvatarBlob` out of the tested surface, or guard it so importing the module in Node doesn't touch `document`
- [ ] (optional) `"test"` script in package.json
- [ ] SQL verification snippet saved in the plan (run by a human after applying the migration)

## Security Domain

`security_enforcement: true`, ASVS level 1, block on high [VERIFIED: .planning/config.json].

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (unchanged; Supabase Auth) | — |
| V3 Session Management | no (unchanged; `@supabase/ssr` cookies refreshed by the proxy) | — |
| V4 Access Control | yes | RLS: `profiles` update `id = auth.uid()`. Storage insert/update/delete `foldername(name)[1] = auth.uid()::text`. `getUser()` inside every Server Action. Private route via the proxy |
| V5 Input Validation | yes | `cleanName` (code points) + DB `check`. File MIME/size check on the client + (optional) bucket `allowed_mime_types`/`file_size_limit` on the server side. Error codes, not raw text, in the URL |
| V6 Cryptography | no | — |
| V12 Files and Resources | yes | Fixed object path, re-encoded image (canvas strips EXIF/GPS metadata and any polyglot payload), public bucket limited to images |
| V13 API (CSRF) | yes | Next Server Actions are POST-only and "compare the Origin header to the Host header ... If these don't match, the request will be aborted" [CITED: node_modules/next/dist/docs/app/guides/data-security.md:548-550] |

### Known Threat Patterns for Next 16 + Supabase

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Editing another user's profile/photo | Tampering / Elevation | Existing RLS (verified). Never use the service role |
| Uploading to another user's folder | Tampering | Storage policies on `foldername(name)[1]` (verified) |
| Abuse of the public bucket as free file hosting (any type/size in own folder) | Tampering / DoS | Bucket `file_size_limit` + `allowed_mime_types` (migration or Dashboard). Optional: pin the object name |
| Arbitrary `avatar_url` (tracking pixel / IP leak to teammates) via direct PostgREST update | Information disclosure | The app never accepts a URL from the client (server computes it). Residual risk through the raw API is **low** at ASVS L1. Optional DB check that `avatar_url` starts with the project's storage URL or Google's host. Record as accepted risk |
| Location leak from photo EXIF/GPS | Information disclosure | Canvas re-encode drops metadata (always re-encode, never upload the original file) |
| XSS via name | Tampering | React escapes text and attributes. No `dangerouslySetInnerHTML` |
| Content spoofing via `?erro=` text | Spoofing | Map codes to fixed copy |
| CSRF on Server Actions | Spoofing | Built-in Origin/Host check + SameSite cookies |
| Sign-up DoS via the trigger + check | DoS | Sanitizing `handle_new_user()` (Pitfall 2) |

## Sources

### Primary (HIGH confidence, read this session)
- Repo: `CLAUDE.md`, `AGENTS.md`, `supabase/migrations/20261209000000_init.sql`, `src/components/{Avatar,TopBar,Pitch,RosterPanel}.tsx`, `src/app/{layout.tsx,times/page.tsx,times/[id]/page.tsx,times/actions.ts,login/actions.ts,login/page.tsx(grep)}`, `src/lib/supabase/{client,server,proxy}.ts`, `src/proxy.ts`, `src/lib/types.ts`, `src/app/globals.css`, `public/sw.js`, `next.config.ts`, `tsconfig.json`, `package.json`, `.planning/config.json`
- Next 16.5.1 docs (installed): `node_modules/next/dist/docs/app/getting-started/mutating-data.md`, `.../guides/forms.md`, `.../guides/server-actions.md`, `.../guides/data-security.md`, `.../api-reference/functions/{revalidatePath,refresh,cookies,generate-viewport}.md`, `.../api-reference/file-conventions/proxy.md`, `.../api-reference/components/image.md`, `.../api-reference/config/next-config-js/staleTimes.md`. Types: `node_modules/next/dist/lib/metadata/types/extra-types.d.ts`
- storage-js 2.120.0 types: `node_modules/@supabase/storage-js/dist/index.d.mts` (upload/getPublicUrl/remove/FileOptions)
- auth-js types: `node_modules/@supabase/auth-js/dist/main/lib/types.d.ts` (UserAppMetadata)
- Local probes: `npm run typecheck` (pass), `npm run build` (pass), `node --test` with TS stripping (pass)

### Secondary (MEDIUM)
- https://supabase.com/docs/guides/storage/security/permissions: upsert = SELECT+INSERT+UPDATE, remove = SELECT+DELETE, getPublicUrl = none
- https://supabase.com/docs/guides/storage/cdn/smart-cdn: query-param cache busting, up to 60s invalidation
- https://supabase.com/docs/guides/storage/buckets/fundamentals and /creating-buckets: bucket-level size/MIME restrictions
- https://caniuse.com/mdn-api_htmlcanvaselement_toblob_type_parameter_webp: Safari/iOS unsupported
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob: PNG fallback, null blob
- https://caniuse.com/mdn-api_canvasrenderingcontext2d_imagesmoothingquality: Chrome 54+, Safari 9.1+, iOS 9.3+, Firefox unsupported (harmless)

### Tertiary (LOW — validate on device)
- WebKit bugs 226950 (canvas WebP), 292350/303803 (HEIC↔JPEG conversion with `accept`), 209849 (drawImage + image-orientation), via WebSearch
- Mozilla bug 1616169 (EXIF orientation convergence), via WebSearch

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. Everything is installed and verified. No new packages.
- Architecture: HIGH. Built on verified Next 16 docs and existing repo patterns.
- Pitfalls: MEDIUM. The trigger and WebP pitfalls are verified (code read + caniuse). iOS HEIC/EXIF/safe-area are LOW and need a device.
- Security: MEDIUM-HIGH. RLS verified in code. Bucket column names assumed.

**Research date:** 2026-12-09
**Valid until:** ~2027-01-08 (stable stack; re-check Safari WebP support if planning slips)
