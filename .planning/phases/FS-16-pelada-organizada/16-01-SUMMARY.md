# 16-01: banco das regras da pelada

Feito: `supabase/migrations/20270117000000_regras_da_pelada.sql`, `16-verify.sql`, `prova/t-regras.mjs` (52/52; as provas
das fases 13, 14 e 15 seguem passando).

Diferenças do plano:
- Chegada, falta e desistência tardia ficam em `game_marks`, sem leitura direta: o elenco lê `team_game_players`, e falta
  não é para o elenco ver. Por isso a resposta apagada não precisa ser mantida.
- `push_outbox` não guarda o texto: `claim_notices` devolve os dados e a função monta a frase.
- Aviso `grupo` para quem administra e já respondeu, para mandar a lista no WhatsApp (D-03).
