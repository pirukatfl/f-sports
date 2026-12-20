---
phase: FS-07-mvp-da-partida
plan: 01
subsystem: database
tags: [postgres, supabase, rls, security-definer, plpgsql, voting]

requires:
  - phase: FS-04.2-jogo-e-presenca
    provides: team_games, team_game_players, game_queue, game_phase, set_game_presence
  - phase: FS-04.3-admin-completo
    provides: active_uid, is_blocked, is_team_manager, is_admin, 04.3-verify.sql block 1
provides:
  - "Migration 20261223000000_mvp_da_partida.sql: votos secretos, apuração congelada, janela até a meia-noite de Brasília"
  - "vote_mvp, settle_team_mvps, team_mvp, team_mvp_history, team_month_mvps, player_mvps, admin_team_mvp_votes, admin_delete_mvp_vote"
  - "07-verify.sql (pré-voo, bloco 1 TUDO CERTO, cenários) e a prova local em prova/"
affects: [FS-07-02 src/lib/mvp.ts, FS-07-03 aplicar a migration, FS-07-04 a FS-07-08 telas]

actuals:
  tokens: 22600
  tasks: 3
  commits: 3

plan_head_before: 8f3832e5ecbaa53388a87b615c2053f99a9a26ed
plan_head_after: f70eb781914ccd081e08e221f6d16516af9e7b85

tech-stack:
  added: []
  patterns:
    - "Votos ao vivo, resultado congelado (game_mvp_results + game_mvp_tally) apurado ao ler, sem agendador"
    - "Janela de tempo por mvp_vote_end/mvp_phase, nunca por game_phase"
    - "Prova local em PostgreSQL 16 portátil (prova/lib.mjs) com cenários e corrida"

key-files:
  created:
    - supabase/migrations/20261223000000_mvp_da_partida.sql
    - .planning/phases/FS-07-mvp-da-partida/07-verify.sql
    - .planning/phases/FS-07-mvp-da-partida/prova/lib.mjs
    - .planning/phases/FS-07-mvp-da-partida/prova/stub.sql
    - .planning/phases/FS-07-mvp-da-partida/prova/seed.mjs
    - .planning/phases/FS-07-mvp-da-partida/prova/t-mvp.mjs
    - .planning/phases/FS-07-mvp-da-partida/prova/race-mvp.mjs
  modified:
    - CLAUDE.md

key-decisions:
  - "Votos ao vivo e resultado congelado: game_queue lê a formação de agora e a presença (que some quando alguém sai do time), então calcular sempre reescreveria MVPs antigos"
  - "A janela vem de mvp_vote_end/mvp_phase (meia-noite de Brasília do dia do jogo); encerrar o jogo ou a virada semanal não fecham a votação"
  - "Remover o voto não existe: p_voted nulo é 22023 (D-06 só diz trocar)"
  - "settle_game_mvp (interna) devolve boolean para settle_team_mvps contar só o que apurou de verdade"
  - "vote_mvp recusa com PT410 também quando já existe resultado apurado (o relógio da transação pode ter ficado para trás)"
  - "A tabela de contagem guarda todo mundo da lista congelada, com zeros, para o admin refazer a apuração sem olhar a game_queue de agora"

patterns-established:
  - "Ordem de trava do MVP: só a linha do jogo (for share no voto, for update em apurar, presença, cancelar e apagar voto)"
  - "Tabelas do MVP ligadas ao time só pela chave composta (game_id, team_id) -> team_games, nunca a teams"

requirements-completed: [MVP-01, MVP-02, MVP-03, MVP-04, MVP-09, MVP-11, MVP-12]

duration: 1h30
completed: 2026-12-20
status: complete
---

# Phase 7 Plan 01: Banco do MVP da partida Summary

**Uma migration só com votos secretos, apuração congelada à meia-noite de Brasília, MVP do mês por coroas e controle do admin, provada em PostgreSQL 16 local (96 casos e `40P01: 0 em 8159 chamadas`).**

## Performance

- **Duration:** cerca de 1h30
- **Started:** 2026-12-20T11:36Z
- **Completed:** 2026-12-20
- **Tasks:** 3 (1 tracer, 2 auto)
- **Files modified:** 8

