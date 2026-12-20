---
phase: FS-07-mvp-da-partida
plan: 02
subsystem: ui-rules
tags: [typescript, pure-functions, node-test, supabase-rpc, mvp]

requires:
  - phase: FS-07-mvp-da-partida
    provides: "Plano 07-01: RPCs team_mvp, team_mvp_history, team_month_mvps, player_mvps, admin_team_mvp_votes, vote_mvp, settle_team_mvps"
provides:
  - "src/lib/mvp.ts: tipos, leitura segura das linhas, textos, mapa de erros e tabela CONFETTI do MVP"
  - "tests/mvp.test.mjs: 21 testes puros do módulo, pegos pelo npm test"
  - "src/lib/mvp-write.ts: settleMvps, readMvp, writeVote, readPlayerMvps, readAdminMvp"
affects: [FS-07-04 a FS-07-08 telas (cartão de voto, aviso, MVP da partida e do mês, histórico, coroas, perfil, admin)]

actuals:
  tokens: 6800
  tasks: 3
  commits: 5

plan_head_before: 5c0f89ab8ff8da0500108e5713a909295427cd87
plan_head_after: fed7108011d9ba3335141543970f629d9bd61de2

tech-stack:
  added: []
  patterns:
    - "Módulo puro sem import de runtime, carregado direto pelo node --test (como game.ts)"
    - "Erro do banco vira texto fixo por ReadonlyMap; código desconhecido e '__proto__' dão o texto genérico"
    - "Apurar ao ler (settleMvps) e esconder o extra se a leitura falhar (readMvp devolve null)"

key-files:
  created:
    - src/lib/mvp.ts
    - tests/mvp.test.mjs
    - src/lib/mvp-write.ts
  modified: []

key-decisions:
  - "dayLabel calcula o dia da semana por dias desde 1970 (uma quinta), sem Date nem fuso; mvp.ts não tem nenhum new Date("
  - "monthOnTop recebe o texto de localValue de agora e olha só o prefixo AAAA-MM, então 2026-12-01T00:05 mostra novembro sem parsear data"
  - "CONFETTI é tabela literal de 24 peças (16 caem, 8 ficam em volta da foto, os quatro tons), igual no servidor e no navegador"
  - "Linhas do histórico e dos meses do mesmo jogo ou mês viram um item só, na ordem em que cada chave aparece (empate = vários MVPs)"
  - "AdminMvp é o único tipo com quem votou em quem; MvpGame guarda só contagens e o voto de quem olha"

patterns-established:
  - "mvpError(code): texto fixo em pt-BR, nunca texto do banco"
  - "Telas recebem MvpState de readMvp; null quer dizer 'esconda o MVP'"

requirements-completed: [MVP-02, MVP-05, MVP-06, MVP-07, MVP-08, MVP-09, MVP-10]

duration: 25min
completed: 2026-12-20
status: complete
---

# Phase 7 Plan 02: Regras puras e módulo de servidor do MVP Summary

**`src/lib/mvp.ts` decide e testa todas as regras de tela do MVP (aviso, contagem de votantes, coroa, empate, mês no alto, perfil, admin, confete fixo) e `src/lib/mvp-write.ts` lê e grava pelos RPCs de 07-01, apurando ao ler e sumindo se a leitura falhar.**

## Performance

- **Duration:** cerca de 25 min
- **Completed:** 2026-12-20
- **Tasks:** 3 (1 tracer, 1 TDD, 1 auto)
- **Files modified:** 3 (todos novos)

## Accomplishments

- Cartão de voto: `toMvpState` valida cada campo e solta linha mal formada; `showNotice` só liga com votação aberta, pessoa que pode votar e ainda sem voto; `votersText` ("5 de 10 votaram"), `voteDone` (primeiro nome) e as constantes `VOTE_UNTIL`, `NOTICE_LABEL`, `NOT_VOTER`, `NO_MVP`.
- Erros: `mvpError` mapeia PT410, PT423, 42501, 22023, PGRST202 e 42883 para textos fixos; resto e `__proto__` dão o texto genérico (T-07-12).
- Regras de tela: `crownedIds` (só jogo fechado e apurado), `mvpHeading` (empate), `votesText`, `crownsText`, `dayLabel`, `monthLabel`, `monthOnTop` (janeiro volta a dezembro), `toPlayerMvps`, `countLabel`, `toAdminMvp`, e `CONFETTI` sem número aleatório.
- Servidor: `readMvp` apura, lê em paralelo e devolve `null` em qualquer erro; `writeVote` devolve `{ ok }` com texto fixo; `readPlayerMvps` apura os times de quem chama ou os listados; `readAdminMvp` junta votos, histórico e meses.

## Task Commits

1. **Task 1 RED (tracer):** `d036a47` (test)
2. **Task 1 GREEN:** `d07b06e` (feat)
3. **Task 2 RED:** `ebd7426` (test)
4. **Task 2 GREEN:** `78cde57` (feat)
5. **Task 3: mvp-write.ts:** `fed7108` (feat)

## Verification

- `node --test tests/mvp.test.mjs`: 21 passam. `npm test`: 278 passam, 0 falham. `npm run typecheck`: limpo.
- Acceptance: `new Date(` e `Math.random` em `src/lib/mvp.ts` = 0; imports de runtime em `mvp.ts` = 0; 8 exports do conjunto exigido (>= 8); 5 funções exportadas em `mvp-write.ts`; `'use server'` em `mvp-write.ts` = 0; nenhum `.tsx` importa `mvp-write`.
- Nomes e argumentos dos RPCs conferidos contra `supabase/migrations/20261223000000_mvp_da_partida.sql` (`p_team`, `p_limit`, `p_user`, `p_game`, `p_voted`).
- Os testes são puros: nada aqui chama o banco, e a migration segue sem ser aplicada (07-03).

## Deviations from Plan

None - plan executed exactly as written.

Observações sem efeito: um `python -` que digitei sem querer ficou esperando entrada e travou um comando em segundo plano; encerrei o processo pelo PID e refiz a verificação, sem mudança nos arquivos.

## Notas para os próximos planos

- `team_mvp_history` e `team_month_mvps` chegam na ordem do banco; `toMvpState` mantém a ordem recebida e agrupa por jogo ou mês na primeira aparição.
- O nome volta na ordem de colação do banco (aviso de 07-01); `toMvpState` não reordena. Ordene na tela se uma ordem fixa importar.
- A tela do time deve passar `localValue(new Date())` (de `game.ts`) como `now` para `monthOnTop`.
- Ligar `readMvp` a páginas só depois da 07-03 (migration aplicada); antes disso a leitura devolve `null` e o MVP some.

## Known Stubs

Nenhum.

## Threat Flags

Nenhuma superfície nova além do `<threat_model>` do plano (T-07-12 a T-07-14 mitigadas e testadas; T-07-SC: nada instalado).

## Self-Check: PASSED

- Arquivos: `src/lib/mvp.ts`, `tests/mvp.test.mjs`, `src/lib/mvp-write.ts` existem.
- Commits `d036a47`, `d07b06e`, `ebd7426`, `78cde57`, `fed7108` no histórico da branch.
