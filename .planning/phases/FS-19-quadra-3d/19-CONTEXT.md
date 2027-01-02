# Fase 19: quadra e bonecos 3D no app — contexto

**Pedido (2026-12-31):** levar a maquete da página inicial (quadra + bonecos de blocos) às quadras do app, avisar que a
foto do perfil deve ser do rosto (ela vira a cabeça do boneco) e mostrar uma prévia do boneco ao trocar a foto.

## Decisões
- D-01 `Pitch` só de leitura (escalação do time, sorteio, sorteio rápido) ganha a cena 3D por cima; o campinho de CSS
  segue no HTML do servidor como reserva (sem WebGL, economia de dados, antes de carregar) e some só com a cena pronta.
  Campinho editável (toque/arraste) e prévia do admin continuam em CSS: a edição depende dos botões da vaga.
- D-02 Os 8 desenhos de `lib/courts.ts` têm cor e traços em `lib/scene/pitch-layout.ts` (puro, testado); `lib/scene/pitch3d.ts`
  desenha. Em tela de retrato a câmera fica atrás do gol, como o campinho em pé do celular.
- D-03 Bonecos encaram a câmera; cabeça grande com a foto do perfil na face da frente. Sem foto (ou se ela não carregar,
  por exemplo sem CORS), rosto desenhado. Nomes e número ficam em HTML sobre a cena.
- D-04 `/perfil` e `/admin/usuarios/[id]` (`PhotoControls`): aviso fixo "use uma foto do seu rosto, de frente" e prévia do
  boneco (`HeadPreview`). Foto nova só é enviada depois de "Usar esta foto".