## Accomplishments

- A migration `20261223000000_mvp_da_partida.sql` cria `game_mvp_votes`, `game_mvp_results` e `game_mvp_tally`, cada uma com RLS e a policy restritiva "conta bloqueada", sem nenhum grant de escrita. O voto é lido só por quem o deu e pelo admin; a contagem por pessoa só pelo admin.
- `vote_mvp` aceita voto só na janela (do `starts_at` até 00:00 de Brasília do dia seguinte), só de quem tem vaga em `game_queue` e só em quem tem vaga, nunca em si mesmo; `settle_team_mvps` congela lista e contagem ao ler (sem agendador), e `set_game_presence` apura antes de uma correção feita depois da meia-noite.
- `team_mvp`, `team_mvp_history`, `team_month_mvps`, `player_mvps`, `admin_team_mvp_votes` e `admin_delete_mvp_vote` fecham o contrato que o plano 07-02 consome; o gatilho `team_games_reset_mvp` apaga votos e resultado ao cancelar ou remarcar, e não mexe no encerrar nem na virada semanal.
- `07-verify.sql` (bloco 0 de pré-voo, bloco 1 "TUDO CERTO" com as conferências do MVP e a exceção de `team_player_ratings`, blocos 3 a 9 de cenário) e as linhas de Domínio no `CLAUDE.md`.

## Prova local (traçador)

Servidor local: `select version()` = **PostgreSQL 16.14, compiled by Visual C++ build 1944, 64-bit** (binários portáteis, 127.0.0.1:58731, pasta de dados na pasta de sessão). Banco montado com o stub do Supabase e as 17 migrations em ordem de nome, a nova por último.

Caminho do traçador: três jogadores com vaga num jogo que começou há um minuto votam (P1 e P2 em P3, P3 em P1); `team_mvp` vê fase `open`, 3 com vaga, 3 votantes, `can_vote` verdadeiro, `my_vote` = P3, `mvps` vazio. Com o jogo de ontem às 20:00 de Brasília e os mesmos votos, `settle_team_mvps` por um membro comum devolveu **1**; `team_mvp` passou a `closed`, `settled` verdadeiro, `mvps` = P3 com **2 votos**. A segunda chamada devolveu 0.

No fim parei só o servidor que subi (`pg_ctl stop`), apaguei a pasta de dados e confirmei a porta livre (nenhuma conexão em 58731, nenhum processo postgres).

## Casos provados (`prova/t-mvp.mjs`, 96 de 96 ok na versão final)

