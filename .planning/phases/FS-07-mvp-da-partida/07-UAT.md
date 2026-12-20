---
status: testing
phase: 07-mvp-da-partida
source: [07-VERIFICATION.md]
started: 2026-12-20T18:33:08.229Z
updated: 2026-12-20T18:33:08.229Z
---

## Current Test

number: 1
name: Cartão de voto (07-04)

## Tests

### 1. Cartão de voto (07-04)
teste: Com um jogo iniciado e hoje no dia dele, confirmado com vaga, abrir a aba Jogo de `/times/[id]`, votar, trocar o voto; repetir como membro que não jogou; ver a 360 px e no desktop.
expected: Candidatos com foto e primeiro nome; "Seu voto: X"; "N de M votaram"; toast; troca de voto reverte se o banco recusar; quem não jogou vê só a contagem; ninguém se vê na lista.
result: [pending]

### 2. Aviso "Vote no MVP" (07-04)
teste: Antes de votar, abrir qualquer aba do time; depois de votar, recarregar; abrir `/times`.
expected: Aviso no topo nas duas abas que leva ao `#mvp`, some após o voto; `/times` sem aviso.
result: [pending]

### 3. Admin: votos e apagar voto (07-05)
teste: Em `/admin/times/[id]`, aba Jogo, ver a seção "MVP das partidas", apagar um voto (confirmação com os dois nomes), e num jogo já apurado conferir se o MVP muda ou vira "Sem MVP"; ver em tela estreita.
expected: "Fulano votou em Beltrano", "Não contou" quando for o caso; toast; foco; página `/times/[id]` e perfil atualizados; nenhum controle para escolher MVP.
result: [pending]

### 4. Revelação do MVP (07-06)
teste: Depois da meia-noite do jogo votado, abrir a aba Jogo; no mês seguinte, ver o cartão "MVP do mês"; testar com "reduzir movimento" ligado no sistema.
expected: Cartão com foto, coroa dourada 16-bit caída ~15° à direita, confetes caindo ~2 s e peças paradas em volta; empate mostra todos e diz "empate"; com movimento reduzido só as peças paradas; histórico "MVPs das partidas" abaixo.
result: [pending]

### 5. Coroa no campinho e elenco (07-07)
teste: Na aba Escalação e no `/admin/times/[id]` Elenco, após o MVP apurado; depois iniciar o próximo jogo.
expected: Coroa pequena no MVP no campinho, banco, linha do elenco e ficha, sem cobrir número nem aumentar a bolinha; some quando o próximo jogo começa.
result: [pending]

### 6. Perfil com MVPs (07-08)
teste: Abrir `/perfil` de quem foi MVP e de quem nunca foi, e `/admin/usuarios/[id]`, a 360 e 1280 px.
expected: "N× MVP · N× MVP do mês", foto coroada, lista com time e data (link só para time ainda existente); "Ainda sem coroa" para quem não foi.
result: [pending]

### 7. Cenários do banco hospedado
teste: Rodar os cenários de `07-verify.sql` (e/ou `prova/t-mvp.mjs` com PostgreSQL local) e confirmar de fato que o bloco 1 diz TUDO CERTO (o 07-03-SUMMARY registra só o sinal "Aplicado").
expected: Os casos de janela, cancelamento/remarcação, virada semanal, congelamento e concorrência sem 40P01 passam.
result: [pending]

### 8. `review-animations` (07-04 a 07-08)
teste: O usuário invoca `review-animations` antes do merge (só ele pode).
expected: Nenhuma curva ou duração solta além do `linear` do confete (IN-03).
result: [pending]

## Summary

total: 8
passed: 0
issues: 0
pending: 8
skipped: 0
blocked: 0

## Gaps
