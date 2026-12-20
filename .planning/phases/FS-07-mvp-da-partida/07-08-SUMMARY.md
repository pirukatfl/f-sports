---
phase: FS-07-mvp-da-partida
plan: 08
subsystem: ui
tags: [nextjs, mvp, profile, admin]

requires:
  - phase: FS-07-mvp-da-partida
    provides: "07-02: readPlayerMvps, toPlayerMvps, countLabel; 07-03: player_mvps no banco; 07-05: bloco de textos do MVP no painel; 07-06/07-07: Crowned"
provides:
  - "Seção MVP em /perfil: contagem, foto coroada e lista das 10 entradas mais novas"
  - "Seção MVP em /admin/usuarios/[id] com os mesmos totais e lista"
  - "recentMvps e mvpCounts (src/lib/mvp.ts) e os textos MVP_USER_* em admin-text.ts, com testes"
  - "Linha 'Telas do MVP (fase 7)' em CLAUDE.md"
affects: []

actuals:
  tokens: 6500
  tasks: 2
  commits: 2

plan_head_before: a58d7f8a6809076c881a15aea64a82b0e3a45f85
plan_head_after: 854e988a8c75439f8abdd1fbd8d24b111863d0dd

tech-stack:
  added: []
  patterns:
    - "Perfil e admin partilham recentMvps (partidas e meses juntos, do mais novo ao mais antigo, teto 10) e mvpCounts (texto '3× MVP · 1× MVP do mês'); só a página decide o link"

key-files:
  created: []
  modified:
    - src/app/perfil/page.tsx
    - src/app/admin/usuarios/[id]/page.tsx
    - src/lib/mvp.ts
    - src/lib/admin-text.ts
    - tests/mvp.test.mjs
    - tests/admin-text.test.mjs
    - CLAUDE.md

key-decisions:
  - "A lógica de juntar partidas e meses e de formar a contagem mora uma vez em mvp.ts (recentMvps, mvpCounts) em vez de duplicada nas duas páginas; mvpUserCounts do admin só acrescenta 'Nenhuma vez MVP'"
  - "admin-text.ts passou a importar ./mvp.ts (lib pura, com extensão .ts como formation.ts faz com courts.ts); o Node dos testes segue carregando os dois"
  - "No perfil a coroa é 'mes' se a pessoa tem ao menos um MVP do mês, senão 'partida'; parada, sem confete nem movimento"

requirements-completed: [MVP-07]

status: complete
duration: ~20min
completed: 2026-12-20
---

# Phase 7 Plan 08: MVP no perfil e no admin Summary

**O jogador vê no /perfil quantas vezes foi MVP (partida e mês) com a foto coroada e a lista de onde e quando, e o admin vê o mesmo em /admin/usuarios/[id], tudo por `readPlayerMvps` e `player_mvps`.**

## Accomplishments

- **Task 1 (tracer):** `readPlayerMvps(supabase, user.id)` entrou como último item do primeiro `Promise.all` de `/perfil`. A `section.section.roomy` logo depois da foto mostra: com MVP, `Crowned size="lg"` ao lado do `h2` com os totais e uma `ul.list` das 10 entradas mais novas ("{time} · {dia}" e "MVP do mês · {time} · {mês}"); sem nenhum, "Ainda sem coroa" e a explicação; leitura nula, "Não foi possível ler seus MVPs agora.". Cada linha é link para `/times/{id}?ver=jogo#mvp` (`prefetch={false}`) só quando o time ainda está em `teams`; times que a pessoa deixou aparecem como texto (A4 da pesquisa), mas contam nos totais.
- **Task 2:** `/admin/usuarios/[id]` chama `readPlayerMvps(supabase, id, teamIds das memberships)` (o admin apura cada time) e mostra, depois de "Times", o título `MVP_USER_TITLE`, a contagem `mvpUserCounts` e a `ul.list.cards` das 10 entradas, cada uma levando a `/admin/times/{id}?ver=jogo`. Textos `MVP_USER_TITLE`, `NO_MVP_USER`, `MVP_USER_FAILED`, `mvpUserCounts`, `mvpMonthLine` em `admin-text.ts` com testes de string exata. CLAUDE.md ganhou a linha "Telas do MVP (fase 7)"; "Admin com controle total" continua com uma só ocorrência.
- Nada de novo em CSS, nenhuma alteração em `PhotoControls`, nenhuma leitura de votos nas duas páginas.

## Commits

- `5f066a1` feat(07-08): MVPs no perfil com contagem, foto coroada e lista
- `854e988` feat(07-08): MVPs na página do usuário do admin e as telas do MVP no CLAUDE.md

## Verification

- `npm test`: 284 passam, 0 falham (inclui os novos testes de `recentMvps`, `mvpCounts` e dos textos do painel).
- `npm run typecheck` e `npm run build`: verdes.
- Greps do plano: `readPlayerMvps(` uma vez em cada página, `Confetti|game_mvp_votes|admin_team_mvp_votes` zero em `/perfil`, `PhotoControls.tsx` intocado, cinco exports de admin-text, `Telas do MVP` uma vez.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Duplicação evitada] Ajudantes compartilhados em `src/lib/mvp.ts`**
- **Found during:** Task 1
- **Issue:** o plano repetia, nas duas páginas, a junção de partidas e meses (newest first, teto 10) e a formação do texto das contagens; `mvp.ts` e `tests/mvp.test.mjs` não estavam em `files_modified`.
- **Fix:** `recentMvps(p, limit = 10)` e `mvpCounts(matches, months)` em `mvp.ts`, com teste; `mvpUserCounts` em `admin-text.ts` usa `mvpCounts` e só acrescenta o texto de zero.
- **Files modified:** src/lib/mvp.ts, tests/mvp.test.mjs, src/lib/admin-text.ts
- **Commit:** 5f066a1, 854e988

Fora isso, o plano foi executado como escrito.

## Not verified

- As duas telas com dados reais (conta logada, jogo apurado no banco hospedado) não foram vistas: exigem login, e nenhuma credencial é digitada pelo agente. Fica para o UAT (human-check das duas tarefas).
- Visual a 360 px e 1280 px não foi conferido no navegador (mesma razão); a composição usa só classes existentes (`section.roomy`, `row`, `list`, `list.cards`, `Crowned lg`).
- `review-animations` pendente: só o usuário a invoca. Esperado: nenhum movimento adicionado (a coroa do perfil é parada, sem confete).

## Known Stubs

None.

## Threat Flags

None. Cobertura: T-07-35 (`/perfil` passa só `user.id`; `player_mvps` filtra por `active_uid()` ou `is_admin()`), T-07-36 (aceito: linhas de times deixados não viram link), T-07-37 (`requireAdmin()` guarda a página do admin), T-07-SC (nenhum pacote instalado).

## Self-Check: PASSED

- FOUND: src/app/perfil/page.tsx, src/app/admin/usuarios/[id]/page.tsx, src/lib/mvp.ts, src/lib/admin-text.ts, tests/mvp.test.mjs, tests/admin-text.test.mjs, CLAUDE.md
- FOUND commits: 5f066a1, 854e988