| Grupo | Caso | Resultado |
|---|---|---|
| Janela | `mvp_vote_end` de 23:30 BRT e de 06:00 BRT em 2027-01-20 | 2027-01-21 03:00 UTC nos dois, ok |
| Janela | Jogo das 21:00 BRT do dia 31 (já dia 1º em UTC) | `game_day` 2026-01-31 (janeiro), ok |
| Janela | Semanal que começou há um minuto recebe voto; dono encerra; `roll_team_games` abre a semana seguinte | voto aceito, virada 1, votos continuam, `team_mvp` ainda aponta o jogo jogado em fase `open`, troca de voto ainda vale, ok |
| Janela | Jogo futuro / jogo de ontem | PT423 / PT410, ok |
| Janela | `cancel_team_game` com votos | 2 votos antes, 0 depois, e voto novo recusa com PT410, ok |
| Janela | Status cancelado direto num jogo já apurado | resultado e contagem 0 e 0, votos 0, ok |
| Janela | Mudar `starts_at` (por `update_team_game` e direto); mudar só o local ou repetir "closed" | apaga os votos; local e "closed" não apagam, ok |
| Voto | Em si mesmo; nulo | 22023; 22023, ok |
| Voto | Sem resposta; na espera; respondeu "out" | 42501 nos três, ok |
| Voto | Alvo na espera; alvo "out"; alvo sem resposta | 22023 nos três, ok |
| Voto | Trocar o voto | uma linha só, ok |
| Voto | Conta bloqueada; forasteiro | 42501; 42501, e a conta desbloqueada volta a votar, ok |
| Voto | Anon sem execute; funções internas e escrita direta fechadas | `permission denied` (42501); check `voter_id <> voted_id` recusa até o dono do banco (23514), ok |
| Segredo | Membro, dono e administrador do time leem só o próprio voto; contagem 0 linhas | ok nos três |
| Segredo | Aberta: `mvps` vazio e só a contagem de votantes (5 de 5) para os três | ok |
| Segredo | Admin lê todos os votos (5) | ok |
| Segredo | Conta bloqueada: 0 linhas nas três tabelas e 0 de `team_mvp`; forasteiro 0 de `team_mvp` | ok |
| Apuração | Apurado por um membro comum; segunda chamada | 2 jogos; 0, ok |
| Apuração | Empate 2 a 2 | dois MVPs, ok; jogo sem voto não tem linha de resultado nem contagem, ok |
| Apuração | MVP que saiu do time | continua em `team_mvp_history`, com nome, ok |
| Apuração | Mudar a formação depois de apurar | `eligible`, `voters` e MVPs iguais, ok |
| Apuração | Correção de presença por quem cuida depois da meia-noite | rodou (jogo de 2026-12-19 23:30 BRT, fase `started`): resultado apurado antes, lista congelada com 3 e 2 votantes, e a correção valeu depois, ok |
| Mês | Novembro: empate e depois vitória por 2 votos | 1 MVP do mês, 2 coroas e 3 votos, ok |
| Mês | Outubro: coroas iguais | decide por votos (4 a 3), ok |
| Mês | Setembro: coroas e votos iguais | os dois, ok |
| Mês | Agosto: voto só de quem não tinha vaga | nenhuma coroa, sem linha, ok |
| Mês | Janeiro (jogo 21:00 do dia 31) | conta em janeiro, não em fevereiro, ok |
| Mês | Mês de agora | nunca aparece; ordem do mais novo ao mais antigo; forasteiro 0 linhas, ok |
| Perfil | `player_mvps` para si | as duas espécies (`partida` e `mes`), ordem por dia, ok |
| Perfil | Outro membro pedindo; admin | 0 linhas; admin recebe as mesmas linhas, ok |
| Perfil | Time que a pessoa deixou | continua aparecendo com o nome do time, ok |
| Admin | Membro | 0 linhas de `admin_team_mvp_votes` e 42501 de `admin_delete_mvp_vote`, ok |
| Admin | Admin lê quem votou em quem; apaga voto de jogo aberto | 1, depois 0, ok |
| Admin | Jogo apurado | voto de quem não tinha vaga não conta e vem com `counted` falso; apagar refaz contagem e votantes; o MVP muda (P3 -> empate -> P2); lista congelada fica com 3 linhas, ok |
| Guarda | Colar duas vezes; colar antes da 20261222 | "já foi aplicada"; "Falta aplicar antes o arquivo 20261222000000_sorteio_do_jogo.sql" e nada criado, ok |

### Corrida (`prova/race-mvp.mjs`)

**40P01: 0 em 8159 chamadas** (800 rodadas, 10 conexões por rodada: dois `vote_mvp` trocando voto, `set_game_presence` por dono e por administrador do time, `settle_team_mvps`, `close_team_game` / `cancel_team_game` / `roll_team_games`, jogador saindo do time, `admin_delete_team` em cerca de 1 de 5 rodadas ou `admin_delete_mvp_vote`, e num segundo time `set_game_presence` depois da meia-noite com `settle_team_mvps`). Uma rodada anterior igual deu `40P01: 0 em 8158 chamadas`. Outros códigos da última rodada: ok 7509, PT410 320, P0002 148, 22023 128, 42501 48, 23503 6 (todos os 6 são `set_game_presence` inserindo presença de quem saiu do time no mesmo instante, chave `team_game_players_team_id_user_id_fkey`: comportamento que já existia, não é deadlock).

### 07-verify.sql

