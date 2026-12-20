---
phase: FS-07-mvp-da-partida
verified: 2026-12-20T12:00:00Z
status: human_needed
score: 10/12 must-haves verified
covered_files:
  - ".planning/phases/FS-07-mvp-da-partida/07-01-PLAN.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-01-SUMMARY.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-02-PLAN.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-02-SUMMARY.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-03-PLAN.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-03-SUMMARY.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-04-PLAN.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-04-SUMMARY.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-05-PLAN.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-05-SUMMARY.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-06-PLAN.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-06-SUMMARY.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-07-PLAN.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-07-SUMMARY.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-08-PLAN.md"
  - ".planning/phases/FS-07-mvp-da-partida/07-08-SUMMARY.md"
  - "src/app/admin/times/[id]/MvpSection.tsx"
  - "src/app/admin/times/[id]/actions.ts"
  - "src/app/admin/times/[id]/page.tsx"
  - "src/app/admin/usuarios/[id]/page.tsx"
  - "src/app/globals.css"
  - "src/app/perfil/page.tsx"
  - "src/app/times/[id]/TeamRoster.tsx"
  - "src/app/times/[id]/actions.ts"
  - "src/app/times/[id]/page.tsx"
  - "src/components/Confetti.tsx"
  - "src/components/Crown.tsx"
  - "src/components/MvpCard.tsx"
  - "src/components/MvpHistory.tsx"
  - "src/components/MvpVote.tsx"
  - "src/components/Pitch.tsx"
  - "src/components/RosterPanel.tsx"
  - "src/components/lineup/LineupBoard.tsx"
  - "src/lib/mvp-write.ts"
  - "src/lib/mvp.ts"
  - "supabase/migrations/20261223000000_mvp_da_partida.sql"
  - "tests/motion-css.test.mjs"
  - "tests/mvp.test.mjs"
covered_digest: "v4:sha256:5f68727dac3f57ccca145f3494a762fdaf80bc002db80596dd16cabeae0964e7"
behavior_unverified: 2
overrides_applied: 0
behavior_unverified_items:
  - truth: "MVP-01: a votação abre em starts_at e fecha à meia-noite de Brasília; jogo cancelado/remarcado apaga votos e resultado; a virada semanal não apaga votos nem resultado"
    test: "No banco hospedado, rodar os cenários de 07-verify.sql (ou `prova/t-mvp.mjs` num PostgreSQL local): voto num jogo que começou há um minuto, encerrar o jogo, `roll_team_games`, depois cancelar outro jogo com votos"
    expected: "Voto aceito na janela; a virada mantém votos e `team_mvp` no jogo jogado; cancelar ou mudar `starts_at` zera votos e resultado; voto novo em jogo cancelado dá PT410"
    why_human: "Transição de estado e ordem de travas no banco; só a leitura do SQL foi feita aqui. A prova local (96/96) é afirmação do SUMMARY, o verificador não tem PostgreSQL para reexecutar"
  - truth: "MVP-03: a apuração usa a lista de quando a votação fecha e não muda depois (congelada)"
    test: "Votar, passar da meia-noite, apurar (qualquer leitura), depois mudar formação e tirar um jogador do time"
    expected: "`eligible`, `voters` e MVPs do resultado já apurado não mudam; ver também o aviso WR-01 (a lista só congela na primeira leitura)"
    why_human: "Invariante de congelamento depende de ordem entre relógio, leitura e escrita; presença de tabelas e função não a prova. Ver WR-01"
---

# Fase 7: MVP da partida — Relatório de verificação

**Objetivo da fase:** Quando o jogo termina no dia, quem participou vota no MVP da partida; os MVPs das partidas aparecem sempre com a foto de perfil, uma coroa na cabeça caída um pouco para a direita e confetes (inclui MVP do mês).
**Verificado em:** 2026-12-20
**Status:** human_needed
**Re-verificação:** Não, verificação inicial

O ROADMAP da fase não traz Success Criteria. Os truths abaixo vêm dos 12 requisitos MVP-01..12 (REQUIREMENTS.md) e dos `must_haves` dos 8 PLANs.

## Alcance do objetivo

### Truths observáveis

