---
phase: 01-perfil-com-foto
plan: 05
subsystem: ui
tags: [navigation, bottom-nav, cookie, safe-area, server-components, css]
requires: ["01-01", "01-03", "01-04"]
provides:
  - "LAST_TEAM_COOKIE ('fs_last_team') in src/lib/nav.ts, safe for client and server"
  - "BottomNav async Server Component (Campinho, Times, Avaliar em breve, Perfil) with own inline SVG icons"
  - "RememberTeam client effect that writes the last opened team cookie"
  - "viewportFit: 'cover' in the root viewport"
  - ".bottomnav CSS: 4-column grid, safe-area, desktop hide, .frame:has(.bottomnav) padding"
affects: [/times, /times/[id], /perfil]
tech-stack:
  added: []
  patterns: ["server reads cookie but builds hrefs only from RLS-visible DB ids", "cookie written in a client useEffect (Server Components cannot set cookies)"]
key-files:
  created: [src/lib/nav.ts, src/components/BottomNav.tsx, src/components/RememberTeam.tsx]
  modified: [src/app/globals.css, src/app/layout.tsx, src/app/times/page.tsx, "src/app/times/[id]/page.tsx", src/app/perfil/page.tsx]
decisions:
  - "Campinho on /times and /perfil: cookie id accepted only if present in the user's RLS-scoped teams list, else first team by created_at, else /times; on /times/[id] it points to that team (teamId prop, no extra query)"
  - "Bar rendered by the three private pages, never by the root layout, so /login and /convite/[token] never show it"
status: complete
metrics:
  completed: 2026-12-10
actuals:
  tokens: 2100
  tasks: 2
  commits: 2
plan_head_before: 0e0cbf71d3797bf1bcb372f72e8c7112a20187a3
plan_head_after: 4701b26327f4de5d6c7d91fd6312a1f1d0b09f0c
requirements-completed: [PERF-04]
---

# Phase 1 Plan 05: Barra inferior mobile Summary

Mobile bottom bar (Campinho, Times, Avaliar "em breve", Perfil) on /times, /times/[id] and /perfil, with Campinho resolved server-side from the last opened team (validated against the user's RLS-visible teams), `viewportFit: 'cover'` and safe-area padding.

## Tasks

| Task | Name | Commit |
|------|------|--------|
| 1 (tracer) | BottomNav + nav constant + CSS + viewport-fit, mounted on /times | 9486ab5 |
| 2 | RememberTeam cookie writer; bar mounted on /times/[id] and /perfil | 4701b26 |

## Verification

- `npm test`: 20 pass, 0 fail
- `npm run typecheck`: clean
- `npm run build`: passes (routes /times, /times/[id], /perfil dynamic)
- Grep acceptance checks pass, including guards: no `BottomNav` in /login or /convite/[token]
- Tracer gate: Task 1 `<verify>` re-run end-to-end (typecheck, build, greps) passed before Task 2

## Deviations from Plan

None - plan executed as written.

## Threat model

T-01-17 mitigated: the raw cookie text is only compared with ids from the RLS-scoped `teams` query; href is built from the DB row. T-01-18 accepted (cookie holds only a team UUID, SameSite=Lax, Secure on https). T-01-SC: no packages added, icons are inline SVG.

## Known Stubs

None. ("Avaliar" is intentionally disabled with "em breve" until Phase 3, per D-09.)

## Human checks pending (browser/device)

At 360x740, 1023px and 1024px: bar visible/hidden, current item dark, Avaliar grey and not focusable; Campinho from /perfil opens the last opened team, user without teams goes to /times; no bar on /login or /convite; last roster row, "Convidar por link" and "Salvar nome" visible above the bar; iPhone home-indicator inset. Not run here (no browser).

## Self-Check: PASSED

Files exist (nav.ts, BottomNav.tsx, RememberTeam.tsx) and commits 9486ab5, 4701b26 are in history.
