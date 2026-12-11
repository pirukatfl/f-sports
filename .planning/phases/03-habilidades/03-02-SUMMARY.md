---
phase: 03-habilidades
plan: 02
subsystem: perfil / ratings
status: complete
tags: [habilidades, autoavaliacao, ratings, perfil, css]
requires:
  - "03-01 migration (sports, skills.sport/short, teams.sport, self_ratings 40..99, team_skill_averages) for the live flow"
provides:
  - "src/lib/ratings.ts: pure phase-3 contract (parse, error map, mean/overall/fmt, liveScore, initialValues, buildSheet, vote copy, shirtLine, colleagueLabel, orderColleagues, nextPending, peerSaved, pickTeamId)"
  - "SkillRatings controlled slider list (shared by /perfil and /avaliar)"
  - "saveSelfRatings Server Action"
  - "/perfil sections 02 // Autoavaliação and 03 // Média por time"
  - "Phase-3 CSS classes from the UI-SPEC allowlist"
affects: ["03-03 (/avaliar imports SkillRatings + ratings.ts)", "03-04 (ficha imports buildSheet/SheetData + .ficha/.stat CSS)"]
tech-stack:
  added: []
  patterns:
    - "useActionState dispatched inside startTransition from onSubmit (no <form action>, no auto reset)"
    - "Hidden s.{key} inputs only for scored skills; server parses only the sport's DB keys"
    - "SQLSTATE -> fixed pt-BR copy via Map (never DB text)"
key-files:
  created:
    - src/lib/ratings.ts
    - tests/ratings.test.mjs
    - src/components/SkillRatings.tsx
    - src/app/perfil/SelfRatingForm.tsx
  modified:
    - src/app/perfil/actions.ts
    - src/app/perfil/page.tsx
    - src/app/globals.css
decisions:
  - "Self-rating form submits manually (onSubmit + startTransition(dispatch)) instead of <form action> + SubmitButton, so React 19's post-action form reset cannot flip controlled 'Não sei' checkboxes back"
  - "Self-rating errors return through useActionState (fixed Map copy) instead of ?erro= redirects, so the user's values stay as left on error"
  - "Short skill code span is aria-hidden so the range's accessible name is just the skill name"
  - "A sport with zero skills produces no group (no form can be rendered for it)"
metrics:
  duration: "~25 min"
  completed: 2026-12-10
actuals:
  tokens: 9000
  tasks: 3
  commits: 4
plan_head_before: 5d1746f955760b6b6035c1dd71595f9e9a67a9ef
plan_head_after: c085599c31e7143bd8db95749693de5244f9e32c
---

# Phase 3 Plan 02: Autoavaliação por esporte, contrato de notas e classes da fase — Summary

Self-assessment per sport in /perfil (native 40..99 range + "Não sei", live "Sua nota geral", upsert/delete scoped to the submitted sport through an authenticated Server Action), the integer "Média por time" list, the fully unit-tested pure `ratings.ts` contract that 03-03 and 03-04 import, and every phase-3 CSS class from the UI-SPEC allowlist.

## Tasks

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Tracer: /perfil 02 -> SkillRatings -> saveSelfRatings -> self_ratings upsert + delete | eee52e8 | src/lib/ratings.ts, src/components/SkillRatings.tsx, src/app/perfil/actions.ts, src/app/perfil/SelfRatingForm.tsx, src/app/perfil/page.tsx |
| 2 (RED) | Failing tests for the full ratings contract | 2141d9d | tests/ratings.test.mjs |
| 2 (GREEN) | buildSheet, vote copy, colleague helpers, pickTeamId + /perfil "03 // Média por time" | c3b9fc3 | src/lib/ratings.ts, src/app/perfil/page.tsx |
| 3 | Phase-3 CSS (skills, range per engine, check, stat, ficha, desktop-only, aria-current) | c085599 | src/app/globals.css |

## Verification

- `npm test`: 52/52 pass (18 new in tests/ratings.test.mjs, every ratings.ts export covered).
- `npm run typecheck`: clean.
- `npm run build`: compiles, /perfil dynamic route built (see environment note below).
- Task 1 inline node check and all acceptance greps pass: `saveSelfRatings` exported once, `onConflict: 'user_id,skill'` once, no `error.message` in actions.ts, `id="autoavaliacao"`, one `<SelfRatingForm`, empty state copy, one `type="range"` and one `type="hidden"` in SkillRatings, `useActionState` + `preventDefault`, 2 `new Map`, 0 `^import ` lines in ratings.ts.
- Task 2 greps pass: `export function buildSheet` / `pickTeamId` once each, `localeCompare` present, "03 // Média por time" and `team_skill_averages` once each in page.tsx.
- Task 3 greps pass: webkit and moz thumb rules >= 2 each, `.skills:disabled` once, `.ficha` >= 2, no CSS rule mixes `::-webkit-` and `::-moz-`.

### TDD Gate Compliance (Task 2)

- RED: 2141d9d. The suite failed with `SyntaxError: ... does not provide an export named 'buildSheet'` (the new names did not exist yet).
- GREEN: c3b9fc3. All 18 ratings tests pass.
- REFACTOR: none needed.

### Deferred (live DB, after 03-01's migration is applied)

None of these were run, because the migration from 03-01 is not applied yet:
- Save, reload, then clear one skill with "Não sei" and check the row is deleted.
- Keyboard and screen-reader checks.
- "Média por time" with real votes.
- Range rendering on iOS Safari and Chrome Android.

## Deviations from Plan

The two deviations planned in advance (manual submit instead of `<form action>` + SubmitButton, and errors returned through useActionState instead of `?erro=`) were implemented as written.

### Auto-fixed / small adjustments

**1. [Rule 2 - Accessibility] Short skill code hidden from the range's accessible name**
- **Found during:** Task 1
- **Issue:** The short-code span sits inside the `<label for>`, so the range would be announced as "CHU Chute". The plan's human check expects "Chute".
- **Fix:** The span gets `aria-hidden="true"`. It still shows on screen.
- **Files:** src/components/SkillRatings.tsx
- **Commit:** eee52e8

**2. [Rule 2 - Correctness] A sport with no skills renders no form**
- **Found during:** Task 1
- **Issue:** A team sport with zero skill rows would render a form with nothing to rate, and the action would reject it.
- **Fix:** Groups with no skills are filtered out.
- **Files:** src/app/perfil/page.tsx
- **Commit:** eee52e8

### Environment note (not a code change)

The worktree has no `node_modules`. A Windows junction to the main checkout's `node_modules` was created; it is gitignored and not committed. Turbopack will not compile files outside its detected root, so each `npm run build` ran with a temporary `turbopack.root` set to the main checkout in next.config.ts. That change was reverted with `git checkout -- next.config.ts` right after each build and never committed. This setup is only needed because of the worktree layout; the normal checkout builds without it.

## Known Stubs

None.

## Threat Flags

None. The new surface is `saveSelfRatings`, a Server Action POST endpoint, which the plan's threat model already covers (T-03-12..15). Mitigations applied:
- `getUser()` runs first.
- `isSportKey` validates the sport and the action re-reads that sport's skills.
- The form is parsed only for those keys, with two ASCII digits 40..99.
- The delete is scoped to the sport's keys and `user_id`.
- Errors come from fixed Map copy.

## Self-Check: PASSED

- FOUND: src/lib/ratings.ts, tests/ratings.test.mjs, src/components/SkillRatings.tsx, src/app/perfil/SelfRatingForm.tsx
- FOUND commits: eee52e8, 2141d9d, c3b9fc3, c085599