| # | Truth | Status | Evidência |
|---|-------|--------|-----------|
| MVP-01 | Votação abre no horário do jogo e fecha à meia-noite de Brasília do dia; cancelado = sem votação; virada semanal não apaga | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `mvp_vote_end`/`mvp_phase` (migration l.29-43) usam `America/Sao_Paulo` e nunca `game_phase`; `vote_mvp` recusa PT423/PT410; gatilho `team_games_reset_mvp` (l.404-415) ignora `closed` e apaga em `cancelled`/`starts_at`. Código presente e ligado; nenhum teste reexecutável aqui prova as transições (ver `behavior_unverified_items`) |
| MVP-02 | Só confirmado com vaga vota e recebe; ninguém vota em si; um voto por partida, trocável | ✓ VERIFIED | `vote_mvp` exige `game_queue ... wait = 0` para quem vota e para o votado; `check (voter_id <> voted_id)`; PK `(game_id, voter_id)` + `on conflict do update`. Restrições estruturais, não dependem de ordem |
| MVP-03 | Apuração congelada na lista do fechamento; mais votos = MVP, empate = todos, sem voto = sem MVP | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `settle_game_mvp` grava `game_mvp_results` + `game_mvp_tally`; `team_mvp`/`history` usam `votes > 0 and = max`; sem voto não há linha. Empate e sem-voto lidos no SQL e consistentes. O congelamento só ocorre na primeira leitura pós-meia-noite (WR-01), sem teste reexecutável aqui |
| MVP-04 | Voto secreto; cada um vê só o seu e "X de Y votaram"; resultado só ao fechar; só o admin vê quem votou em quem | ✓ VERIFIED | Policies: `game_mvp_votes` só `voter_id = auth.uid()` ou admin; `game_mvp_tally` só admin; `team_mvp` devolve `mvps` vazio enquanto `phase='open'`. `admin_team_mvp_votes` só é chamada em `src/lib/mvp-write.ts` (`readAdminMvp`) e usada só sob `src/app/admin`; páginas do time usam só `readMvp` |
| MVP-05 | Aba Jogo: card de voto, card "MVP da partida" com foto/coroa/confetes e histórico | ✓ VERIFIED | `times/[id]/page.tsx` l.286-298: `MvpVote` (open), `MvpCard kind=partida` (closed+settled+mvps), `MvpCard kind=mes`, `MvpHistory`; `Crowned` usa `Avatar` com a foto; confetes por `Confetti` |
| MVP-06 | Aviso "Vote no MVP" no topo do time para quem pode e não votou | ✓ VERIFIED | `showNotice` (open && canVote && myVote === null) renderizado l.259 com link `?ver=jogo#mvp`; `src/app/times/page.tsx` intocado |
| MVP-07 | Perfil mostra "N× MVP", "N× MVP do mês" e as partidas | ✓ VERIFIED | `/perfil` lê `readPlayerMvps` -> `player_mvps` (SQL l.328-344, inclui times que a pessoa saiu), `mvpCounts`/`recentMvps`; mesma seção em `/admin/usuarios/[id]` |
| MVP-08 | Coroa pequena no campinho e no elenco para o MVP da última partida até o próximo jogo | ✓ VERIFIED | `crownedIds` só com `closed && settled`; `team_mvp` aponta para o último jogo iniciado, então a coroa some quando o próximo começa; `Crown` em `Pitch.tsx:85`, `LineupBoard.tsx:454`, `Crowned` em `RosterPanel`, `TeamRoster`; admin Elenco usa `readMvp` + `crownedIds` |
| MVP-09 | MVP do mês automático (mais coroas, desempate por votos, empate = todos, sem coroa = sem MVP), revelado no dia 1º, coroa maior | ✓ VERIFIED | `mvp_month_winners` (rank por coroas, votos; só `game_day <` mês atual de Brasília); `monthOnTop` mostra o mês anterior durante o mês seguinte (coberto por `tests/mvp.test.mjs`); `Crown kind="mes"` 19x10 com `--u: 3px` |
| MVP-10 | Coroa pixel 16-bit própria, inclinada à direita, confetes só em CSS, segundo momento autoral, caminho para movimento reduzido | ✓ VERIFIED | `Crown.tsx` retângulos inteiros `crispEdges`; CSS `rotate: 15deg` (globals.css l.227, 361); `Confetti.tsx` só spans com variáveis, tabela fixa `CONFETTI`; `.confetti .fall {display:none}` fora de `no-preference`, `.rest` sempre visível; `--d-confetti` registrado; `tests/motion-css.test.mjs` verde |
| MVP-11 | `/admin/times/[id]` mostra votos com autor, MVP e MVP do mês e apaga um voto (recalcula) | ✓ VERIFIED | `MvpSection` na aba Jogo; `deleteMvpVote` começa com `requireAdmin()` e chama `admin_delete_mvp_vote`, que refaz `tally`/`voters` do resultado já apurado (SQL l.374-397); nenhuma função define MVP à mão |
| MVP-12 | RLS, "conta bloqueada" e funções definer com helpers do banco | ✓ VERIFIED | 3 tabelas com RLS + policy restritiva "conta bloqueada"; todas as funções `security definer` usam `active_uid()`/`is_team_member()`/`is_admin()` e `revoke execute from public, anon`; `07-verify.sql` bloco 1 tem "TUDO CERTO"; usuário respondeu "Aplicado" (sinal combinado = bloco 1 TUDO CERTO, o texto não foi colado) |

