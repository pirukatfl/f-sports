---
phase: FS-07-mvp-da-partida
plan: 04
subsystem: ui
tags: [nextjs, server-action, supabase-rpc, mvp, motion]

requires:
  - phase: FS-07-mvp-da-partida
    provides: "07-02: readMvp, writeVote, textos e tipos de src/lib/mvp.ts; 07-03: migration 20261223 aplicada no Supabase"
provides:
  - "Server Action voteMvp(teamId, gameId, votedId) em src/app/times/[id]/actions.ts"
  - "Ilha MvpVote (cartão de voto) em src/components/MvpVote.tsx"
  - "Bloco #mvp no topo da aba Jogo e aviso 'Vote no MVP' no topo do time, nas duas abas"
  - "Classe .vote em globals.css, dentro da regra de pop existente"
affects: [FS-07-05, FS-07-06, FS-07-07]

actuals:
  tokens: 2750
  tasks: 2
  commits: 2

plan_head_before: 05a870dbfe0fbf92fb59d2af3b9f07a636e2c01b
plan_head_after: 3c411c7437b66799eb2380bdbd792636a24b7dcd

tech-stack:
  added: []
  patterns:
    - "Ilha de cliente com escolha otimista: marca na hora, devolve a escolha anterior e mostra toast se o banco recusar"
    - "O jogo do MVP vem só de readMvp, nunca de game/live/playedId (virada semanal)"

key-files:
  created:
    - src/components/MvpVote.tsx
  modified:
    - src/app/times/[id]/actions.ts
    - src/app/times/[id]/page.tsx
    - src/app/globals.css

key-decisions:
  - "O cartão e a linha 'Partida sem MVP' vivem dentro de <div id=\"mvp\"> no começo da aba Jogo; o aviso do topo leva a ?ver=jogo#mvp"
  - "Movimento: nenhuma regra nova, só .vote > .btn[aria-pressed='true'] entra na lista do pop já existente (dentro de prefers-reduced-motion: no-preference)"
  - "O rótulo 'label accent' acima do título ficou como o plano pede: é o padrão do app inteiro (docs/DESIGN.md), apesar de a craft-floor da impeccable o desencorajar"

patterns-established:
  - "Aviso de ação pendente no topo da página do time: some sozinho porque a action revalida o caminho"

requirements-completed: [MVP-02, MVP-04, MVP-05, MVP-06]

status: complete
duration: 20min
completed: 2026-12-20
---

# Phase 7 Plan 04: Votar no MVP Summary

**Cartão de voto do MVP na aba Jogo (candidatos com foto e primeiro nome, voto trocável até a meia-noite), aviso "Vote no MVP" no topo do time e Server Action que manda conta bloqueada para /bloqueado antes de chamar o banco.**

## Performance

- **Duration:** ~20 min
- **Tasks:** 2 (1 tracer, 1 auto)
- **Files modified:** 4 (1 criado)

## Accomplishments

- `voteMvp` segue o molde de `markPresence`: `signedIn()` primeiro (conta bloqueada vai para `/bloqueado`), sessão expirada devolve `SESSION_EXPIRED`, os três ids passam por `isUuid`, e o voto sai por `writeVote`. O votante nunca é argumento: `vote_mvp` usa `active_uid()`. Só textos de `mvpError` chegam à tela.
- `MvpVote`: lista os candidatos (o banco já tira quem olha), `aria-pressed` no escolhido, escolha otimista com volta atrás e toast de erro, `aria-live` na contagem, "Seu voto: X" abaixo. Quem não joga com vaga confirmada vê só a contagem e `NOT_VOTER`, sem botões.
- `page.tsx` lê `readMvp(supabase, id, ver === 'jogo' || ver === 'sorteio')` no primeiro `Promise.all`; se ele devolve null a página renderiza como antes. O aviso aparece nas duas abas só enquanto `showNotice(mvp)`. `src/app/times/page.tsx` não foi tocado.
- Jogo fechado sem nenhum voto mostra "Partida sem MVP: ninguém votou."; ponto de entrada do cartão do MVP (07-06) marcado com comentário.

## Task Commits

1. **Task 1: votar no MVP na aba Jogo (tracer)** - `7c143d8` (feat)
2. **Task 2: aviso no topo do time e linha sem MVP** - `3c411c7` (feat)

## Verification

- `npm test`: 278 passam, 0 falham (inclui o guarda de movimento `tests/motion-css.test.mjs`).
- `npm run typecheck`: limpo.
- `npm run build`: compilou, rota `/times/[id]` dinâmica.
- Greps do plano: `voteMvp`, `readMvp(supabase`, `voteMvp.bind(null, team.id)`, `'use client'`, `showNotice(mvp)`, `?ver=jogo#mvp`, `NO_MVP` presentes; `signedIn()` 12 vezes; `id="mvp"` 1 vez; `admin_team_mvp_votes` 0 na página; `MvpVote.tsx` sem `team_game_summary`/`playedId` e sem nomes de propriedades de movimento; `git diff HEAD -- src/app/times/page.tsx` vazio.

## Review de animações

A skill `review-animations` só pode ser invocada pelo usuário e **não foi rodada**: fica para o usuário antes do merge. Revisão à mão: o único movimento novo é o `pop` já existente (`--d-state`, `--ease-snap`, só `scale`) na escolha marcada, dentro de `prefers-reduced-motion: no-preference`; nenhuma curva ou duração solta; nada anima por teclado repetido (trocar de voto é toque único e o botão fica desabilitado durante o salvamento). Observação: o `.btn` desabilitado durante o salvamento escurece todos os candidatos por instantes; se incomodar na revisão, trocar `disabled` por `aria-disabled`.

## Deviations from Plan

None - plano executado como escrito. Duas observações:

- A skill impeccable (`context`) respondeu `NO_PRODUCT_MD` e liberou refinamento sobre o sistema existente (`SCOPED_EXISTING_ALLOWED`); seguiram-se `docs/DESIGN.md`, o brief `app.md` e a craft-floor. O "kicker acima do título" que a craft-floor proíbe foi mantido porque o plano o pede e é a linguagem de todo o app. `/impeccable init` pode ser feito depois.
- Auto-contenção: nenhum pacote instalado.

## Not verified

- Telas logadas (cartão de voto, aviso, visão de quem não jogou, troca de voto, toast, 360 px e desktop) **não foram vistas no navegador**: exigem contas reais e um jogo na janela de votação no banco hospedado. As verificações humanas das duas tarefas continuam pendentes.
- Teclado (Tab, Enter/Space) e anúncio do `aria-pressed` conferidos só na leitura do código (botões nativos).

## Known Stubs

None.

## Threat Flags

None. Superfície coberta por T-07-19 a T-07-22 do plano (a action não recebe votante; `signedIn()` e `isUuid` antes da chamada; só textos fixos de `mvpError`).

## Self-Check: PASSED

- FOUND: src/components/MvpVote.tsx
- FOUND commits: 7c143d8, 3c411c7
