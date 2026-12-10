---
phase: 01-perfil-com-foto
plan: 03
subsystem: ui
tags: [avatar, initials, pitch, react-client-component, css]
requires: []
provides:
  - "initials(name) pure helper (src/lib/initials.ts)"
  - "Client Avatar with 2 initials, per-src failure fallback, sm/default/lg, decorative mode, className override"
  - "Pitch starter face (40px dot.face) with 2-digit number badge"
affects: [01-01 TopBar, 01-04 /perfil large avatar]
tech-stack:
  added: []
  patterns: ["failed-src state + img.complete/naturalWidth pre-hydration check", "node --test with Node type stripping on a dependency-free .ts"]
key-files:
  created: [src/lib/initials.ts, tests/initials.test.mjs]
  modified: [src/components/Avatar.tsx, src/components/Pitch.tsx, src/app/globals.css]
decisions:
  - "No overflow:hidden on .spot .dot.face (badge sits outside the circle); inner image clipped by its own border-radius"
status: complete
metrics:
  completed: 2026-12-10
actuals:
  tokens: 3500
  tasks: 2
  commits: 3
plan_head_before: 48949a7355a3d8028177934824f5dcac216c0556
plan_head_after: ccc13ac6e66dcc8af0f76ece48d22a53052e8873
requirements-completed: [PERF-03]
---

# Phase 1 Plan 03: Avatar com iniciais e rosto no campinho Summary

Client `Avatar` with up to 2 NFC-safe initials and a failure fallback (onError plus pre-hydration `naturalWidth` check) that never shows a broken image, reused by TopBar and roster unchanged, plus a 40px face with number badge on each pitch starter.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 (tracer, tdd) | initials() + client Avatar + Avatar CSS | 6a757b8 (RED test), 03bc480 (GREEN + Avatar + CSS) |
| 2 | Pitch face + number badge + pitch CSS | ccc13ac |

## Verification

- `node --test tests/initials.test.mjs`: 7 pass, 0 fail (RED confirmed first: module missing)
- `npm run typecheck`: pass
- `npx next build --webpack`: pass (Turbopack `npm run build` not used through the node_modules junction, per instructions)
- Acceptance greps: all met; `onClick` count in Pitch.tsx is 0; `git hash-object src/components/RosterPanel.tsx` = e40cede63830744c5e8bd52f7ac6974d2fa16acb (untouched)
- Tracer gate: verify re-run end-to-end passed; expansion (Task 2) proceeded.
- Human check (pitch faces/badges, 404 avatar fallback, TopBar avatar on /times) NOT run: needs a browser plus a modified DB row; left for end-of-phase verification.

## Deviations from Plan

None - plan executed exactly as written. Test file also includes a "same initials, different people" case (RM / RM) covering the plan's duplicate-initials truth.

## Known Stubs

None.

## Threat Flags

None. T-01-09 mitigated (`referrerPolicy="no-referrer"`), T-01-11 mitigated (React escaping, initials() returns at most 2 code points), T-01-10 accepted per plan.

## Self-Check: PASSED

- FOUND: src/lib/initials.ts, tests/initials.test.mjs, src/components/Avatar.tsx, src/components/Pitch.tsx, src/app/globals.css
- FOUND commits: 6a757b8, 03bc480, ccc13ac