**Pontuação:** 10/12 truths verificados (2 presentes, comportamento não exercitado)

### Itens adiados

Nenhum.

### Artefatos obrigatórios

| Artefato | Esperado | Status | Detalhes |
|----------|----------|--------|----------|
| `supabase/migrations/20261223000000_mvp_da_partida.sql` | Migration única (469 linhas) | ✓ VERIFIED | Tabelas, janela, voto, apuração, leituras, admin, gatilho, `set_game_presence`; aplicada no hospedado pelo usuário |
| `.planning/phases/FS-07-mvp-da-partida/07-verify.sql` | Pré-voo + TUDO CERTO | ✓ VERIFIED | contém "TUDO CERTO" |
| `prova/t-mvp.mjs` | Prova local | ✓ VERIFIED (existe) | Não reexecutável: o ambiente não tem PostgreSQL local |
| `src/lib/mvp.ts` (306 l.) / `tests/mvp.test.mjs` | Regras puras + testes | ✓ VERIFIED | `npm test`: 284 passam, 0 falham |
| `src/lib/mvp-write.ts` | Leituras/gravação | ✓ VERIFIED | nomes de RPC batem com a migration; leitura que falha devolve null |
| `src/components/{Crown,MvpCard,MvpHistory,Confetti,MvpVote}.tsx` | UI | ✓ VERIFIED | Substantivos e ligados em `times/[id]/page.tsx` |
| `src/app/admin/times/[id]/MvpSection.tsx` + `deleteMvpVote` | Admin | ✓ VERIFIED | ligados em `page.tsx` (jogo) e `actions.ts` |
| `src/app/perfil/page.tsx`, `admin/usuarios/[id]/page.tsx` | Perfil | ✓ VERIFIED | `readPlayerMvps` no `Promise.all` |
| `CLAUDE.md` linhas do MVP | Domínio e telas | ✓ VERIFIED | linhas `game_mvp_votes` e "Telas do MVP (fase 7)" |

### Verificação de links

| De | Para | Via | Status |
|----|------|-----|--------|
| `MvpVote.tsx` | `voteMvp` | `voteMvp.bind(null, team.id)` | WIRED |
| `voteMvp` | `vote_mvp` | `signedIn()` -> `writeVote` | WIRED |
| `times/[id]/page.tsx` | `readMvp` | primeiro `Promise.all` | WIRED |
| `times/[id]/page.tsx` | `MvpCard`/`MvpHistory` | `#mvp` | WIRED |
| `admin/times/[id]/page.tsx` | `readAdminMvp` / `readMvp` | só `view==='jogo'` / `'elenco'` | WIRED |
| `page.tsx` -> `crownedIds` | `Pitch`/`LineupBoard`/`TeamRoster` | `crown: true` em `lineup` | WIRED |
| `set_game_presence` | `settle_game_mvp` | `perform` depois do PT423 | WIRED |

### Trace de fluxo de dados (nível 4)

| Artefato | Variável | Fonte | Dados reais | Status |
|----------|----------|-------|-------------|--------|
| `MvpCard` | `mvp.game.mvps` | `team_mvp` -> `game_mvp_tally` | Sim | FLOWING |
| `MvpHistory` | `mvp.history` | `team_mvp_history` | Sim | FLOWING |
| `/perfil` | `mvps` | `player_mvps` | Sim | FLOWING |
| `MvpSection` | `data` | `admin_team_mvp_votes` | Sim | FLOWING |

### Spot-checks de comportamento

