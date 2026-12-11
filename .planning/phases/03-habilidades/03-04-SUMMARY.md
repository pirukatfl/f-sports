---
phase: 03-habilidades
plan: 04
subsystem: times / ficha
status: complete
tags: [habilidades, ficha, elenco, escalacao, nota-geral]
requires:
  - "03-01 migration (teams.sport, skills.sport/short/sort, self_ratings readable by logged-in users, team_skill_averages aggregates for members only)"
  - "03-02 ratings.ts (buildSheet, SheetData, Skill, mean, fmt, sheetVotes, shirtLine) and .ficha/.stat CSS"
provides:
  - "src/components/PlayerSheet.tsx: hook-free ficha body (Média do time, Autoavaliação, votes line, Avaliar/Editar action, per-skill table)"
  - "src/app/times/[id]/TeamRoster.tsx: member client island (selectable roster + non-modal Ficha panel)"
  - "Owner ficha inside the Escalando panel of LineupBoard"
  - "Integer overall on the whole /times/[id] page"
affects:
  - "03-03 (/avaliar): PlayerSheet links to /avaliar?time={teamId}&colega={userId}; route is built by 03-03"
tech-stack:
  added: []
  patterns:
    - "Server page builds Record<userId, SheetData> (plain data) and passes it to client islands"
    - "Panel pattern copied from LineupBoard: titleRef focus on open, opener focus on close, Esc via latest-close ref, listener only while open"
key-files:
  created:
    - src/components/PlayerSheet.tsx
    - src/app/times/[id]/TeamRoster.tsx
  modified:
    - src/app/times/[id]/page.tsx
    - src/app/times/[id]/LineupBoard.tsx
    - src/components/RosterPanel.tsx
decisions:
  - "Members get button.pick in the roster only to open the ficha (D-05 supersedes the phase-2 'no button.pick for members' truth); the member Pitch stays static and the owner/member branch stays server-side"
  - "Player.overall, myAvg and teamAvg stay unrounded (mean) and are rounded once at display time with fmt (D-02)"
  - "TeamRoster only renders the panel when both the player and its sheet exist, so a player who left (or a missing sheet) just closes it"
metrics:
  duration: "~20 min"
  completed: 2026-12-11
actuals:
  tokens: 3900
  tasks: 2
  commits: 2
plan_head_before: e2b23338e6b2462ad354a72b3c28e027c4b735fb
plan_head_after: 2b76f9401f0ec7b0c87cda831e268b1d68a9bdbe
---

# Phase 3 Plan 04: Ficha do jogador no time e nota geral inteira Summary

Player sheet ("ficha") on /times/[id]: members tap a roster row to open a non-modal panel with the team average and self rating per skill of the team's sport (with votes), the owner sees the same ficha inside the existing "Escalando" panel, and every overall on the team page is now an integer (or "-").

## Tasks

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Tracer: page queries (sport, skills, self ratings, per-skill aggregates) -> buildSheet -> TeamRoster -> PlayerSheet | c37d941 | src/app/times/[id]/page.tsx, src/components/PlayerSheet.tsx, src/app/times/[id]/TeamRoster.tsx |
| 2 | Owner ficha in LineupBoard + integer overall (page, RosterPanel) | 2b76f94 | src/app/times/[id]/LineupBoard.tsx, src/app/times/[id]/page.tsx, src/components/RosterPanel.tsx |

## What was built

- **page.tsx**: team select now `'id, name, owner_id, sport'`; `team_skill_averages` select adds `skill` (aggregates only, D-01). After `notFound()`, a second `Promise.all` reads `skills` of `team.sport` ordered by `sort` and `self_ratings` for the member ids. `sheets: Record<string, SheetData>` is built with `buildSheet` per player and passed to `TeamRoster` (member branch) and `LineupBoard` (owner branch). No `peer_ratings` query. The member `<Pitch players={players} />` line is unchanged. The local `avg` helper was replaced by `mean`, and the display goes through `fmt` ("Titulares · média N", rail "Média do time").
- **PlayerSheet.tsx**: no directive and no hooks (first line is an import). `.ficha` with two `.stat` boxes, `sheetVotes` line, "Avaliar {primeiro nome}" -> `/avaliar?time=…&colega=…` or "Editar autoavaliação" -> `/perfil#autoavaliacao`, and a `.table` with an sr-only caption, 4 `scope="col"` headers and one row per skill (short code only when present, label never truncated).
- **TeamRoster.tsx**: `'use client'`, section with rosterHead, the hint "Toque num jogador para ver a ficha." and `RosterPanel` with `onSelect`; `.picker` with `role="region"` and `aria-label="Ficha de {nome}"`, Avatar + "Ficha" eyebrow + focused `h2`, "Fechar", `shirtLine`, then `PlayerSheet`. Not modal (no backdrop, nothing inert). Calls no Server Action.
- **LineupBoard.tsx**: new props `sheets` and `teamName`; ficha block (border-top separator, `var(--gm)` padding, "Ficha" label) after `.picker-body` and before "Remover do time".
- **RosterPanel.tsx**: Média cell is `fmt(p.overall)`; still hook-free with an import as first line.

## Verification

- `npm test` (52 pass), `npm run typecheck` and `npm run build` green after each task.
- Both tasks' automated grep chains pass; guard counts hold (`<Pitch players={players} />` == 1, `<LineupBoard` == 1, `<PlayerSheet` in LineupBoard == 1, `sheets={sheets}` == 2, no `toFixed` in page or RosterPanel).
- Human checks (member ficha by touch/keyboard at 360x740, own-row action, owner ficha placement, integer overall) need the hosted DB with a member and an owner session; not run here (no DB access from the worktree).

## Deviations from Plan

None in the shipped code. Environment only: the worktree had no `node_modules`, so a junction to the main checkout's `node_modules` was created; Turbopack refuses to resolve `next` outside its root, so `next.config.ts` got a temporary `turbopack.root` pointing at the main checkout for the builds and was reverted with `git checkout -- next.config.ts` before writing this summary (never committed).

## Notes for integration

- The "Avaliar {nome}" link targets `/avaliar`, which plan 03-03 creates in parallel; until 03-03 is merged the link 404s in this branch only.
- `TeamRoster` passes the PlayerSheet `meId={user?.id}`; a member's own row shows "Editar autoavaliação".

## Threat model

- T-03-22: the page reads only `team_skill_averages` (aggregates) and `self_ratings`; sheets carry avg/votes per skill, never rater ids.
- T-03-23: LineupBoard only in the server-side owner branch; member Pitch untouched; TeamRoster has no write path.

## Self-Check: PASSED

- FOUND: src/components/PlayerSheet.tsx
- FOUND: src/app/times/[id]/TeamRoster.tsx
- FOUND: c37d941
- FOUND: 2b76f94
