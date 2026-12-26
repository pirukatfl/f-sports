# 13-01: banco do convidado

Feito: `supabase/migrations/20270114000000_convidados.sql`, `13-verify.sql` e `prova/t-convidados.mjs` (77/77, num Postgres 16 local com
todas as migrations menos a do Instagram, que precisa do Vault).

## Usos de `game_queue`
- Conta de vaga (usa `game_queue_full`): `team_game_summary` (`line_in`, `goal_in`), `save_team_draw` (`p_presence`), `guest_*`.
- Quem é a pessoa (segue em `game_queue`): `team_mvp`, `vote_mvp`, `settle_game_mvp`, `team_attendance`, `team_game_payments`,
  `team_game_list`, `set_game_presence`.

## Desvios do plano
- O nome não é apagado junto com a linha depois de 90 dias: vira "Convidado". Apagar a linha mudaria a fila de jogos antigos.
- O link vira sozinho o jogo semanal que já passou (`roll_one_team_game`), para o link fixo não mostrar "sem jogo".
- Funções a mais: `guest_team(token)` (o plano 03 precisa para mandar quem é do elenco à presença) e auxiliares internas.
- `update_guest` e `remove_guest` devolvem quem subiu da espera; convidado só muda com o jogo aberto ou em andamento.
- `team_draw_guests` guarda o nome, porque o elenco não lê a tabela de convidados.
- O bloco 1 ganhou duas exceções que o 07-verify acusava à toa hoje: `team_overall` (só médias) e `profiles.club_id`.
