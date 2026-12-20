---
phase: FS-07-mvp-da-partida
plan: 05
subsystem: admin-ui
tags: [nextjs, server-action, supabase-rpc, mvp, admin]

requires:
  - phase: FS-07-mvp-da-partida
    provides: "07-02: readAdminMvp, AdminMvp, dayLabel, monthLabel, votesText, crownsText; 07-03: migration 20261223 aplicada (admin_team_mvp_votes, admin_delete_mvp_vote)"
provides:
  - "Seção MvpSection na aba Jogo de /admin/times/[id]: votos com autor, MVP de cada partida e MVP do mês"
  - "Server Action deleteMvpVote(teamId, gameId, voterId) e tipo MvpVoteResult"
  - "Textos do painel do MVP e escopo 'mvp' em src/lib/admin-text.ts"
affects: [FS-07-06, FS-07-07, FS-07-08]

actuals:
  tokens: 4200
  tasks: 2
  commits: 2

plan_head_before: 28d1cdec97d7379503e8aecd96a113dfb529917d
plan_head_after: 7646a778da3232dd7f7900fe2744ffef47fb13c2

tech-stack:
  added: []
  patterns:
    - "Leitura de autor do voto só em readAdminMvp, chamada só pela página do admin e só na aba Jogo"
    - "Apagar com ConfirmInline por linha, toast e foco no título da seção (como PeerNotes)"

key-files:
  created:
    - src/app/admin/times/[id]/MvpSection.tsx
  modified:
    - src/app/admin/times/[id]/page.tsx
    - src/app/admin/times/[id]/actions.ts
    - src/lib/admin-text.ts
    - tests/admin-text.test.mjs

key-decisions:
  - "A seção fica dentro da aba Jogo, sob o GameSection; não há sétima aba (TABS e .tabs.six intactos)"
  - "O MVP do mês mostra uma linha por mês e, dentro dela, uma linha por vencedor com as próprias coroas e votos (empate no mês não mistura contagens)"
  - "deleteMvpVote lê o voto e os dois nomes no banco antes de apagar; sem linha de voto cai em 'Esta pessoa' em vez de falhar"

patterns-established:
  - "Escopo 'mvp' em adminFail: 42501 e P0002 com texto fixo, o resto genérico"

requirements-completed: [MVP-04, MVP-09, MVP-11]

status: complete
duration: 20min
completed: 2026-12-20
---

# Phase 7 Plan 05: Admin do MVP Summary

**Na aba Jogo de qualquer time, o admin vê "Fulano votou em Beltrano" de cada partida (com "Não contou"), o MVP e o MVP do mês, e apaga um voto depois de uma confirmação que nomeia as duas pessoas; o MVP nunca é escolhido à mão.**

## Accomplishments

- Task 1 (tracer): `readAdminMvp(supabase, id)` entra no segundo `Promise.all` da página só com `view === 'jogo'` (devolve null em vez de lançar, então fica fora da checagem de erro). `MvpSection` lista os meses, cada partida com a etiqueta Votação aberta/fechada, a linha do MVP (empate vira "MVPs (empate): A, B e C · 2 votos"; fechada sem MVP vira "Sem MVP"; aberta não mostra nada) e as linhas de voto.
- Task 2: `deleteMvpVote` começa com `requireAdmin()`, recusa id que não é uuid, confere o time por `anyTeam`, lê o voto e os nomes antes de apagar, chama `admin_delete_mvp_vote`, revalida o painel, a página do time, "Seus times" e `/perfil`, e devolve `gone` quando o banco responde 0.
- D-09: `admin_team_mvp_votes` só aparece em `src/lib/mvp-write.ts` e `admin_delete_mvp_vote` só na action do admin (as duas portas de verificação deram 0).
- Textos novos com testes (inclui empate de três nomes e os erros do escopo `'mvp'`).

## Task Commits

1. **Task 1 (tracer):** `4a22a45` feat — seção de votos, MVPs e MVP do mês na aba Jogo
2. **Task 2:** `7646a77` feat — apagar voto com confirmação e apuração refeita

## Verification

- `npm test`: 281 testes, 0 falhas (inclui `tests/admin-text.test.mjs` e a guarda de movimento `tests/motion-css.test.mjs`).
- `npm run typecheck` e `npm run build` verdes.
- Portas do plano: `readAdminMvp(supabase, id)` e `<MvpSection` na página; 8 exports de texto do painel; `admin_team_mvp_votes` fora de `mvp-write.ts` = 0; nenhuma `view: 'mvp'|'votos'|'mvps'` em TABS; `requireAdmin()` = 21; `admin_delete_mvp_vote` fora da action = 0.

## Deviations from Plan

### Auto-fixed Issues

**1. [Gate wording] Contagem de `'mvp'` em admin-text.ts**
- **Found during:** Task 2 verification
- **Issue:** o critério `grep -cF "'mvp'" src/lib/admin-text.ts >= 3` conta 1 linha, porque as chaves do Map são `'42501:mvp'` e `'P0002:mvp'` (não `'mvp'` solto). O trabalho pedido existe: `AdminScope` com `'mvp'` e as duas entradas no `ERRORS`; `grep -cE "mvp'"` dá 3.
- **Fix:** nenhuma mudança no código; só o critério estava escrito de forma estreita.

**2. [Layout] MVP do mês em linhas por vencedor**
- O plano descreve uma linha "mês · nomes · coroas · votos". Para um vencedor é igual; no empate mostro uma linha por vencedor, porque coroas e votos são de cada um.

Fora isso, o plano foi executado como escrito.

## Not Verified

- **Verificação visual / human-check dos dois tasks:** não foi feita. Exige a conta de admin e votos reais no banco hospedado, e não entrei com credenciais. Falta conferir a aba Jogo (votação aberta, MVP do mês), o apagar voto (confirmação com os dois nomes, toast, foco, MVP que muda ou vira "Sem MVP", página `/times/[id]` atualizada) e o layout da linha de voto com o botão em tela estreita.
- **`review-animations`:** é só do usuário; não foi executada. Não há movimento novo (listas herdam a onda da fase 6; nenhuma classe, curva ou duração nova), então a revisão deve achar pouco.

## Known Stubs

None.

## Threat Flags

None. A seção só lê por `admin_team_mvp_votes` (só `is_admin()` recebe linhas) e a única escrita é `admin_delete_mvp_vote` (confere `is_admin()` de novo).

## Self-Check: PASSED

- `src/app/admin/times/[id]/MvpSection.tsx`: encontrado.
- Commits `4a22a45` e `7646a77`: no histórico da branch.
