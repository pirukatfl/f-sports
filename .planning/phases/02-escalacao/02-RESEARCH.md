# Phase 2: Escalação - Research

**Researched:** 2026-12-10
**Domain:** Postgres constraints, RLS and column privileges (Supabase) + Next.js 16 Server Actions with optimistic UI + an accessible "select, then target" interaction in React 19
**Confidence:** HIGH for the database design: every SQL claim below was run on a real PostgreSQL 16.14 against the repo's own `init.sql`, and the output is pasted. HIGH for the Next 16 APIs, read from `node_modules/next/dist/docs/`. MEDIUM for hosted-Supabase specifics (default grants, `auth.uid()` internals, schema-cache reload), which come from official docs or memory and were not run against the hosted project.

## Summary

The schema already has most of what the phase needs. `team_members` holds `position`, `number` and `slot` with checks, and `unique (team_id, slot)`. Two policies exist: "dono escala" (update) and "dono remove ou jogador sai" (delete). The page already loads every field. The work is one migration, a few Server Actions, and turning `Pitch` and `RosterPanel` into "select, then target" controls that only the owner sees.

The probe turned up five traps the planner must design around:

1. **A swap cannot be done with two client updates, or with one `UPDATE ... CASE`.** Postgres checks a non-deferrable unique constraint on every row as it changes. The single-statement swap failed with `23505` on `team_members_team_id_slot_key`. The fix is a plpgsql function that moves the selected player to the bench (`slot = null`) first, then moves the other player, then sets the target slot, all in one transaction. Nulls never collide in a unique constraint.
2. **Do NOT make `unique (team_id, slot)` deferrable.** It would fix the swap, but it **breaks `accept_invite()`**. That function uses `insert ... on conflict do nothing`, and Postgres refuses deferrable constraints as ON CONFLICT arbiters. The probe failed with `55000` even for an insert that did not conflict. Invites would stop working.
3. **The delete policy lets the owner delete their own row** (`is_team_owner(team_id)` is true for themselves). The probe confirmed this: `rowCount=1`. That would leave a team whose owner is not a member. The owner would still see the team row ("membros veem o time" also checks `owner_id`), but "membros veem elenco" would hide the whole roster from them. D-07 says the owner cannot leave, so the policy must become `role <> 'owner' and (...)`.
4. **"dono escala" lets the owner rewrite `role`, `user_id` and `team_id`** (probe: the owner set another member's `role='owner'`, `rowCount=1`). The fix is a `with check`, plus revoking table-level UPDATE and granting UPDATE only on `(position, number, slot)`. After the fix the probe returns `42501` for `role` and `team_id`.
5. **D-08: there is no cascade from `team_members` to `peer_ratings`.** `peer_ratings` references `teams` and `profiles` only. Removing or leaving a team today keeps every rating the player gave and received. Two composite foreign keys, `(team_id, rated_id)` and `(team_id, rater_id)` → `team_members (team_id, user_id) on delete cascade`, make the ratings disappear with the membership. Verified: removing B deleted the ratings B gave and received, and nothing else.

**Primary recommendation:** Write one migration, `supabase/migrations/20261211000000_escalacao.sql`, with five parts: (a) number dedupe plus `unique (team_id, number)`; (b) a hardened "dono escala" with `with check` and column grants; (c) a hardened delete policy; (d) `set_lineup_slot(p_team, p_user, p_slot)` as **security invoker** plpgsql, using the bench-first swap; (e) composite FKs that cascade ratings. On the app side, add Server Actions in `src/app/times/[id]/actions.ts` that return `{ ok, error }` and call `revalidatePath`. A client `LineupEditor`, rendered only for the owner, uses `useOptimistic` and a pure reducer in `src/lib/lineup.ts`. That reducer mirrors the SQL function and is unit-tested with `node --test`. The player panel is **non-modal**: the pitch must stay clickable as a destination. No new dependencies.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

> As decisões D-01 a D-05 foram enviadas ao usuário como recomendações e adotadas para não travar o fluxo. Se o usuário responder diferente, este arquivo é atualizado e os planos são refeitos.

#### Onde se edita
- **D-01:** A edição acontece **direto na página do time** (`/times/[id]`), sem modo separado. O dono toca (ou foca e aperta Enter) num jogador no elenco ou num slot do campinho; isso seleciona o jogador e abre um painel/menu com: posição (GOL/FIX/ALA/PIV), número da camisa e destino ("Slot 1…5" ou "Banco"), mais "Remover do time". Para membro comum, nada disso é renderizado (ESC-05).
- **D-02:** O fluxo de menu de jogo vale também no campinho: com um jogador selecionado, tocar num slot do campinho (ocupado ou vago) é o "destino". Esc ou "Cancelar" desfaz a seleção. Tudo navegável por teclado (Tab/Enter/Esc, foco visível, `aria-pressed`/`aria-selected` adequados).

#### Slot ocupado
- **D-03:** Mandar um jogador para um slot ocupado **troca os dois de lugar**: o que estava no slot vai para onde o selecionado estava (outro slot ou o banco). A troca é atômica no banco — a `unique (team_id, slot)` atual impede dois updates simples em sequência, então o planejador escolhe entre uma função SQL (ex.: `set_lineup_slot(team, user, slot)` que confere `is_team_owner`) ou tornar a constraint `deferrable`. — **Reversibility:** costly — exige migration nova.

#### Slot e posição
- **D-04:** O campinho continua 1-2-1 com papéis fixos por slot: 1 = GOL, 2 = FIX, 3 e 4 = ALA, 5 = PIV. Ao colocar um jogador num slot, a posição do slot é **sugerida e aplicada se o jogador ainda não tiver posição**; o dono pode mudar a posição livremente depois (posição e slot não são travados entre si). Mandar para o banco não apaga a posição.

#### Número da camisa
- **D-05:** Número de 1 a 99, **único por time**. Migration nova adiciona `unique (team_id, number)` (nulos permitidos). Erro de conflito aparece em pt-BR: "Número já usado por <nome>". O dono pode limpar o número (null). — **Reversibility:** one-way — migration aplicada pelo usuário no SQL Editor do Supabase; antes do unique, a migration resolve duplicatas existentes (ex.: zera o número dos repetidos, mantendo o mais antigo).

#### Salvar
- **D-06:** Cada mudança **salva na hora** (Server Action por ação, ou chamada RPC), e a página revalida. Sem botão "Salvar escalação". Feedback curto de sucesso/erro em pt-BR; erros de RLS viram mensagem amigável.

#### Remover e sair
- **D-07:** "Remover do time" (dono, em outro jogador) e "Sair do time" (membro, para si) pedem **confirmação** antes. O dono **não pode sair** do próprio time — a policy atual já impede (`role <> 'owner'`); o botão "Sair" não aparece para o dono. Quem sai é levado para `/times`.
- **D-08:** Ao remover/sair, as notas daquele jogador no time somem junto se houver cascade; o planejador confirma no schema e não cria nada novo além do necessário.

#### Segurança (vale para o planejador)
- **D-09:** A policy "dono escala" (`for update using is_team_owner(team_id)`) não tem `with check` nem restrição de colunas: hoje o dono poderia mudar `role`, `user_id` ou `team_id` de uma linha. A migration da fase deve fechar isso (ex.: `with check` + revogar update de colunas que não sejam `position, number, slot`, ou passar tudo por função `security definer`). O dono não pode rebaixar a si mesmo nem promover outro a dono nesta fase.

### Claude's Discretion
- Formato visual do painel do jogador (bottom sheet no mobile, card no rail ou popover no desktop), seguindo `docs/DESIGN.md` e as classes existentes.
- Entrada do número (input numérico vs seletor).
- Se a mudança usa Server Actions com `revalidatePath` ou RPC pelo cliente; preferência por Server Actions (padrão do projeto).
- Destaque visual do jogador selecionado e dos destinos válidos (estilo cursor de menu de jogo 16-bit, arte própria).

### Deferred Ideas (OUT OF SCOPE)
- Transferir a posse do time / sair sendo dono — fase futura.
- Formações alternativas (2-2, 1-1-2) — fase futura.
- Arrastar e soltar (drag and drop) — pode vir depois; o fluxo de seleção cobre toque e teclado.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ESC-01 | Dono define a posição de cada jogador (GOL, FIX, ALA ou PIV) | Direct PostgREST `update({ position })` under the hardened "dono escala" policy with column grants (probe P5c). `parsePosition` in `src/lib/lineup.ts`. D-04 auto-fill lives inside `set_lineup_slot` (probe P4/P4b). |
| ESC-02 | Dono define o número da camisa de cada jogador | Dedupe plus `unique (team_id, number)` (probe M). `23505` on `team_members_team_number_key` maps to "Número já usado por <nome>" (probe P5d). The `1..99` check already exists (`23514`, probe P5e). |
| ESC-03 | Dono coloca um jogador como titular num slot de 1 a 5 ou o manda para o banco | `set_lineup_slot` handles bench-first swap, moves to an empty slot, and moves to the bench (`p_slot = null`) (probes P4, P4b, P4c, P4d) |
| ESC-04 | Dono escala por uma interação estilo menu de jogo (selecionar jogador e depois o destino), funcionando no toque e no teclado | Native `<button>` elements with `aria-pressed`, a non-modal panel, Escape handling, a persistent `aria-live` region, and `useOptimistic` with the `applyMove` reducer (Architecture Patterns 2-4) |
| ESC-05 | Membro que não é dono vê o elenco e o campinho, sem controles de edição | The server page renders the static `Pitch`/`RosterPanel` when `!isOwner`. In the DB, a member's UPDATE affects 0 rows (P6), a member's RPC returns `42501 forbidden` (P6b), and anon gets permission denied (P6c). |
| ESC-06 | Dono remove um jogador do time, e um jogador pode sair do time | The hardened delete policy: owner removes another player (P7b), member leaves (P7c), owner cannot delete themselves (P7), member cannot remove the owner (P7d). The composite FKs cascade the ratings (P7b/P7c). |
</phase_requirements>

## Project Constraints (from CLAUDE.md / AGENTS.md)

- No new dependencies without a clear need. No Tailwind, UI kit, ORM or state library. **This phase needs none.**
- Server Components and Server Actions by default. Use `'use client'` only for browser interaction (the owner's editor).
- Use `@/lib/supabase/server` on the server and `@/lib/supabase/client` in the browser. **Never use the service role in the app.**
- Authorization lives in the database (RLS). Every new table needs RLS and policies in the same migration. This phase adds no table, only policies, grants and a function.
- The schema changes only through a **new** migration in `supabase/migrations/`. Never edit `20261209000000_init.sql` or `20261210000000_perfil.sql`. The user pastes migrations into the Supabase SQL Editor.
- Private routes live in `src/lib/supabase/proxy.ts`. `/times/[id]` is already private, so no change is needed.
- Visual: follow `docs/DESIGN.md` and prototypes 02/02b, and reuse existing classes and variables first. Original art only. Respect `prefers-reduced-motion`; `globals.css:44` already disables transitions.
- UI text in pt-BR.
- AGENTS.md: Next.js 16 differs from training data, so read `node_modules/next/dist/docs/` before coding. Done for this research: see Code Examples and Sources.
- Commands: `npm run dev`, `npm run build`, `npm run typecheck`, `npm test` (= `node --test "tests/*.test.mjs"`).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Who may edit the lineup / remove / leave | Database (RLS, grants, function owner check) | API (Server Action authenticates and maps errors) | CLAUDE.md says authorization lives in the DB. Server Actions are public POST endpoints, so render-time gating is not a boundary. |
| Atomic slot swap and position auto-fill (D-03/D-04) | Database (`set_lineup_slot`, one transaction) | Browser (optimistic mirror only) | It needs a transaction and row locks, and PostgREST cannot do multi-row updates with different values. |
| Unique jersey number (D-05) | Database (`unique (team_id, number)`) | API (looks up the conflicting player's name for the message) | Only the DB can enforce it without races. |
| Input parsing (uuid, slot, position, number) | API (Server Action via pure `src/lib/lineup.ts`) | Database (check constraints) | Fail fast with pt-BR messages; the DB checks are the backstop. |
| Showing or hiding edit controls (ESC-05) | Frontend Server (RSC page decides `isOwner`) | — | Non-owners never receive the client editor bundle or its markup. |
| Select-then-target interaction, focus, live announcements | Browser (client `LineupEditor`) | — | Pure client state; nothing persists until a destination is chosen. |
| Refreshing the roster after a change | Frontend Server (`revalidatePath` in the action re-renders the route in the same response) | Browser (`useOptimistic` for instant feedback) | Next 16 returns the action result and the new RSC payload in one roundtrip. |

## Standard Stack

### Core (already installed, no changes)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| next | 16.5.1 [VERIFIED: node_modules/next/package.json] | Server Actions, `revalidatePath`, `refresh`, `redirect` | Project framework |
| react / react-dom | ^19.3.1 [VERIFIED: package.json] | `useOptimistic`, `useTransition`, `startTransition` | Built-in optimistic and pending state; no state library needed |
| @supabase/ssr + supabase-js | ^0.12.7 / ^2.120.0 [VERIFIED: package.json] | `from().update().select()`, `from().delete().select()`, `rpc()` | Project data layer |
| PostgreSQL (Supabase) | hosted; probe used 16.14 [VERIFIED: probe `select version()`] | plpgsql function, unique constraints, column privileges, composite FKs | All features used are long-standing core Postgres |
| node:test | built into Node 24.18.1 [VERIFIED: `node --version`] | Unit tests of pure modules | Phase 1 pattern, no install |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Bench-first swap in a function | `unique (team_id, slot) DEFERRABLE INITIALLY IMMEDIATE` + single `UPDATE ... CASE` | **Rejected.** It breaks `accept_invite()` (`55000`, probe P8d). You would still need a function or RPC, since PostgREST cannot send one multi-row update with per-row values. |
| Column grants + `with check` on the existing policy | Drop the UPDATE policy; route every write through `security definer` functions | It works, but it moves all authorization into hand-written plpgsql that bypasses RLS. That is more SQL to get right and contradicts "authorization lives in RLS". Keep RLS as the barrier. |
| Column grants | `BEFORE UPDATE` trigger that rejects changes to `role/user_id/team_id` | Equivalent protection with more code. Grants are declarative and verified (P5/P5b). |
| `security invoker` swap function | `security definer` | Definer bypasses RLS and column grants, so a bug in the owner check becomes privilege escalation. Invoker keeps RLS, grants and the explicit check as three layers (probe P6b shows the explicit check fires). |
| Composite FK cascade (D-08) | Do nothing now and handle it in phase 3 | Without it, a removed player's ratings keep counting in teammates' averages. A removed member could also still `update` their old ratings, because "edita a própria nota" has no membership check, which is a phase-3 HAB-03 hole. It also costs nothing now: phase 3 has not created any ratings yet. |

**Installation:** none.

## Package Legitimacy Audit

No external packages are installed in this phase. Everything uses Next 16, React 19, supabase-js, Postgres and Node built-ins that are already in `package.json`.

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
Owner taps/presses Enter on a player (roster row button OR occupied pitch spot)
        │
        ▼
[LineupEditor (client)] selected = userId ──► live region: "Rafael selecionado. Escolha o destino."
        │                                     panel (non-modal): Posição · Número · Destino · Remover
        │
        ├── destination chosen (pitch spot button / "Slot N" / "Banco" in panel)
        │        │
        │        ▼
        │   startTransition: moveOptimistic(applyMove(players, id, slot))  ← instant UI
        │        │
        │        ▼
        │   Server Action moveToSlot(teamId, userId, slot)
        │        │  getUser() → parse inputs (lineup.ts) → supabase.rpc('set_lineup_slot')
        │        ▼
        │   Postgres: set_lineup_slot (security invoker)
        │        ├─ is_team_owner(p_team)? no → 42501 'forbidden'
        │        ├─ lock mover row; find occupant of p_slot
        │        ├─ mover.slot = null → occupant.slot = old → mover.slot = p_slot
        │        └─ position := coalesce(position, role_of(slot)) for whoever lands in a slot
        │        │   (RLS "dono escala" + column grants still apply: defense in depth)
        │        ▼
        │   action: error? → { ok:false, error:"pt-BR" } (optimistic state reverts)
        │           ok     → revalidatePath(`/times/${teamId}`) → { ok:true }
        │        ▼
        │   same HTTP response carries the re-rendered RSC page → players prop updates
        │
        ├── position / number change → updateMember(teamId, userId, {position|number})
        │        └─ supabase.from('team_members').update(...).eq(...).select('user_id')
        │             0 rows → "Só o dono..." · 23505 number key → "Número já usado por <nome>"
        │
        └── "Remover do time" → confirm → removeMember → delete().select() → cascade peer_ratings

Member (not owner) → page renders static Pitch + RosterPanel (no buttons, no client editor)
                  → "Sair do time" → confirm → leaveTeam → delete own row → redirect('/times')
```

### Recommended Project Structure
```
supabase/migrations/
└── 20261211000000_escalacao.sql   # dedupe+unique number, policies, grants, set_lineup_slot, rating FKs
src/lib/
└── lineup.ts                      # NEW pure module (no @/ imports): SLOT_POSITION, applyMove,
                                   #   parseSlot/parseNumber/parsePosition/isUuid, error→pt-BR map
src/app/times/[id]/
├── page.tsx                       # derive isOwner; render LineupEditor (owner) or static views
├── actions.ts                     # NEW 'use server': moveToSlot, updateMember, removeMember, leaveTeam
└── LineupEditor.tsx               # NEW 'use client': selection state, useOptimistic, panel, live region
src/components/
├── Pitch.tsx                      # gains optional editable props (no hooks → usable from server & client)
├── RosterPanel.tsx                # same: optional select button per row
└── LeaveTeam.tsx (or inline)      # 'use client' confirm for "Sair do time" (member only)
tests/
└── lineup.test.mjs                # NEW: applyMove mirrors SQL semantics; parsers; message map
```

### Pattern 1: Bench-first atomic swap (security invoker function)
**What:** Move the selected player to `null` first (nulls are distinct in a unique constraint), move the occupant into the freed slot, then place the selected player. One function call is one transaction.
**When to use:** Every slot change, including "to the bench" (`p_slot = null`) and "to an empty slot".
**Verified behavior (probe, PG 16.14, the repo's `init.sql` plus this migration):**
```
OK   P4 dono troca B(slot1) com C(slot2) -> rowCount=1
OK   P4 estado -> B slot 2 position FIX (was null), C slot 1 position GOL (was null)
OK   P4b dono manda D(banco) para slot 1 ocupado por C -> D slot 1 GOL, C slot null (keeps GOL)
OK   P4c dono manda B para banco (null) -> rowCount=1
FAIL P4d slot inválido 9 -> 22023 invalid_slot
FAIL P6b membro tenta rpc -> 42501 forbidden
FAIL P6c anon tenta rpc -> 42501 permissão negada para função set_lineup_slot
```
(The probe cluster's locale is pt-BR, so messages appear in Portuguese. Hosted Supabase returns English. **Always branch on `error.code`, never on message text**, except for the custom `raise exception` messages, which are ours.)

### Pattern 2: Owner-only client editor over shared presentational components
**What:** `Pitch` and `RosterPanel` stay hook-free, with no `'use client'`. They take optional `selectedId?: string` and `onPick?: (target) => void`. When `onPick` is absent they render exactly what they render today, as a Server Component for members. `LineupEditor` (`'use client'`) imports them and passes handlers, which makes them client components in that tree only.
**Why:** It meets ESC-05 by construction: the server never sends edit markup or the editor bundle to non-owners. Functions cannot be passed from a Server Component, so only the client wrapper can make the views interactive.
**Gotcha:** In editable mode, `Pitch` must drop `role="img"` (`Pitch.tsx:13`). `role="img"` makes its children presentational to assistive technology, so the spot buttons would be invisible to screen readers. Use `role="group"` and an `aria-label` such as "Campinho: escolha o destino".

### Pattern 3: Select-then-target, accessible without dependencies
- Every selectable thing is a native `<button type="button">`: roster name cells, pitch spots, and the panel's "Slot 1 · GOL" through "Slot 5 · PIV" and "Banco" buttons. Native buttons give Enter and Space activation, focus, and touch for free.
- The selected player's button has `aria-pressed="true"`. Destination buttons get descriptive labels: `aria-label="Slot 3, ala: vago"` or `"Slot 1, goleiro: Rafael (trocar)"`.
- The **panel is non-modal**, for example a `<section aria-label="Jogador selecionado">` in the rail on desktop and a sticky bottom panel on mobile. **Do not use `dialog.showModal()` for it**: a modal makes the rest of the page inert [CITED: developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog], which would make the pitch untappable and break D-02.
- Escape cancels the selection: a `keydown` listener on `document` while something is selected, removed on cleanup. After canceling, return focus to the button that started the selection.
- Keep **one persistent** live region in the DOM from the first render: `<p className="sr-only" role="status" aria-live="polite">`. Change only its text: "Rafael selecionado. Escolha o destino." / "Rafael foi para o slot 2. Bruno foi para o banco." / errors. This follows phase-1 review WR-07: live regions inserted together with their text are often not announced.
- Visual cursor: use the existing tokens, for example a 2px `--accent` outline plus `--accent-container` fill on the selected row or spot, and a dashed `--pitch-line` pulse-free highlight on valid destinations. Keep the existing 100ms `--t-state` transitions, which `prefers-reduced-motion` already turns off. Original art only.
- Touch: spots are 40px circles (`globals.css:207-211`), which meets WCAG 2.2 AA 2.5.8 (24px minimum) [ASSUMED]. Make the whole `.spot` (dot plus name) the button, so the target grows.
- Confirmation for remove and leave (D-07): reuse the phase-1 inline confirm pattern from `PhotoControls.tsx`. Focus the safe button ("Cancelar") on open, handle Escape to cancel, and return focus afterward. A `<dialog>` with `showModal()` is also acceptable here, since confirmation is a single step. If you use one, put `autofocus` on "Cancelar".

### Pattern 4: Optimistic move with a pure reducer that mirrors the SQL
```ts
// src/lib/lineup.ts — no imports except `import type` (erased by Node type stripping)
import type { Player, Position } from './types';

export const SLOT_POSITION: Record<number, Position> = { 1: 'GOL', 2: 'FIX', 3: 'ALA', 4: 'ALA', 5: 'PIV' };

/** Same semantics as public.set_lineup_slot: bench-first swap + fill empty position. */
export function applyMove(players: Player[], userId: string, slot: number | null): Player[] {
  const mover = players.find((p) => p.user_id === userId);
  if (!mover || mover.slot === slot) return players;
  const from = mover.slot;
  const occupant = slot == null ? undefined : players.find((p) => p.slot === slot);
  return players.map((p) => {
    if (p === mover) return { ...p, slot, position: slot == null ? p.position : p.position ?? SLOT_POSITION[slot] };
    if (p === occupant) return { ...p, slot: from, position: from == null ? p.position : p.position ?? SLOT_POSITION[from] };
    return p;
  });
}
```
```tsx
// LineupEditor.tsx (client) — pattern from node_modules/next/dist/docs/app/guides/interactive-apps.md "Move cards between columns"
const [optimistic, move] = useOptimistic(players, (cur, a: { id: string; slot: number | null }) => applyMove(cur, a.id, a.slot));
function goTo(slot: number | null) {
  const id = selected!;
  startTransition(async () => {
    move({ id, slot });
    const res = await moveToSlot(teamId, id, slot);
    setStatus(res.ok ? describeMove(...) : res.error); // optimistic state reverts automatically on finish
  });
  setSelected(null);
}
```
Server Actions are dispatched one at a time per client [CITED: node_modules/next/dist/docs/app/guides/server-actions.md#sequential-dispatch-on-the-client], so rapid taps queue rather than race. Still, disable destinations while `isPending` if the UI gets confusing.

### Anti-Patterns to Avoid
- **Two `update()` calls from the action to swap.** The second fails with `23505`, or a crash between them leaves a half swap. Always use the RPC.
- **Trusting `isOwner` computed on the page inside the action.** Actions are public POST endpoints [CITED: node_modules/next/dist/docs/app/guides/server-actions.md#security]. Rely on the DB and verify writes.
- **Treating "no error" as success on a plain `update`/`delete`.** RLS silently filters: a member's UPDATE returned `rowCount=0` with no error (P6). Always `.select('user_id')` and treat an empty result as forbidden or missing (phase-1 review IN-04).
- **A modal panel.** It breaks pitch-as-destination (see Pattern 3).
- **Indexing a message map with a client-controlled key** (`MSG[code]`). Use `Object.hasOwn` or a `Map` (phase-1 review WR-03).
- **Passing the whole `Player` object to an action.** Send ids plus the change only, and let the DB re-derive the rest [CITED: server-actions.md#security].

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Atomic swap | App-side "update A, then update B", retries | `set_lineup_slot` plpgsql (one transaction, `for update` locks) | Unique checks fire per row (P1). App-side sequences cannot be atomic over PostgREST. |
| Number uniqueness | Pre-check query in the action | `unique (team_id, number)` + catch `23505` | A pre-check races. The constraint does not. Keep a lookup *after* the error only to name the conflicting player. |
| Column write restriction | JS whitelist of fields | `revoke update` + `grant update (position, number, slot)` | A JS whitelist is bypassed by direct PostgREST calls with the user's JWT. The grant is enforced by Postgres (P5/P5b). |
| Cascading ratings | Delete trigger or action that deletes `peer_ratings` | Composite FK `on delete cascade` | Referential actions are not filtered by the actor's RLS, while `peer_ratings` delete RLS only lets raters delete their own rows. The cascade worked even though the owner cannot delete others' ratings directly (P7b). |
| Focus trap / inert background (confirm only) | Custom trap | `<dialog>.showModal()` (Baseline since March 2022 [CITED: MDN]) or the phase-1 inline confirm | Built in: Escape, focus and inertness are handled for you. |
| Optimistic state | Local copy of `players` synced by hand | `useOptimistic` + `startTransition` | It reverts automatically when the transition ends and rebases on fresh server props. |

**Key insight:** Every rule worth enforcing here (owner-only, column set, unique slot and number, owner cannot leave, ratings follow membership) can be stated declaratively in Postgres and has been proven on a real server. The app layer only parses input, maps error codes to pt-BR, and draws the cursor.

## Runtime State Inventory

Not a rename or refactor phase, so this is omitted, with one data-migration note: the migration **rewrites existing rows**. It sets `number = null` on duplicate numbers per team and keeps the earliest `joined_at` (tiebreak `user_id`). It deletes `peer_ratings` rows whose rater or rated player is no longer a member, which the new FKs require. Both are one-way. The user should run the pre-flight counts in Validation Architecture before pasting the migration.

## Common Pitfalls

### Pitfall 1: The deferrable-constraint "fix" silently kills invites
**What goes wrong:** Changing `unique (team_id, slot)` to `DEFERRABLE` makes every `accept_invite()` call fail.
**Why it happens:** `accept_invite` does `insert into public.team_members (team_id, user_id) values (t, auth.uid()) on conflict do nothing;` [VERIFIED: supabase/migrations/20261209000000_init.sql:87]. Postgres: "deferrable constraints cannot be used as conflict arbiters in an INSERT statement that includes an ON CONFLICT clause" [CITED: postgresql.org/docs/current/sql-createtable.html]. Probe output:
```
FAIL P8c insert sem conflito ... on conflict do nothing com deferrable -> 55000 ON CONFLICT não oferece suporte a restrições de unicidade/restrições de exclusão diferíveis como árbitros [constraint=t8_k_s_key]
FAIL P8d accept_invite-like em team_members com unique(team_id,slot) deferrable -> 55000 ... [constraint=team_members_team_id_slot_key]
```
**How to avoid:** Keep both unique constraints non-deferrable. Use the bench-first function.
**Warning signs:** The invite page errors after the migration.

### Pitfall 2: Owner deletes their own membership
**What goes wrong:** The current delete policy `using (public.is_team_owner(team_id) or (user_id = auth.uid() and role <> 'owner'))` [VERIFIED: init.sql:153-154] lets the owner delete *their own* row through the first branch. Probe: `OK P2b dono apaga a própria linha (buraco D-07) -> rowCount=1`.
**How to avoid:** `using (role <> 'owner' and (public.is_team_owner(team_id) or user_id = auth.uid()))`. After: `P7 dono apaga a própria linha -> rowCount=0`, `P7d D tenta remover o dono -> rowCount=0`.

### Pitfall 3: Column grants on Supabase need a table-level revoke first
**What goes wrong:** `grant update (position, number, slot)` alone changes nothing, because Supabase's default table-level UPDATE remains in effect.
**Why:** "By default, our table will have a table-level UPDATE privilege… If you have both, and you revoke the column-level privilege, the table-level privilege will still be in effect." [CITED: supabase.com/docs/guides/database/postgres/column-level-security]
**How to avoid:** `revoke update on public.team_members from anon, authenticated;` then grant the three columns. Supabase's caveats about `select *` apply to restricted **SELECT** column privileges. We restrict only UPDATE, and `update ... returning user_id, position, number` still worked (P5c).
**Warning signs:** After the migration, an `update ... set role = 'owner'` as the owner succeeds. Check with the verification SQL.

### Pitfall 4: New functions are executable by `anon` on Supabase
**What goes wrong:** Supabase's default privileges grant EXECUTE on new `public` functions to `anon` and `authenticated` [ASSUMED], and Postgres grants EXECUTE to `PUBLIC` by default.
**How to avoid:** `revoke execute on function public.set_lineup_slot(uuid, uuid, int) from public, anon; grant execute ... to authenticated;` (P6c shows anon denied). The function also checks `is_team_owner`, and `auth.uid()` is null for anon, so this is defense in depth.

### Pitfall 5: The RPC is not found right after the migration
**What goes wrong:** supabase-js returns `PGRST202` ("Could not find the function ... in the schema cache").
**How to avoid:** End the migration with `notify pgrst, 'reload schema';` [ASSUMED: Supabase normally auto-reloads on DDL; the notify is harmless]. Call the RPC with **named args matching the SQL parameter names**: `{ p_team, p_user, p_slot }`.

### Pitfall 6: Silent no-op writes look like success
See Anti-Patterns. P6 shows a member's UPDATE returning 0 rows with no error. Every update or delete in an action must `.select('user_id')` and check `data?.length`.

### Pitfall 7: Number input quirks
`<input type="number">` accepts `e`, `-` and `.`, and changes the value on mouse wheel. Use `type="text" inputMode="numeric" pattern="[0-9]*" maxLength={2}` and parse on the server (`parseNumber`: empty → null, integer 1-99, else error) [ASSUMED: common practice, e.g. the GOV.UK design system]. Submit on Enter or with an "OK" button. Add a separate "Limpar número" button that sends null (D-05).

### Pitfall 8: Leaving the team leaves a stale "last team" cookie
`RememberTeam` writes `fs_last_team`. `BottomNav` already ignores a cookie id that isn't in the RLS-filtered team list ("O cookie só vale se for um id da lista (RLS)") [VERIFIED: src/components/BottomNav.tsx, read this session]. **No change is needed.** Just `revalidatePath('/', 'layout')` before `redirect('/times')` in `leaveTeam`.

### Pitfall 9: The displaced player and D-04
D-04 only says "ao colocar um jogador num slot". In a swap, the occupant also lands in a slot (the mover's old one). The recommended function fills the occupant's empty position too, unless the occupant goes to the bench. The probe shows C getting GOL when swapped into slot 1. The planner should keep this, since it is consistent with "colocar um jogador num slot", and mirror it in `applyMove`.

## Code Examples

### Migration skeleton (verified end-to-end on PG 16.14 against the repo's init.sql)
```sql
-- supabase/migrations/20261211000000_escalacao.sql
begin;

-- 1. Número único por time (D-05): zera duplicatas, mantém o mais antigo.
update public.team_members m
   set number = null
  from (
    select team_id, user_id,
           row_number() over (partition by team_id, number order by joined_at, user_id) as rn
      from public.team_members
     where number is not null
  ) d
 where m.team_id = d.team_id and m.user_id = d.user_id and d.rn > 1;

alter table public.team_members
  add constraint team_members_team_number_key unique (team_id, number);

-- 2. "dono escala" com with check + só 3 colunas editáveis (D-09).
drop policy "dono escala" on public.team_members;
create policy "dono escala" on public.team_members for update to authenticated
  using (public.is_team_owner(team_id)) with check (public.is_team_owner(team_id));

revoke update on public.team_members from anon, authenticated;
grant update (position, number, slot) on public.team_members to authenticated;

-- 3. Dono não sai nem se remove (D-07).
drop policy "dono remove ou jogador sai" on public.team_members;
create policy "dono remove ou jogador sai" on public.team_members for delete to authenticated
  using (role <> 'owner' and (public.is_team_owner(team_id) or user_id = auth.uid()));

-- 4. Troca atômica de slot (D-03, D-04).
create function public.set_lineup_slot(p_team uuid, p_user uuid, p_slot int) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  old_slot smallint;
  other uuid;
begin
  if not public.is_team_owner(p_team) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_slot is not null and p_slot not between 1 and 5 then
    raise exception 'invalid_slot' using errcode = '22023';
  end if;

  select slot into old_slot from public.team_members
   where team_id = p_team and user_id = p_user for update;
  if not found then
    raise exception 'not_member' using errcode = 'P0002';
  end if;
  if old_slot is not distinct from p_slot then return; end if;

  if p_slot is not null then
    select user_id into other from public.team_members
     where team_id = p_team and slot = p_slot for update;
  end if;

  -- Estaciona o selecionado no banco (null não colide no unique), depois troca.
  update public.team_members set slot = null where team_id = p_team and user_id = p_user;
  if other is not null then
    update public.team_members
       set slot = old_slot,
           position = case when old_slot is null then position
                           else coalesce(position, case old_slot when 1 then 'GOL' when 2 then 'FIX' when 5 then 'PIV' else 'ALA' end) end
     where team_id = p_team and user_id = other;
  end if;
  if p_slot is not null then
    update public.team_members
       set slot = p_slot,
           position = coalesce(position, case p_slot when 1 then 'GOL' when 2 then 'FIX' when 5 then 'PIV' else 'ALA' end)
     where team_id = p_team and user_id = p_user;
  end if;
end $$;

revoke execute on function public.set_lineup_slot(uuid, uuid, int) from public, anon;
grant execute on function public.set_lineup_slot(uuid, uuid, int) to authenticated;

-- 5. Notas somem com o jogador (D-08).
delete from public.peer_ratings r
 where not exists (select 1 from public.team_members m where m.team_id = r.team_id and m.user_id = r.rated_id)
    or not exists (select 1 from public.team_members m where m.team_id = r.team_id and m.user_id = r.rater_id);

alter table public.peer_ratings
  add constraint peer_ratings_rated_member_fkey
    foreign key (team_id, rated_id) references public.team_members (team_id, user_id) on delete cascade,
  add constraint peer_ratings_rater_member_fkey
    foreign key (team_id, rater_id) references public.team_members (team_id, user_id) on delete cascade;

commit;

notify pgrst, 'reload schema';
```
Names and values in this skeleton are quoted from the schema read this session:
- `init.sql:37-47`: `create table public.team_members ( team_id uuid not null references public.teams on delete cascade, user_id uuid not null references public.profiles on delete cascade, role text not null default 'member' check (role in ('owner', 'member')), position text check (position in ('GOL', 'FIX', 'ALA', 'PIV')), number smallint check (number between 1 and 99), slot smallint check (slot between 1 and 5), joined_at timestamptz not null default now(), primary key (team_id, user_id), unique (team_id, slot) );` [VERIFIED: supabase/migrations/20261209000000_init.sql:37-47]. The auto-generated constraint names `team_members_team_id_slot_key`, `team_members_number_check` and `team_members_pkey` were observed in probe error output. `team_members_team_number_key` and the two FK names are **new names chosen here**.
- `init.sql:54-57`: `create function public.is_team_owner(t uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.teams where id = t and owner_id = auth.uid()); $$;` [VERIFIED: init.sql:54-57]
- `init.sql:152`: `create policy "dono escala" on public.team_members for update to authenticated using (public.is_team_owner(team_id));` [VERIFIED]
- `init.sql:153-154`: `create policy "dono remove ou jogador sai" on public.team_members for delete to authenticated using (public.is_team_owner(team_id) or (user_id = auth.uid() and role <> 'owner'));` [VERIFIED]
- `init.sql:117-126`: `create table public.peer_ratings ( team_id uuid not null references public.teams on delete cascade, rater_id uuid not null references public.profiles on delete cascade default auth.uid(), rated_id uuid not null references public.profiles on delete cascade, skill text not null references public.skills, score smallint not null check (score between 1 and 10), updated_at timestamptz not null default now(), primary key (team_id, rater_id, rated_id, skill), check (rater_id <> rated_id) );`. There is **no** FK to `team_members` today [VERIFIED: init.sql:117-126].
- Slot to position: `SPOTS` in `Pitch.tsx:5-7` is `1: [8, 50], 2: [28, 50], 3: [48, 22], 4: [48, 78], 5: [70, 50]` (1-2-1 attacking right), and `Position = 'GOL' | 'FIX' | 'ALA' | 'PIV'` [VERIFIED: src/lib/types.ts:2]. The slot-to-role map (1 GOL, 2 FIX, 3/4 ALA, 5 PIV) comes from D-04.

### Server Actions (shape)
```ts
// src/app/times/[id]/actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isUuid, parseSlot, parseNumber, parsePosition, lineupError } from '@/lib/lineup';

type Result = { ok: true } | { ok: false; error: string };

export async function moveToSlot(teamId: string, userId: string, slot: number | null): Promise<Result> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();          // actions are public endpoints
  if (!user) return { ok: false, error: 'Sessão expirada. Entre de novo.' };
  const s = parseSlot(slot);
  if (!isUuid(teamId) || !isUuid(userId) || s === undefined) return { ok: false, error: 'Destino inválido.' };

  const { error } = await supabase.rpc('set_lineup_slot', { p_team: teamId, p_user: userId, p_slot: s });
  if (error) return { ok: false, error: lineupError(error.code) };   // 42501, P0002, 22023, 23505
  revalidatePath(`/times/${teamId}`);                                  // re-render ships in same response
  return { ok: true };
}

export async function updateMember(teamId: string, userId: string, patch: { position?: unknown; number?: unknown }): Promise<Result> {
  // parse → supabase.from('team_members').update(fields).eq('team_id', teamId).eq('user_id', userId).select('user_id')
  // error.code === '23505' → look up who has the number:
  //   from('team_members').select('profiles(name)').eq('team_id', teamId).eq('number', n).neq('user_id', userId).maybeSingle()
  //   → `Número já usado por ${name}`
  // !data?.length → 'Só o dono do time pode mudar a escalação.'
}

export async function removeMember(teamId: string, userId: string): Promise<Result> {
  // delete().eq(...).select('user_id'); empty → 'Não foi possível remover este jogador.'
}

export async function leaveTeam(teamId: string): Promise<Result> {
  // delete own row (.eq('user_id', user.id)).select('user_id'); empty → error;
  // ok → revalidatePath('/', 'layout'); redirect('/times')   // redirect throws: call last
}
```
- The `revalidatePath(path)` signature, and the rule that a literal path needs no `type`, come from [CITED: node_modules/next/dist/docs/app/api-reference/functions/revalidatePath.md]. Calling it in a Server Action "Updates the UI immediately (if viewing the affected path)".
- `refresh()` from `next/cache` would also work, since the page is dynamic and nothing is tagged. `revalidatePath` is preferred because it also clears prefetched copies [CITED: refresh.md "Client cache behavior"]. It is also consistent with phase 1.
- `redirect` throws, so revalidate before it [CITED: mutating-data.md "Redirect after a mutation"].
- Bound args (`action.bind(null, teamId)`) and direct call args are visible to the client and **not encrypted**. Only inline-closure variables are [CITED: forms.md "Passing additional arguments"; server-actions.md "Closure variable encryption"]. That is fine here, because ids are not secrets and the DB authorizes.

### Page: derive isOwner
```ts
// page.tsx: add owner_id to the team select (RLS already lets members read teams)
supabase.from('teams').select('id, name, owner_id').eq('id', id).maybeSingle()
const isOwner = !!user && team.owner_id === user.id;
// isOwner ? <LineupEditor teamId players meId /> : <><Pitch players/><RosterPanel players meId/></>
// !isOwner && <LeaveTeam teamId />   (owner never sees "Sair do time" — D-07)
```
`is_team_owner` is defined by `teams.owner_id = auth.uid()` (init.sql:56), so `owner_id` is the same source of truth as the DB check.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `redirect('?erro=...')` after every form action | Actions return `{ ok, error }`; `revalidatePath`/`refresh` ships the re-rendered RSC in the **same response** | Next 15/16 docs | No extra fetch. `useOptimistic` gives instant feedback. Keep `redirect` only for `leaveTeam`. |
| `router.refresh()` from the client after an action | `refresh()` callable inside Server Actions (`next/cache`) | Next 16 docs | Not needed here (`revalidatePath` covers it). Do not call `refresh()` outside actions, because it throws. |
| Custom focus traps for modals | `<dialog>.showModal()` (Baseline since 2022) | — | Use it only for confirmation, never for the lineup panel. |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Hosted Supabase grants EXECUTE on new public functions to `anon`/`authenticated` via default privileges | Pitfall 4 | Low. The migration revokes from `public, anon` and grants to `authenticated` either way. |
| A2 | `notify pgrst, 'reload schema'` is needed or harmless after creating the RPC | Pitfall 5, migration | Low. If it is unnecessary, it is a no-op. |
| A3 | Hosted `auth.uid()` reads `request.jwt.claims ->> 'sub'`, so the impersonation SQL below works in the SQL Editor | Validation Architecture | Low. If not, the user can use the SQL Editor's "Role / impersonate user" selector. |
| A4 | supabase-js surfaces the Postgres SQLSTATE (`42501`, `23505`, `P0002`, `22023`) in `error.code` for both `.rpc()` and `.update()` | Server Actions | Medium. If not, the friendly messages degrade to a generic one. Verify during UAT by triggering a duplicate number. |
| A5 | 40px pitch targets meet WCAG 2.2 AA target size; the text-type numeric input is better than `type=number` | Pattern 3, Pitfall 7 | Low (UX only) |
| A6 | Hosted Supabase Postgres (15/17) behaves like the 16.14 probe for per-row unique checks, ON CONFLICT and deferrable, column grants, and FK cascade under RLS | All SQL | Low. These are documented core Postgres behaviors, unchanged across these versions. |

## Open Questions

1. **D-08 scope: add the composite FKs now, or defer to phase 3?**
   - What we know: there is no cascade today (init.sql:117-126). Phase 3 has not created ratings yet, so the cleanup `delete` will almost certainly remove 0 rows. The FKs also close a phase-3 hole: a removed member could still edit their old ratings.
   - What's unclear: D-08 says "não cria nada novo além do necessário".
   - Recommendation: include the FKs (part 5). It is two constraints, it is verified, and it makes "somem junto se houver cascade" true. If the user objects, drop part 5. Nothing else depends on it.
2. **Should the displaced player also get the slot's position (Pitfall 9)?** Recommendation: yes, and mirror it in `applyMove`. Revert both places together if the user disagrees.
3. **Concurrent edits by two owner devices.** Two simultaneous moves into the same empty slot: the second raises `23505` on `team_members_team_id_slot_key`. Map it to "A escalação mudou. Tente de novo." There is only one owner per team, so a per-team advisory lock is not worth it.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | tests, build | ✓ | 24.18.1 | — |
| npm | scripts | ✓ | 11.16.0 | — |
| Supabase hosted project + SQL Editor | applying the migration, DB verification | ✓ (user applies manually) | — | — |
| Local Postgres / Supabase CLI / Docker / psql | automated DB tests | ✗ in this project | — | Manual verification SQL in the SQL Editor (as in phase 1). A portable PG 16.14 exists on this machine in another project's folder and was used read-only for this research's probe. It is **not** a project dependency, so plans must not rely on it. |

**Missing dependencies with no fallback:** none.
**Missing dependencies with fallback:** automated DB tests are replaced by the scripted verification SQL below.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Node built-in `node:test` + `node:assert/strict`, with native TS type stripping on Node 24 |
| Config file | none. `tests/*.test.mjs` import `../src/lib/*.ts` by relative path. Tested modules must have no `@/` imports, no enums, and only `import type` from other files. |
| Quick run command | `npm test` (= `node --test "tests/*.test.mjs"`) [VERIFIED: package.json] |
| Full suite command | `npm test && npm run typecheck && npm run build` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ESC-01 | `parsePosition` accepts only GOL/FIX/ALA/PIV and rejects others or prototype keys | unit | `node --test tests/lineup.test.mjs` | ❌ Wave 0 |
| ESC-02 | `parseNumber`: '' → null, '7' → 7, '07' → 7, '0'/'100'/'1.5'/'e'/'-3' → invalid | unit | `node --test tests/lineup.test.mjs` | ❌ Wave 0 |
| ESC-02 | 23505 on the number key → "Número já usado por <nome>"; DB dedupe and unique | manual SQL + UAT | verification SQL §2 | — |
| ESC-03 | `applyMove`: to an empty slot; swap slot↔slot; swap bench↔slot (occupant to bench); to bench; no-op on the same slot; position fill only when null; bench keeps position; displaced player gets the old slot's role | unit | `node --test tests/lineup.test.mjs` | ❌ Wave 0 |
| ESC-03 | `parseSlot`: 1..5 and null accepted; 0, 6, '3', NaN rejected | unit | same | ❌ Wave 0 |
| ESC-03 | SQL function swap semantics match `applyMove` | manual SQL | verification SQL §3 | — |
| ESC-04 | Touch and keyboard flow, Escape cancel, focus return, live announcements | manual UAT | phone + keyboard-only pass | — |
| ESC-05 | Non-owner sees no buttons; DB rejects member writes | manual UAT + SQL | verification SQL §4 | — |
| ESC-06 | Remove and leave; owner cannot leave or be removed; ratings cascade | manual SQL + UAT | verification SQL §5 | — |
| all | `lineupError(code)` maps known codes, falls back to a generic message for unknown codes and `__proto__` | unit | `node --test tests/lineup.test.mjs` | ❌ Wave 0 |
| all | Types + build | static | `npm run typecheck && npm run build` | ✅ |

### Sampling Rate
- **Per task commit:** `npm test && npm run typecheck`
- **Per wave merge:** `npm test && npm run typecheck && npm run build`
- **Phase gate:** Full suite green, migration applied, verification SQL run (all expected results), and manual UAT on a real phone plus a keyboard-only desktop pass, all before `/gsd-verify-work`.

### Verification SQL (for the user to paste in the SQL Editor, each block in `begin … rollback`)
1. **Pre-flight (before the migration):** `select team_id, number, count(*) from public.team_members where number is not null group by 1,2 having count(*) > 1;` (rows that will be nulled) and `select count(*) from public.peer_ratings r where not exists (select 1 from public.team_members m where m.team_id=r.team_id and m.user_id=r.rated_id) or not exists (select 1 from public.team_members m where m.team_id=r.team_id and m.user_id=r.rater_id);` (rows that will be deleted).
2. **Constraints present:** `select conname from pg_constraint where conname in ('team_members_team_number_key','peer_ratings_rated_member_fkey','peer_ratings_rater_member_fkey');` → 3 rows. Grants: `select privilege_type, column_name from information_schema.column_privileges where table_name='team_members' and grantee='authenticated' and privilege_type='UPDATE';` → position, number, slot only.
3. **Impersonated owner swap:** `begin; set local role authenticated; select set_config('request.jwt.claims', json_build_object('sub','<OWNER_UUID>','role','authenticated')::text, true); select public.set_lineup_slot('<TEAM>','<PLAYER>',1); select user_id, slot, position from public.team_members where team_id='<TEAM>'; rollback;`
4. **Impersonated member:** the same with `<MEMBER_UUID>`. `set_lineup_slot` → `ERROR 42501 forbidden`. `update public.team_members set slot=5 where team_id='<TEAM>' returning 1;` → 0 rows. As the owner: `update ... set role='owner' ...` → `42501 permission denied`.
5. **Delete rules:** as the owner, `delete from public.team_members where team_id='<TEAM>' and user_id='<OWNER_UUID>' returning 1;` → 0 rows.

### Wave 0 Gaps
- [ ] `src/lib/lineup.ts`: pure module (SLOT_POSITION, applyMove, parsers, isUuid, lineupError)
- [ ] `tests/lineup.test.mjs`: covers ESC-01/02/03 logic and the error map
- [ ] `.planning/phases/02-escalacao/02-verify.sql` (optional): the verification SQL above with placeholders, so UAT is copy-paste

## Security Domain

### Applicable ASVS Categories (Level 1)

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes (indirect) | `supabase.auth.getUser()` at the start of every action. Supabase Auth unchanged. |
| V3 Session Management | no change | `@supabase/ssr` cookies plus the existing proxy |
| V4 Access Control | **yes, core** | RLS "dono escala" with `using` + `with check`; column grants `(position, number, slot)`; delete policy `role <> 'owner' and (...)`; `set_lineup_slot` security invoker with an explicit owner check; EXECUTE revoked from anon |
| V5 Input Validation | yes | `src/lib/lineup.ts` parsers (uuid, slot 1..5 or null, position enum, number 1..99 or null) plus the DB checks and unique constraints |
| V6 Cryptography | no | — |
| V7 Error Handling | yes | Map SQLSTATE to fixed pt-BR strings. Never echo `error.message`/`details` to the client (they leak constraint and table names). Use `Object.hasOwn` for the map lookups. |

### Known Threat Patterns for Next 16 Server Actions + Supabase RLS

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Direct POST to an action, or direct PostgREST call with a member's JWT | Elevation of privilege | DB-level checks: verified P6/P6b/P6c (member update = 0 rows, RPC forbidden, anon denied) |
| Owner rewrites `role`/`team_id`/`user_id` (self-promotion, moving a row to another team) | Tampering / EoP | Revoke table UPDATE, grant 3 columns, `with check` (P5/P5b → 42501) |
| Owner deletes self, orphaning the team | Tampering / DoS | Delete policy `role <> 'owner'` (P7 → 0 rows) |
| Removed member keeps influencing averages, or edits old ratings | Tampering | Composite FK cascade (P7b/P7c) |
| Race between the two halves of a swap | Tampering (integrity) | Single-transaction function with `for update` row locks |
| Leaking DB internals through error text | Information disclosure | Fixed pt-BR messages keyed by `error.code` |
| `security definer` function abuse | EoP | The function is `security invoker` with `set search_path = ''` |

## Sources

### Primary (HIGH confidence)
- Repo files read this session: `supabase/migrations/20261209000000_init.sql` (full), `supabase/migrations/20261210000000_perfil.sql`, `src/app/times/[id]/page.tsx`, `src/app/times/actions.ts`, `src/app/perfil/actions.ts`, `src/app/perfil/PhotoControls.tsx`, `src/components/{Pitch,RosterPanel,SubmitButton,RememberTeam,BottomNav}.tsx`, `src/lib/{types,profile,nav}.ts`, `src/lib/supabase/server.ts`, `tests/profile.test.mjs`, `package.json`, `tsconfig.json`, `next.config.ts`, `src/app/globals.css` (relevant ranges), `docs/DESIGN.md`, `docs/BRIEFING.md`, phase-1 `01-VALIDATION.md` and `01-REVIEW.md`
- **Live probe:** PostgreSQL 16.14, a throwaway cluster in the session scratchpad with Supabase-like `anon`/`authenticated` roles, `auth.uid()` and default grants. It applied the repo's `init.sql` (storage section stripped) and the exact migration skeleton above. All P1-P8d outputs quoted in this file come from that run. The cluster was stopped afterward.
- `node_modules/next/dist/docs/app/getting-started/mutating-data.md`, `guides/server-actions.md`, `guides/forms.md`, `guides/interactive-apps.md` (Step 5), `api-reference/functions/revalidatePath.md`, `api-reference/functions/refresh.md`. Next 16.5.1 installed.
- postgresql.org/docs/current/sql-createtable.html: non-deferred uniqueness, DEFERRABLE, ON CONFLICT arbiter restriction, NULLS DISTINCT

### Secondary (MEDIUM confidence)
- supabase.com/docs/guides/database/postgres/column-level-security: table-level revoke requirement and caveats
- developer.mozilla.org `<dialog>`: `showModal()` inertness, Escape/cancel, autofocus, Baseline status

### Tertiary (LOW confidence)
- Supabase default function grants, `notify pgrst` reload, hosted `auth.uid()` internals, numeric input practice (see the Assumptions Log)

## Metadata

**Confidence breakdown:**
- Database design: HIGH. Proven on a real Postgres with the repo's schema, including the negative cases.
- Next 16 action/revalidation pattern: HIGH. Read from the installed docs.
- Interaction and a11y pattern: MEDIUM. Standard native-HTML approach; needs a device and keyboard UAT.
- Hosted-Supabase specifics: MEDIUM/LOW, as logged in Assumptions.

**Research date:** 2026-12-10
**Valid until:** 2027-01-09 (stable stack; re-check if Next or Supabase major versions change)
