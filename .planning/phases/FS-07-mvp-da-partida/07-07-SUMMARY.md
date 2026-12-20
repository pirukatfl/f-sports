---
phase: FS-07-mvp-da-partida
plan: 07
subsystem: ui
tags: [nextjs, css, pixel-art, mvp, pitch, roster]

requires:
  - phase: FS-07-mvp-da-partida
    provides: "07-02: crownedIds; 07-04: readMvp na página do time; 07-05: admin do MVP; 07-06: Crown e Crowned"
provides:
  - "Player.crown e a coroa da partida no campinho, no banco, na linha do elenco e na ficha do jogador"
  - "A mesma coroa na aba Elenco de /admin/times/[id]"
affects: [FS-07-08]

actuals:
  tokens: 3500
  tasks: 2
  commits: 2

plan_head_before: b432a6d03fa400fa65066185d2e82ef158512a51
plan_head_after: c1cd57f5e926c0d9b287cd27eea0b7e40302a7e0

tech-stack:
  added: []
  patterns:
    - "A coroa depende só de crownedIds(readMvp): ela some sozinha quando o próximo jogo começa (team_mvp passa a apontar para ele), sem lógica de data no app"
    - "Lista própria para a Escalação (`lineup`): o sorteio e a lista de presença continuam com `players`, sem coroa"

key-files:
  created: []
  modified:
    - src/lib/types.ts
    - src/components/Pitch.tsx
    - src/app/globals.css
    - src/app/times/[id]/page.tsx
    - src/components/Crown.tsx
    - src/components/RosterPanel.tsx
    - src/components/lineup/LineupBoard.tsx
    - src/app/times/[id]/TeamRoster.tsx
    - src/app/admin/times/[id]/page.tsx

key-decisions:
  - "A coroa vai só nos arrays da Escalação (`lineup`); `players` segue sem ela porque o sorteio espalha (`...player`) esses objetos e a coroa apareceria no campinho do sorteio"
  - "Coroa na bolinha: 30 px (22 px no campinho denso; 34 e 28 px a partir de 1024 px), sobre o alto da foto (translate -65% vertical), caída 15°; assim a fileira de cima não é cortada pelo overflow do campinho"
  - "Crowned sem size usa a variante .md (avatar padrão de 28 px, célula de 1 px, coroa sobre o alto da foto sem padding): a linha do elenco não cresce"

requirements-completed: [MVP-08]

status: complete
duration: ~25min
completed: 2026-12-20
---

# Phase 7 Plan 07: Coroa no campinho e no elenco Summary

**O MVP da última partida (ou todos os empatados) usa a coroa pixel própria no campinho, no banco, na linha do elenco e na ficha, para o time e para o admin, até o próximo jogo começar; parada, sem movimento.**

## Accomplishments

- **Task 1 (tracer):** `Player.crown?: boolean`; a página do time calcula `crownedIds(mvp)` da leitura que já existia (continua um único `readMvp(`) e põe `crown: true` nos jogadores da lista `lineup`, passada a `LineupBoard`, aos dois `Pitch` e a `TeamRoster`. `Pitch.face()` renderiza `<Crown kind="partida" />` dentro de `span.dot.face`. CSS: `.crown` entra na exclusão `:not(.no, .answer, .crown)` da regra que estica a foto; `.spot .dot.face > .crown` põe a coroa absoluta sobre o alto da foto, `rotate: 15deg`, `pointer-events: none`, sem mudar o tamanho da bolinha.
- **Task 2:** banco (`LineupBoard`), linha do elenco (`RosterPanel.Row` via `Crowned`), ficha do jogador (`LineupBoard` e `TeamRoster`) e a aba Elenco de `/admin/times/[id]` (`readMvp(supabase, id, false)` só nessa aba, devolve null em falha e fica fora da checagem de erro; a leitura do Jogo, `readAdminMvp`, foi mantida). Nenhuma coroa em `/times`, no ghost de arrasto, no sorteio nem na lista de presença; nenhuma coroa do mês no campinho ou no elenco.
- Conferido no Chrome sem cabeça numa rota temporária sem login (apagada antes do commit), com campinho normal, campinho denso e tabela do elenco a 500 px e 1280 px: só os jogadores marcados usam a coroa, a bolinha mantém o tamanho, o número fica visível, a fileira de cima a 1280 px não é cortada, a linha do elenco não cresce.