Executado no banco local com todas as migrations: bloco 0 antes da migration diz "PODE APLICAR a 20261223000000_mvp_da_partida.sql" e depois "JÁ APLICADA: rode o bloco 1"; **bloco 1 respondeu TUDO CERTO**; blocos 3 a 9 deram o esperado (3: `open | 2 | 1 | true`; 4: ERRO 22023; 5: `0 | 0`; 6: ERRO PT410; 7: `1 | closed | true | 3 | 2 | 1 | true`; 8: `1 | 0`; 9: `0 | 1`). Teste negativo do bloco 1 (policy aberta nas duas tabelas, insert liberado, `settle_game_mvp` aberto, função removida) listou cada problema com a mensagem esperada.

`npm test` (257 passam) e `npm run typecheck` seguem verdes; nada em `src` ou `tests` mudou.

## Task Commits

1. **Task 1 (tracer): tabelas, janela, voto, apuração e team_mvp** - `f092583` (feat)
2. **Task 2: histórico, mês, perfil, admin, gatilho de reset, presença com apuração, prova e corrida** - `a880190` (feat)
3. **Task 3: 07-verify.sql e CLAUDE.md** - `f70eb78` (docs)

## Deviations from Plan

### Auto-fixed / ajustes

**1. [Rule 2 - Segurança] `vote_mvp` recusa também quando já há resultado apurado**
- **Found during:** Task 1
- **Issue:** `now()` é o início da transação; uma votação começada antes da meia-noite e que esperou a trava do jogo poderia gravar voto depois da apuração.
- **Fix:** depois da checagem da janela, `exists` em `game_mvp_results` do jogo leva a PT410.
- **Files modified:** supabase/migrations/20261223000000_mvp_da_partida.sql
- **Commit:** f092583

**2. [Rule 3 - Detalhe interno] `settle_game_mvp` devolve boolean, não void**
- **Issue:** `settle_team_mvps` precisa contar só o que apurou de verdade (outra transação pode ter apurado primeiro). A função é interna (execute revogado de todos); o contrato do 07-02 não a chama.
- **Files modified:** supabase/migrations/20261223000000_mvp_da_partida.sql
- **Commit:** f092583

**3. [Observação] Corrida mostra `23503` em `set_game_presence`**
- Presença de quem saiu do time no mesmo instante bate na chave `team_game_players -> team_members`. Existia antes desta fase; a prova de deadlock não é afetada (0 em 8159).

**4. [Processo, sem efeito] Um `python -` perdido no meu shell ficou esperando entrada e foi encerrado pelo PID; o edit do teste que veio depois rodou normalmente.**

Fora isso, o plano foi executado como escrito. A verificação automatizada da Task 2 foi afrouxada pelo orquestrador para contar `revoke execute on function ... anon` (>= 1); a migration tem 13, um por função, e o bloco 1 da `07-verify.sql` (checagens 4 e 13) é quem garante isso em cada função.

## Notas para os próximos planos

- **O app precisa chamar `settle_team_mvps` antes de ler** `team_mvp`, `team_mvp_history`, `team_month_mvps` e `player_mvps` (no perfil, sem argumento, para apurar todos os times da pessoa). `team_month_mvps` só enxerga jogos já apurados, então um jogo do último dia do mês só entra no MVP do mês depois dessa chamada.
- O `name` ordena pela colação do banco; nos testes locais (locale C) "João Ção" vem antes de "P2". Ordene no app se precisar de ordem estável.
- **Migration aplicada: não.** Quem aplica é o usuário, à mão, no plano 07-03; a `07-verify.sql` bloco 0 diz o que fazer.

## Known Stubs

Nenhum.

## Threat Flags

Nenhuma superfície nova além das do `<threat_model>` do plano (T-07-01 a T-07-11 têm mitigação provada acima; T-07-SC: nada foi instalado, só binários e driver que já estavam na máquina).

## Self-Check: PASSED

- Arquivos: migration, `07-verify.sql`, `prova/lib.mjs`, `prova/stub.sql`, `prova/seed.mjs`, `prova/t-mvp.mjs`, `prova/race-mvp.mjs` e `CLAUDE.md` existem.
- Commits `f092583`, `a880190` e `f70eb78` estão no histórico da branch.
