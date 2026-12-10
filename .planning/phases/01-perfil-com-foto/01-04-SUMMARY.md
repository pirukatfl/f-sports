---
phase: 01-perfil-com-foto
plan: 04
subsystem: ui
tags: [avatar, upload, supabase-storage, canvas, server-actions, css]
requires: ["01-01", "01-03"]
provides:
  - "avatar-image.ts: checkFile, centerSquare, toAvatarBlob (256x256 canvas, WebP with JPEG fallback), constants"
  - "PhotoControls client component: pick, validate, resize, upsert upload, save, remove with inline confirmation"
  - "Server Actions saveAvatar() and removeAvatar() (user-JWT client, getUser re-check)"
  - ".sr-only, .danger and .btn disabled/focus states"
affects: [01-05 verification, /perfil identity block]
tech-stack:
  added: []
  patterns: ["server builds the stored URL (getPublicUrl + ?v=); client sends no URL", "dependency-free .ts helper tested with node --test"]
key-files:
  created: [src/lib/avatar-image.ts, tests/avatar-image.test.mjs, src/app/perfil/PhotoControls.tsx]
  modified: [src/app/perfil/actions.ts, src/app/perfil/page.tsx, src/app/globals.css]
decisions:
  - "D-03 deviation: toAvatarBlob tries WebP, checks blob.type, falls back to JPEG 0.85 (Safari cannot encode WebP from canvas); object path stays avatars/<user_id>/avatar.webp and upload sets contentType = blob.type"
  - "removeAvatar deletes the object first, then nulls the column; a failed column update leaves a 404 URL that Avatar renders as initials"
status: complete
metrics:
  completed: 2026-12-10
actuals:
  tokens: 9000
  tasks: 2
  commits: 3
plan_head_before: 995a6d43dfe9367fd560fae89d735496184aa718
plan_head_after: 3cf54d6
requirements-completed: [PERF-02, PERF-03]
---

# Phase 1 Plan 04: Foto de perfil (enviar, trocar, remover) Summary

Photo flow on /perfil: the browser center-crops the picked image to 256x256 and re-encodes it (WebP, JPEG where WebP is unavailable), uploads it with upsert to `avatars/<user_id>/avatar.webp`, and `saveAvatar()` stores the server-built public URL plus `?v=<timestamp>`; "Remover foto" uses an inline confirmation and deletes the object before nulling `avatar_url`.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 (tracer, tdd) | avatar-image helpers + PhotoControls upload + saveAvatar + page wiring | 449f9f4 (RED test), 05506f9 (GREEN + feature) |
| 2 | removeAvatar + inline confirmation + photo control CSS | 3cf54d6 |

## Verification

- `node --test tests/avatar-image.test.mjs`: 5 tests pass, 0 fail (RED confirmed first: module missing). `npm test`: 20 pass, 0 fail.
- `npm run typecheck`: clean. `npm run build`: succeeds, `/perfil` dynamic.
- Plan greps pass (`upsert: true`, `contentType: blob.type`, `getPublicUrl`, `?v=`, `role="group"`, `.sr-only`, `.danger`, `.btn:disabled`; `window.confirm` absent).
- Tracer gate (interactive, `end-of-phase` mode, automated-only verify): Task 1 verify re-run end to end and passed before Task 2.

## Deviations from Plan

### Recorded plan deviation (D-03 on iOS Safari)

`toAvatarBlob` falls back to JPEG at 0.85 when the browser does not return `image/webp`. The path stays `avatar.webp`; the stored Content-Type is the real one. Assumption A2 (Supabase serves the stored contentType) is still unconfirmed until the iPhone check.

### Auto-fixed Issues

None - plan executed as written. Minor layout choice: the `PhotoControls` children wrapper uses `minWidth: 0` so a long name wraps next to the 64px avatar instead of overflowing.

## Not verified here (human checks left)

- The migration from 01-02 (bucket, policies) has not been applied by the human, so no upload, save or remove was exercised against a real database. Nothing was run against remote or production Supabase.
- The Task 2 human-check (real Android and iPhone: upload, swap, remove, size/format alerts, keyboard Tab + Enter on the label, Storage object type/size, EXIF orientation, no stale cached image) is pending and belongs to the end-of-phase verification.
- Not exercised in a browser: label focus ring via `:focus-within`, focus handoff to "Manter foto", and `img.decode()` behavior.
- `.sr-only` input is absolutely positioned inside a label that is not `position: relative`; if a scroll jump on focus shows up on a phone, add `position: relative` to the label.

## Known Stubs

None.

## Threat Flags

None beyond the plan's threat model (T-01-12 to T-01-16 mitigations implemented: RLS-gated user-JWT client, canvas-only upload, server-built URL, getUser re-check in both actions, client file check).

## Self-Check: PASSED

- Files present: src/lib/avatar-image.ts, tests/avatar-image.test.mjs, src/app/perfil/PhotoControls.tsx (verified by build and test runs)
- Commits present on main: 449f9f4, 05506f9, 3cf54d6
