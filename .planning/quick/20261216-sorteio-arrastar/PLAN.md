# Quick: ajustar o sorteio arrastando

**User (2026-12-16):** "no sorteio deve ser livre para ajustar arrastado tambem os jogadores."

- Quem administra (dono, administradores do time e o /admin, todos pelo `DrawBoard`) mexe no sorteio na tela, salvo ou em prévia: arrastar ou tocar um jogador e depois a vaga, como na escalação. Troca entre Time A, Time B e reservas; quem estava na vaga vai para o lugar de quem chegou.
- Mexer vira prévia ("Prévia · não salvo") e precisa de "Salvar sorteio"; "Descartar" volta ao salvo. A escalação oficial não muda.
- O campinho do sorteio passa a ser o `Pitch` editável (`duo` nos modos de 2 times, vagas do Time B = vaga + 100) e as reservas viram uma faixa que recebe e solta jogadores (`data-drop="banco"`), com o mesmo `useLineupDrag`.
- A vaga do gol segue a regra de `goalBlock`.
- Quem só vê o sorteio (jogador) continua com o desenho só de leitura.
