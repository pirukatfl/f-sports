# Quick: a vaga do gol é do goleiro

**User (2026-12-16):** "nos campinhos quando for jogos com goleiro, exemplo, futebol, futsal futebol de areia, a primeira vaga da cada time que fica na goleira, é só para que for goleiro. se não tiver goleiros nos confirmado para o jogo, aí sim pode aceitar qualquer jogador que selecionou alguma posição diferente de goleiro."

## Regra (função pura `goalBlock` em `src/lib/lineup.ts`, com testes)

Esporte com goleiro (`goalkeeperKey` não nulo). A vaga 1 de cada lado (Time A e Time B) é o gol.
- **É goleiro:** posição = sigla do goleiro; com jogo aberto, também quem confirmou no gol.
- **Goleiros disponíveis:** com jogo aberto, os goleiros entre quem tem vaga confirmada (não "não vai", não espera); sem jogo, os goleiros do elenco.
- Uma jogada que deixa um não goleiro numa vaga de gol é recusada com um aviso enquanto houver goleiro disponível fora das vagas de gol depois da jogada. Vale também para a troca (goleiro sai do gol e o ocupante da vaga de destino cairia no gol).
- Sem goleiro disponível, qualquer um entra no gol.

## Onde

- **Escalação (`LineupBoard`):** tocar e arrastar passam por `goalBlock` antes de salvar; recusa vira toast de atenção e nada é gravado. Vale para o dono, os administradores do time e o `/admin` (mesmo componente). Só no app: o banco não conhece a lista de presença nessa jogada, e é a escalação do próprio time.
- **Sorteio (`draw`):** os modos de 2 times já põem o goleiro na vaga 1 e só usam outro quando o lado não tem goleiro. O modo "1 time com os melhores" deixa de ignorar o goleiro: com goleiro entre os presentes, o melhor goleiro entra na vaga 1 e os outros titulares saem por nota.

## Verificação

Testes novos de `goalBlock` e do modo "melhores", typecheck, build, commit e push. Sem migration.
