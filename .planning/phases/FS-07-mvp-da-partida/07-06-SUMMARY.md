---
phase: FS-07-mvp-da-partida
plan: 06
subsystem: ui
tags: [nextjs, css, pixel-art, motion, mvp, confetti]

requires:
  - phase: FS-07-mvp-da-partida
    provides: "07-02: tipos, textos, CONFETTI, monthOnTop e readMvp em src/lib/mvp.ts; 07-04: bloco #mvp na aba Jogo"
provides:
  - "Crown e Crowned (coroa 16-bit de retângulos inteiros, caída 15° para a direita) em src/components/Crown.tsx"
  - "MvpCard (kinds partida e mes, empate mostra todos) e MvpHistory ('MVPs das partidas', 20 mais recentes)"
  - "Confetti (camadas fall e rest, tabela fixa CONFETTI) e o token --d-confetti"
  - "A revelação do MVP registrada como segundo momento autoral em CLAUDE.md, AGENTS.md, docs/DESIGN.md e no brief app.md"
affects: [FS-07-07, FS-07-08]

actuals:
  tokens: 6500
  tasks: 3
  commits: 3

plan_head_before: eee30db1f1e1aa91fb72b80bcfc8804647ad713c
plan_head_after: f20f0b999c98d119ddfeb442f27fcb19b5af4070

tech-stack:
  added: []
  patterns:
    - "Pixel art como texto: linhas de caracteres viram corridas de rect inteiros (sem path, image, use ou filter)"
    - "Confete só CSS: peças da tabela fixa com variáveis --i/--x/--y/--dx/--spin; a camada que cai é display none fora de no-preference"

key-files:
  created:
    - src/components/Crown.tsx
    - src/components/MvpCard.tsx
    - src/components/MvpHistory.tsx
    - src/components/Confetti.tsx
  modified:
    - src/app/times/[id]/page.tsx
    - src/app/globals.css
    - tests/motion-css.test.mjs
    - CLAUDE.md
    - AGENTS.md
    - docs/DESIGN.md
    - .impeccable/surfaces/app.md

key-decisions:
  - "Cores da coroa: --crown #F5B301 (ouro), --crown-shade #B7791F, contorno --primary, joias --team-home; cartão do MVP sobre --accent-container para o ouro e os confetes aparecerem"
  - "Tamanho da coroa em múltiplos inteiros da célula (--u: 1px na lista, 2px na foto grande, 3px no desktop; a do mês sempre 3px) para as arestas ficarem nítidas"
  - "Os confetes que caem começam em --d-state, junto do pouso da coroa; a rajada do cartão do mês começa um --d-moment depois (uma por vez)"
  - "O conteúdo do cartão fica acima da camada que cai (z-index), então os confetes passam por trás de texto e foto e nada perde legibilidade"

requirements-completed: [MVP-05, MVP-09, MVP-10]

status: complete
duration: ~50min
completed: 2026-12-20
---

# Phase 7 Plan 06: Revelação do MVP Summary

**Cartão "MVP da partida" com a foto coroada por uma coroa pixel própria (caída 15° para a direita), confetes CSS que caem ~2 s e param (alguns ficam parados em volta da foto), cartão do MVP do mês e lista "MVPs das partidas", com a revelação registrada como segundo momento autoral da regra de movimento.**

## Accomplishments

- **Task 1 (tracer):** `#mvp` da aba Jogo passa a mostrar, com jogo fechado, apurado e com MVP, o cartão da partida (empate mostra todos e diz "empate"), os cartões do mês de `monthOnTop(mvp.months, now)` e `MvpHistory` com `mvp.history`. A coroa é desenhada em duas matrizes de texto (16x10 com três pontas, 19x10 com cinco para o mês) emitidas como `rect` inteiros em quatro papéis por classe; as cores vêm de variáveis. Conferido no Chrome sem login por uma rota temporária (apagada antes do commit) a 500 px e 1280 px: nada cortado, coroa sobre a foto, lista com coroa pequena.
- **Task 2:** `Confetti` renderiza a tabela `CONFETTI` em duas camadas. `fall` cobre o cartão e é `display: none` fora de `prefers-reduced-motion: no-preference`; `rest` fica sempre visível em volta de cada foto (atrás dela). Keyframes `confetti-fall` mexem só em `translate`, `rotate` e `opacity`; coroa pousa com o `pop-in` existente (`--d-moment`, `--ease-snap`). Guarda estendida: `--d-confetti` na lista de tokens e o teste "confete que cai só existe com movimento" (visto falhar antes: 2 falhas, depois 0).
- **Task 3:** regra de movimento (CLAUDE.md e AGENTS.md, idênticas), tabelas de cor e de movimento do DESIGN.md e o brief `app.md` agora citam os dois momentos autorais e o caminho de movimento reduzido.

