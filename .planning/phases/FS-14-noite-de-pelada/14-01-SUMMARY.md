# 14-01: banco da noite

- `supabase/migrations/20270115000000_noite.sql`: 6 tabelas e as funções `set_night_rules`, `start_night`, `take_board`, `night_apply`, `night_state`, `end_night`.
- `14-verify.sql` (bloco 0 e bloco 1) e `prova/t-noite.mjs`: 58/58 num PostgreSQL 16 local; bloco 1 "TUDO CERTO" no banco local.

Diferenças do plano:
- `night_apply` não falha o lote por toque recusado: devolve `done`, `rejected` (com o motivo) e `state`, para um toque velho não travar os bons.
  `42501` e `PT410` continuam recusando a chamada inteira.
- `night_events` e `game_matches` têm chave `(game_id, id)`; `night_events` ganhou `other` (o segundo time do `start`) e `reason`.
- O admin não precisa assumir o placar para corrigir.
