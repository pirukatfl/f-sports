# Quick: sorteio dentro da aba Jogo

**User (2026-12-16):** "o menu do jogo deve conter o sorteio, pois quando ja tem o jogo marcado ou não, quando tem as pessoas confirmadas ou não, deve ser possivel sortear os times"

- A aba Sorteio saiu; o sorteio fica na aba Jogo, abaixo da presença, com um botão no topo que leva até ele.
- `DrawBoard`: com menos de 2 confirmados, o elenco todo começa marcado (vale também no /admin).
- Sem mudança no banco. Testes, typecheck e build passam; telas logadas não testadas.
