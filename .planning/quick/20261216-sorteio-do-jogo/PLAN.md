# Quick: o sorteio fica salvo para o jogo e some no dia seguinte

**User (2026-12-16):** "quando sortear deve ficar salvo para o jogo e voltar ao default(nada sorteado) no dia posterior que ja passou o dia do jogo"

- Sortear já salva (sem passo "Salvar sorteio"); ajustar arrastando também salva a cada troca. Se o salvamento falhar, a prévia fica na tela com "Salvar sorteio" para tentar de novo e "Descartar".
- Migration `20261222000000_sorteio_do_jogo.sql`: `team_draws.game_day` (data de Brasília). Um gatilho preenche ao gravar: o dia do jogo aberto do time, ou hoje se não há jogo (nunca antes de hoje). Mudar a data do jogo leva o sorteio junto.
- As policies de leitura de `team_draws` e `team_draw_players` só mostram o sorteio até o fim de `game_day`. No dia seguinte o time (e o /admin) vê "nada sorteado" sem ninguém precisar apagar; o próximo sorteio substitui a linha antiga.
- Sem a migration, o app segue funcionando: só não zera.
