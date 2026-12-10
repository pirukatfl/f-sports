---
phase: "1"
slug: "perfil-com-foto"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-10"
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Node built-in `node:test` + `node:assert/strict` (no install; native TS type stripping, Node 24) |
| **Config file** | none — tests are `tests/*.test.mjs` importing `../src/lib/*.ts` by relative path (no `@/` imports, no enums in tested modules) |
| **Quick run command** | `node --test "tests/*.test.mjs"` (quoted glob; a bare directory fails) |
| **Full suite command** | `node --test "tests/*.test.mjs" && npm run typecheck && npm run build` |
| **Estimated runtime** | ~15 seconds (tests <2s, typecheck ~3s, build ~8s) |

---

## Sampling Rate

- **After every task commit:** Run `node --test "tests/*.test.mjs" && npm run typecheck`
- **After every plan wave:** Run the full suite command (adds `npm run build`)
- **Before `/gsd-verify-work`:** Full suite must be green + migration verification SQL run + manual UAT on a real phone
- **Max feedback latency:** 15 seconds

---

## Per-Task Verification Map

To be filled per task by the planner/executor. Requirement-level map (from RESEARCH.md § Validation Architecture):

| Requirement | Behavior | Test Type | Automated Command | File Exists | Status |
|-------------|----------|-----------|-------------------|-------------|--------|
| PERF-01 | `cleanName` trims, rejects <2 / >40 code points, handles accents/emoji | unit | `node --test tests/profile.test.mjs` | ❌ W0 | ⬜ pending |
| PERF-01 | DB check + backfill + sanitizing `handle_new_user()` | SQL (manual) | see Manual-Only | — | ⬜ pending |
| PERF-02 | `checkFile` (JPG/PNG/WebP only, 5 MB boundary), `centerSquare` (landscape/portrait/square) | unit | `node --test tests/avatar-image.test.mjs` | ❌ W0 | ⬜ pending |
| PERF-03 | `initials()` 2 letters, 1 word, empty → "?", accents, extra spaces | unit | `node --test tests/initials.test.mjs` | ❌ W0 | ⬜ pending |
| all | Types + build | static | `npm run typecheck && npm run build` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `tests/initials.test.mjs` — covers PERF-03
- [ ] `tests/profile.test.mjs` — covers PERF-01 (`cleanName`)
- [ ] `tests/avatar-image.test.mjs` — covers PERF-02 (`checkFile`, `centerSquare`); DOM-only `toAvatarBlob` kept out of the Node-imported surface
- [ ] (optional) `"test": "node --test \"tests/*.test.mjs\""` script in package.json (no dependency)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Migration applied; no invalid names; check rejects; trigger sanitizes | PERF-01 | No Supabase CLI/psql/Docker locally; migration is pasted into the SQL Editor | `select count(*) from public.profiles where char_length(name) not between 2 and 40;` → 0; `select conname from pg_constraint where conname='profiles_name_len';` → 1 row |
| Save name → TopBar and roster show new name | PERF-01 | Needs live Supabase session | `npm run dev`, edit at `/perfil`, open `/times/[id]` |
| Upload on phone → photo in roster, pitch, TopBar; swap busts cache; remove → initials | PERF-02 | Real device camera/gallery, iOS canvas behavior | iOS Safari + Android Chrome |
| Broken `avatar_url` → initials, no broken icon | PERF-03 | Requires corrupting a row | Set `avatar_url` to a 404 URL in SQL Editor, hard reload |
| Bottom bar: 4 items <1024px, hidden ≥1024px, "Avaliar" disabled "em breve", Campinho → last team, safe area | PERF-04 | Visual / device | 360×740 viewport + iPhone |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
