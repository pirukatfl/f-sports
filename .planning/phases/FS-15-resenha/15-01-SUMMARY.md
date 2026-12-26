# 15-01: banco da resenha

Feito: `supabase/migrations/20270116000000_resenha.sql`, `15-verify.sql`, `prova/t-resenha.mjs` (41/41; a prova da noite segue 59/59).

Diferenças do plano:
- Autor e passe podem ser qualquer pessoa da noite, não só dos dois times da partida: a troca de time apaga o lado antigo,
  e a regra estrita recusaria correções certas. A tela só oferece os rostos do time.
- O goleiro de cada lado fica gravado em `game_matches` quando a partida nasce, para a troca não mudar o Paredão.
- A média da nota rápida só aparece depois que a votação fecha: com ela aberta, a mudança da média entregaria o voto.
