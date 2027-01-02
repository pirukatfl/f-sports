# Fase 20: visual da página inicial no app — contexto

**Pedido (2027-01-02):** "agora que a tela inicial foi toda remodelada, o restante do app precisa seguir os mesmo padrões!"

## Decisões
- D-01 Só visual: nenhuma tela muda o que faz. Sem migration.
- D-02 O padrão vem de `.section`, `.card` e `.frame` no `globals.css`, para valer em tela nova sem classe extra.
- D-03 Título de tela em `.section.hero`.
- D-04 Entrada (login, convite, `/j`, senha) usa a imagem parada de `public/inicio/`; `three` segue só em `/` e nas quadras.
- D-05 No login, o campinho vazio e os quatro textos soltos em volta dele saíram; os três resumos viraram cartões.
- D-06 `/quadra` (modo escuro), imagens geradas (cartão, cartaz, prévias de link) e a tela offline ficam como estão.
