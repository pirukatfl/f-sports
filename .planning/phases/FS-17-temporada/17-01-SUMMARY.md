# 17-01: banco da temporada

Migration `20270120000000_temporada.sql`, conferência `17-verify.sql`, prova `prova/t-temporada.mjs` (45/45; t-regras 52/52,
t-resenha 41/41, t-noite 59/59, t-convidados 77/77).

Números do banco real (`17-antes.sql`): nenhum time com 8 jogos ou mais, um time com 1 jogo. O plano mandava parar; o
responsável pediu para tocar as fases restantes mesmo assim. A retrospectiva só aparece com 8 jogos ou mais.

## O que mudou em relação ao plano
- `badge_awards` grava a conquista ganha (não a contagem). Sem isso ela sumiria com a saída do time, a mudança de formação
  ou uma falta marcada: a presença antiga é apagada quando a pessoa sai.
- Só conta jogo de mais de 48 horas, o prazo para marcar falta.
- A pausa é da pessoa, não por time: um botão só no perfil.
- `season_recap` recebe o time (a retrospectiva é por time) e sempre devolve os números de quem chama.
- O avanço para os 50 jogos e a sequência recomeçam para quem sai do time e volta.
- Conquista ainda não lida se perde se o time for apagado.