## Decisões de movimento (skills animate e choreograph, aplicadas à mão)

Seguiu-se o raciocínio das skills `animate` e `choreograph` e a `impeccable` (`context` respondeu `NO_PRODUCT_MD`/`SCOPED_EXISTING_ALLOWED`, então valeu o sistema existente; `animate.md` e `craft-floor.md` lidos).

- **Animar?** Sim: celebração rara (uma vez por jogo, só quando o cartão monta), propósito claro (marcar o MVP), modo Operate com um momento autoral permitido.
- **O que se move:** só a coroa (pouso) e os confetes (queda). O cartão, o texto e a foto ficam parados (Operate no resto).
- **Propriedades e curvas:** `scale`/`opacity` na coroa com `--ease-snap` (sobra no encaixe, 560 ms) e `translate`/`rotate`/`opacity` nos confetes com `linear` (queda por gravidade, 1800 ms, saída com fade nos últimos 20%). Nenhuma curva ou duração solta; sem sombra, brilho ou blur.
- **Ordem (choreograph):** cartão visível desde o primeiro quadro, coroa pousa após `--d-state`, confetes começam junto, em onda curta (`--d-stagger`, teto de 10 passos); com o cartão do mês junto, coroa e rajada dele esperam mais um `--d-moment`: uma rajada por vez.
- **Reduzido:** só as peças paradas e a coroa já no lugar, desde o primeiro quadro.
- **Interrupção/frequência:** nada anima em ação repetida; `router.refresh()` mantém o DOM e não reinicia; recarregar ou voltar à aba Jogo reinicia (decisão 1 do orquestrador). Sem `localStorage`.

## Verification

- `npm test`: 282 passam, 0 falham (inclui o guarda de movimento com o teste novo).
- `npm run typecheck`: limpo. `npm run build`: compilou.
- Greps do plano: `crispEdges`, `export function Crowned`, `<MvpCard`, `monthOnTop(`, `<MvpHistory`, `--crown:`, `--d-confetti: 1800ms`, `@keyframes confetti-fall`, `CONFETTI`; `<path|image|use|filter>` em Crown.tsx = 0; `box-shadow|drop-shadow|blur(` no CSS = 0; `localStorage|sessionStorage` = 0; nenhum nome de propriedade de movimento nos `.tsx` novos; "Admin com controle total" = 1 em CLAUDE.md.
- Chrome sem cabeça numa rota temporária de prévia (já removida): coroa e peças paradas conferidas a 500 e 1280 px; queda congelada a ~1 s mostrou os confetes passando por trás de foto e texto.

## Review de animações e auditoria impeccable

- `review-animations` só pode ser invocada pelo usuário e **não foi rodada**: fica para antes do merge. Revisão à mão do diff: tokens do kit apenas, tudo dentro de `no-preference`, só propriedades de composição, saída (fade) mais curta que a entrada, sem biblioteca nem canvas, camada que cai escondida no reduzido, guarda verde.
- Auditoria impeccable (`audit`) feita à mão no cartão: contraste do `.muted` (#475569) e do rótulo (#007A52) sobre `--accent-container` ≥ 4.5:1; coroa, confetes e fotos decorativos com `aria-hidden`; cartão com `aria-label`; nome longo quebra (`overflow-wrap`); empate quebra linha em 360 px; só `translate`/`rotate`/`scale`/`opacity` (sem custo de layout). Mantido o rótulo `label accent` acima do título porque é a linguagem do app (mesma observação do 07-04).

## Deviations from Plan

None - plano executado como escrito. Duas escolhas de detalhe: a coroa do mês usa `--u` 3px também no celular para ficar claramente maior (D-16); o plano punha a queda a partir de 0 e aqui ela espera `--d-state` para casar com o pouso da coroa.

## Not verified

- Cartão com dados reais (jogo fechado e votado no banco hospedado) **não foi visto logado**: exige conta e um jogo apurado. Fica para o UAT ("aguardando um jogo real").
- Movimento reduzido no sistema operacional não foi exercitado no navegador (a flag do Chrome sem cabeça não aplicou); a garantia é o teste da guarda e a estrutura do CSS.
- `review-animations` pendente (só o usuário a invoca).

## Known Stubs

None.

## Threat Flags

None. Cobertura: T-07-28 (camada que cai só com movimento, teste novo), T-07-30 (cartão só com `phase === 'closed'` e `settled`), T-07-31 (coroa de retângulos inteiros, própria).

## Self-Check: PASSED

- FOUND: src/components/Crown.tsx, MvpCard.tsx, MvpHistory.tsx, Confetti.tsx
- FOUND commits: 001aa49, bb5694e, f20f0b9