| Comportamento | Comando | Resultado | Status |
|---------------|---------|-----------|--------|
| Regras puras, textos, confete, guarda de movimento | `npm test` | 284 passam, 0 falham | ✓ PASS |
| Tipos | `npx tsc --noEmit` | sem erros | ✓ PASS |
| Cenários do banco (janela, reset, travas) | `prova/t-mvp.mjs` | não executado: sem PostgreSQL local | ? SKIP -> humano |

### Execução de probes

Não aplicável: nenhum `scripts/*/tests/probe-*.sh` declarado.

### Cobertura de requisitos

| Requisito | Plano(s) | Status | Evidência |
|-----------|----------|--------|-----------|
| MVP-01 | 07-01, 07-03 | ⚠️ comportamento não exercitado | janela/reset no SQL |
| MVP-02 | 07-01, 07-02, 07-03, 07-04 | ✓ SATISFIED | `vote_mvp`, check, PK |
| MVP-03 | 07-01, 07-03 | ⚠️ comportamento não exercitado | `settle_game_mvp`; WR-01 |
| MVP-04 | 07-01, 07-03, 07-04, 07-05 | ✓ SATISFIED | RLS + `team_mvp` |
| MVP-05 | 07-02, 07-04, 07-06 | ✓ SATISFIED | `#mvp` |
| MVP-06 | 07-02, 07-04 | ✓ SATISFIED | `showNotice` |
| MVP-07 | 07-02, 07-08 | ✓ SATISFIED | `/perfil` |
| MVP-08 | 07-02, 07-07 | ✓ SATISFIED | `Player.crown` |
| MVP-09 | 07-01, 07-02, 07-03, 07-05, 07-06 | ✓ SATISFIED | `mvp_month_winners` |
| MVP-10 | 07-02, 07-06 | ✓ SATISFIED | `Crown`, `Confetti`, CSS |
| MVP-11 | 07-01, 07-03, 07-05 | ✓ SATISFIED | `MvpSection` |
| MVP-12 | 07-01, 07-03 | ✓ SATISFIED | RLS e helpers |

Os 12 IDs aparecem em pelo menos um PLAN e em REQUIREMENTS.md (todos marcados Complete). Nenhum requisito órfão.

### Anti-padrões encontrados

| Arquivo | Linha | Padrão | Gravidade | Impacto |
|---------|-------|--------|-----------|---------|
| `MvpVote.tsx` | 56-58 | `disabled={isPending}` perde o foco do teclado (WR-02) | Aviso | acessibilidade; não impede o objetivo |
| `Crown.tsx` / `Pitch.tsx` / `LineupBoard.tsx` / `RosterPanel.tsx` | vários | coroa `aria-hidden` sem alternativa de texto (WR-03) | Aviso | leitor de tela não sabe quem é MVP na aba Escalação |
| `20261223000000_mvp_da_partida.sql` | 149-173 | lista "congelada" só congela na primeira leitura pós-meia-noite (WR-01) | Aviso | janela estreita em que sair do time ou mudar reservas/formação pode mudar o resultado |
| `globals.css` | 847 | `linear` solto no confete (IN-03) | Info | exceção a "nenhuma curva solta" |
| `MvpVote.tsx` / `page.tsx` | 15 / 285 | `choice` sem `key` por jogo (IN-01) | Info | voto marcado de jogo velho |

Nenhum marcador TBD/FIXME/XXX/TODO nos arquivos da fase.

### Peso dos avisos do code review

- **WR-01** não bloqueia o objetivo: o caminho comum (alguém abre qualquer tela depois da meia-noite, e `set_game_presence` apura antes de corrigir) funciona; só uma saída do time ou edição de reservas/formação antes da primeira leitura pós-meia-noite altera o resultado. Mas enfraquece a garantia literal de MVP-03, por isso o truth fica como comportamento não exercitado e a decisão (aceitar, documentar ou apurar também em `update_team_game` e na saída do time) é do usuário.
- **WR-02** e **WR-03** são acessibilidade; não afetam o objetivo (votar e ver o MVP com foto, coroa e confetes). Recomendado corrigir antes do merge: são trocas de poucas linhas.

### Verificação humana necessária

Os executores não viram nenhuma tela logada (exige contas reais e jogo na janela de votação no banco hospedado). Itens carregados dos SUMMARYs:

