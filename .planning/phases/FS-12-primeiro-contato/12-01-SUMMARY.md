# 12-01: feito em 2026-12-25

- Sorteio público: leva o foco ao "Resultado", guarda a lista só no aparelho (`fs_sorteio`, `parseSaved`), "Limpar lista",
  "Compartilhar" e "Criar um time para a próxima".
- `presenceListText` em `share.ts`: botão "Mandar a lista no grupo" (time, "Chamar a galera" e aba Jogo do `/admin`).
- Time: "Você vai?" na primeira tela de 390x844, "Quem vai" em fotos, primeiros passos abaixo do jogo e na ordem nova, Pix abaixo do jogo.
- Gestão: pagamentos, presença, notas e "Visual do time" fechado; só o último jogo abre.
- Elenco cabe em 390 e 360 px. Desvio: no celular, quem administra não vê a coluna do número (segue no campinho) e, até
  380 px, nem a miniatura da foto; "Vai" e a nota ficam empilhados.
- `npm test` (377), typecheck e build passaram. Telas conferidas no banco local, não em celular de verdade.
