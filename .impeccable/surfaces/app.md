# Superfície: app inteiro (f-sports)

- **Modo:** Operate (elenco, escalação, jogo, sorteio, perfil, avaliar, /admin). `/login` e `/convite`: porta de entrada.
- **Mundo:** "f-sport Tactical Spec" (`docs/DESIGN.md`): plano, sem sombra/gradiente/blur; ficha técnica + futebol 16-bit.
- **Visual (FS-20):** o da página inicial: fundo azul claro, cartões brancos contornados, título grande solto (`docs/DESIGN.md`).
- **Tese de movimento:** as coisas encaixam com energia, como num menu de jogo 16-bit. Decidido, com sobra no encaixe.
  (Mais forte a pedido do responsável em 2026-12-19: D-12 da fase 6.)
- **Momentos autorais (dois):** o sorteio entra em campo (jogadores pousam nas vagas em onda; só no sorteio novo) e a revelação do MVP (a coroa pixel pousa na foto, confetes caem ~2 s e param, alguns ficam parados em volta da foto; a cada vez que o cartão aparece).
- **Anima:** troca de página (só conteúdo), entrada do login e do convite em cascata, listas em onda, toque e hover,
  escolha marcada (aba, presença), painel do jogador, campinho se desenhando ao abrir, jogador escalado encaixando com
  anel, cursor do selecionado, avisos e confirmações, placa do login, cartão do MVP e histórico de MVPs (em onda).
- **Não anima:** topo e barra de baixo, digitação, vagas do campinho editável na abertura (remontam a cada toque),
  nada em ação de teclado repetida.
- **Reduzido:** sem deslocamento nem escala; conteúdo de primeira; confetes só parados.

- **Fase 6.1 (2026-12-20):** mesma linguagem da home do lupa-vagas em todas as telas: letreiro nos títulos, placar dos `.stat`, entrada ao rolar (só com suporte), ficha em cascata, `<details>`, aviso de instalar, 404/erro/bloqueado em cascata. Sem blur e sem animar altura (o lupa faz; aqui o mundo é plano).

- **Fase 10 (álbum do time):** `/times/[id]/fotos`, modo Operate. Anima: miniaturas em onda (`.album`) e o item aberto subindo como o painel do jogador. Não anima: barra de progresso, troca entre itens por botão, envio em andamento. Reduzido: só o fade do item aberto.

## Instagram (fase 11)
Em `/times/[id]/fotos`: cartão da conta, publicar e a lista de publicações, entre o envio e o álbum. Superfície de tarefa: sem movimento novo (a grade usa a onda do `.album`); publicar não comemora.