1. **Cartão de voto (07-04)**
   **Teste:** Com um jogo iniciado e hoje no dia dele, confirmado com vaga, abrir a aba Jogo de `/times/[id]`, votar, trocar o voto; repetir como membro que não jogou; ver a 360 px e no desktop.
   **Esperado:** Candidatos com foto e primeiro nome; "Seu voto: X"; "N de M votaram"; toast; troca de voto reverte se o banco recusar; quem não jogou vê só a contagem; ninguém se vê na lista.
   **Por que humano:** Exige contas reais e jogo na janela; layout e toast.
2. **Aviso "Vote no MVP" (07-04)**
   **Teste:** Antes de votar, abrir qualquer aba do time; depois de votar, recarregar; abrir `/times`.
   **Esperado:** Aviso no topo nas duas abas que leva ao `#mvp`, some após o voto; `/times` sem aviso.
   **Por que humano:** Fluxo logado.
3. **Admin: votos e apagar voto (07-05)**
   **Teste:** Em `/admin/times/[id]`, aba Jogo, ver a seção "MVP das partidas", apagar um voto (confirmação com os dois nomes), e num jogo já apurado conferir se o MVP muda ou vira "Sem MVP"; ver em tela estreita.
   **Esperado:** "Fulano votou em Beltrano", "Não contou" quando for o caso; toast; foco; página `/times/[id]` e perfil atualizados; nenhum controle para escolher MVP.
   **Por que humano:** Exige conta de admin e votos reais.
4. **Revelação do MVP (07-06)**
   **Teste:** Depois da meia-noite do jogo votado, abrir a aba Jogo; no mês seguinte, ver o cartão "MVP do mês"; testar com "reduzir movimento" ligado no sistema.
   **Esperado:** Cartão com foto, coroa dourada 16-bit caída ~15° à direita, confetes caindo ~2 s e peças paradas em volta; empate mostra todos e diz "empate"; com movimento reduzido só as peças paradas; histórico "MVPs das partidas" abaixo.
   **Por que humano:** Visual e movimento; a flag de movimento reduzido nem foi exercitada no navegador (só a guarda de teste cobre).
5. **Coroa no campinho e elenco (07-07)**
   **Teste:** Na aba Escalação e no `/admin/times/[id]` Elenco, após o MVP apurado; depois iniciar o próximo jogo.
   **Esperado:** Coroa pequena no MVP no campinho, banco, linha do elenco e ficha, sem cobrir número nem aumentar a bolinha; some quando o próximo jogo começa.
   **Por que humano:** Só vista com jogadores fictícios numa rota temporária; o sumiço depende de tempo real.
6. **Perfil com MVPs (07-08)**
   **Teste:** Abrir `/perfil` de quem foi MVP e de quem nunca foi, e `/admin/usuarios/[id]`, a 360 e 1280 px.
   **Esperado:** "N× MVP · N× MVP do mês", foto coroada, lista com time e data (link só para time ainda existente); "Ainda sem coroa" para quem não foi.
   **Por que humano:** Telas logadas não vistas.
7. **Cenários do banco hospedado**
   **Teste:** Rodar os cenários de `07-verify.sql` (e/ou `prova/t-mvp.mjs` com PostgreSQL local) e confirmar de fato que o bloco 1 diz TUDO CERTO (o 07-03-SUMMARY registra só o sinal "Aplicado").
   **Esperado:** Os casos de janela, cancelamento/remarcação, virada semanal, congelamento e concorrência sem 40P01 passam.
   **Por que humano:** O verificador não tem PostgreSQL para reexecutar; cobre os dois truths comportamentais.
8. **`review-animations` (07-04 a 07-08)**
   **Teste:** O usuário invoca `review-animations` antes do merge (só ele pode).
   **Esperado:** Nenhuma curva ou duração solta além do `linear` do confete (IN-03).
   **Por que humano:** A skill só é invocável pelo usuário.

### Resumo das lacunas

Nenhum truth FALHOU: todos os artefatos existem, são substantivos e estão ligados; `npm test` (284) e `tsc` passam. O objetivo parece atingido no código. O status é `human_needed` porque (a) dois truths dependem de comportamento de banco (janela, reset, congelamento) que este verificador não conseguiu exercitar e (b) nenhuma tela logada foi vista. WR-01 é a única ressalva que toca uma garantia declarada (MVP-03) e merece decisão do usuário; WR-02 e WR-03 são correções rápidas de acessibilidade.

---

_Verificado: 2026-12-20_
_Verificador: Claude (gsd-verifier)_
