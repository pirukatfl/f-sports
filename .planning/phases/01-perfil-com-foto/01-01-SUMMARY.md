---
phase: 01-perfil-com-foto
plan: 01
subsystem: ui
tags: [nextjs, server-actions, supabase, rls, react-19, node-test]
status: complete

requires: []
provides:
  - "Private route /perfil (identity block + display-name form)"
  - "updateName Server Action (session re-check, RLS-scoped write, fixed status codes)"
  - "cleanName name rule (trim, 2..40 code points) + node:test suite"
  - "SubmitButton client component with useFormStatus pending state"
  - "TopBar user cell linking to /perfil (current='perfil')"
  - "npm test script"
affects: [01-02, 01-03, 01-04, 01-05]

actuals:
  tokens: 4300
  tasks: 2
  commits: 3
plan_head_before: 48949a7355a3d8028177934824f5dcac216c0556
plan_head_after: b140b70f3a23beb2f0da7e12d5e6ca75afd406dd

tech-stack:
  added: []
  patterns:
    - "Fixed status codes in the URL (?ok=nome, ?erro=nome|salvar) mapped to fixed pt-BR copy; unknown codes render nothing"
    - "Pure validation module with no imports, loadable by Node type stripping, shared by action and tests"

key-files:
  created:
    - src/lib/profile.ts
    - tests/profile.test.mjs
    - src/app/perfil/actions.ts
    - src/app/perfil/page.tsx
    - src/components/SubmitButton.tsx
  modified:
    - src/components/TopBar.tsx
    - package.json

key-decisions:
  - "Salvar nome uses btn-accent btn-block at every width (no desktop right-alignment): the class allowlist forbids a new responsive class and globals.css belongs to plan 01-03. Listed for owner review at UAT."
  - "Name length is counted with Array.from (code points) to match Postgres char_length; input maxLength counts UTF-16 units so it is never looser than the server rule."

requirements-completed: [PERF-01]

coverage:
  - id: D1
    description: "cleanName rule: trim, 2..40 code points, non-string -> null"
    requirement: PERF-01
    verification:
      - kind: unit
        ref: "tests/profile.test.mjs (8 tests)"
        status: pass
    human_judgment: false
  - id: D2
    description: "/perfil page builds as a private dynamic route whose form posts to updateName"
    requirement: PERF-01
    verification:
      - kind: other
        ref: "next build --webpack lists /perfil; .next/app-path-routes-manifest.json has /perfil/page"
        status: pass
    human_judgment: false
  - id: D3
    description: "Saving a name at /perfil shows it in the TopBar and in the /times/[id] roster; pending state and error/ok copy behave as in UI-SPEC"
    requirement: PERF-01
    verification: []
    human_judgment: true
    rationale: "Needs a live Supabase session and visual confirmation across two routes (plan human-check)"

duration: 15min
completed: 2026-12-10
---

# Phase 1 Plan 01: Perfil com foto, walking skeleton (nome) Summary

**Private `/perfil` route where a signed-in player edits the display name through an RLS-scoped Server Action, with the TopBar user cell as the entry point.**

## Accomplishments

- `cleanName` (trim, 2..40 Unicode code points) with 8 node:test cases, written RED first.
- `updateName` re-checks `supabase.auth.getUser()`, validates, updates `profiles` with the user's own client (RLS "edita o próprio perfil"), maps check_violation 23514 to `?erro=nome`, other errors to `?erro=salvar`, revalidates the root layout and redirects to `?ok=nome`. No service role.
- `/perfil` page: identity block (eyebrow, h1 with `overflow-wrap: anywhere`, "Conectado via Google|e-mail · times line") and the name form with native `required/minLength/maxLength`, `SubmitButton` showing "Salvando…" while pending.
- TopBar: avatar + first name is one `<Link href="/perfil" aria-label="Meu perfil">` with `aria-current="page"` on /perfil and a 120px ellipsis on the name; the mobile "Sair" form stays a sibling.
- `npm test` script added.

## Task Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 (RED) | 2d48436 | test(01-01): failing cleanName tests |
| 1 (GREEN) | 3c95667 | feat(01-01): /perfil route, updateName, cleanName, SubmitButton |
| 2 | b140b70 | feat(01-01): TopBar link to /perfil and npm test script |

## Verification

- `npm test`: 8 pass, 0 fail.
- `npm run typecheck`: clean.
- `next build --webpack`: succeeds; `/perfil` listed; `.next/app-path-routes-manifest.json` contains `/perfil/page`.
- Plan grep acceptance criteria all met (`revalidatePath('/', 'layout')`, `auth.getUser()`, `23514`, `useFormStatus`, copy strings, `maxLength={40}`, no `service_role`, TopBar link/aria-label/'perfil', `current="perfil"`, `"test"` script).
- Not run (needs live Supabase): the plan's human-check (save name, see it in TopBar and roster).

## Deviations from Plan

### Environment-driven

**1. [Rule 3 - Blocking] `npm run build` (Turbopack) fails inside the worktree**
- **Found during:** Task 1 verification
- **Issue:** `node_modules` is a junction to the main checkout; Turbopack refuses to resolve `next/package.json` outside the worktree root ("Could not find the Next.js package"). This is a worktree artifact, not a code problem.
- **Fix:** Verified with `npx next build --webpack` instead (same compile, TypeScript and route manifest). No project config changed. Run `npm run build` in the main checkout after merge to confirm the Turbopack path.
- **Files modified:** none

### Plan-recorded deviation (applied as written)

- "Salvar nome" is `btn-block` at all widths instead of right-aligned on desktop (see key-decisions). For owner review at UAT.

Otherwise the plan was executed as written.

## Known Stubs

None.

## Threat Flags

None. All surface (Server Action POST, RLS write, query-code rendering) is covered by T-01-01..T-01-03 and mitigated as planned.

## Notes for Later Plans

- `src/app/perfil/page.tsx` has a JSX comment where plan 01-04 wraps the identity block with photo controls; 01-05 mounts BottomNav.
- TopBar passes `name={fullName}` to `Avatar`; 01-03's two-initial Avatar gets the full name.
- The DB-side name rule (check constraint, plan 01-02) is already handled: error code 23514 maps to `?erro=nome`.

## Self-Check: PASSED

- FOUND: src/lib/profile.ts, tests/profile.test.mjs, src/app/perfil/actions.ts, src/app/perfil/page.tsx, src/components/SubmitButton.tsx
- FOUND commits: 2d48436, 3c95667, b140b70