## Verification

- `npm test`: 282 passam, 0 falham. `npm run typecheck`: limpo. `npm run build`: compilou.
- Greps do plano: `crown?: boolean`, `crownedIds(` (página do time e do admin), `p.crown` (Pitch e LineupBoard), exclusão `:not(...crown)` no CSS, `Crowned` nos três arquivos (3), `readMvp(` na página do time = 1, `kind="mes"` em Pitch/RosterPanel/LineupBoard = 0, `src/app/times/page.tsx` intocado.
- Nenhum nome de propriedade de movimento nos `.tsx` novos; a coroa do campinho não anima.

## Motion

Modo Operate: marca de estado vista muitas vezes por dia, então sem movimento (o campinho editável remonta a cada toque). A skill `review-animations` só pode ser invocada pelo usuário e **não foi rodada**: fica para antes do merge. Revisão à mão do diff: nenhuma animação, transição ou keyframe novos; só regras estáticas fora do bloco "Movimento".

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Iniciais do `Crowned` sumiam (herdado da 07-06)**
- **Found during:** Task 2, conferência visual da linha do elenco
- **Issue:** `.crowned { line-height: 0 }` zerava a altura do texto das iniciais, e `.crowned > .avatar { display: block }` (especificidade maior que `.center`) quebrava a centralização delas. Um jogador sem foto aparecia como círculo vazio.
- **Fix:** removido `line-height: 0` (a foto já é `display: block`) e a regra passou a valer só para `img.avatar`.
- **Files modified:** src/app/globals.css
- **Commit:** 63b2edd

**2. [Rule 2 - Missing critical] Coroa fora do sorteio**
- **Found during:** Task 1
- **Issue:** o plano mapeava `crown` no array `players` da página, mas `draw.ts` espalha (`...player`) esses objetos nas escolhas do sorteio, então a coroa apareceria no campinho do sorteio (fora do escopo de D-14).
- **Fix:** array separado `lineup` (só `crown: true` para os coroados) passado a `LineupBoard`, `Pitch` e `TeamRoster`; `players` segue sem coroa.
- **Files modified:** src/app/times/[id]/page.tsx
- **Commit:** 63b2edd

Detalhe de execução: `Crowned.size` virou opcional (o plano previa) com a variante `.md`. A coroa da bolinha sobrepõe o alto da foto (em vez de ficar toda acima) para não ser cortada pelo `overflow: hidden` do campinho; a alternativa do plano (mover só a fileira de cima) exigiria saber a fileira no CSS.

## Not verified

- Coroa com dados reais (jogo fechado e votado no banco hospedado, logado) não foi vista: exige conta e um jogo apurado. Fica para o UAT. A prévia usou jogadores fictícios.
- A 360 px o Chrome sem cabeça não reduz a janela abaixo de ~500 px; o campinho em pé foi conferido a 500 px.
- O sumiço da coroa quando o próximo jogo começa depende de `team_mvp` (07-01) e do tempo real; não foi simulado aqui.
- `review-animations` pendente (só o usuário a invoca).

## Known Stubs

None.

## Threat Flags

None. Cobertura: T-07-32 (`crownedIds` só com `phase === 'closed'` e `settled`), T-07-33 (aceito: coroa calculada no servidor), T-07-34 (`readMvp` devolve null e o campinho renderiza como antes).

## Self-Check: PASSED

- FOUND: 07-07-SUMMARY.md, os 9 arquivos modificados
- FOUND commits: 63b2edd, c1cd57f
