# Fase 18: página inicial em 3D — contexto

**Pedido (2026-12-31):** buscar skills de design e de 3D e refazer a página que explica o app, mais atrativa.

## Skills
- Já no projeto, as mesmas da home do lupa-vagas: `impeccable` e as de movimento do Emil Kowalski.
- Nova, do lupa-vagas: `break-ui` (conferir a tela com conteúdo e tamanhos ruins).
- Nova, 3D: `cloudai-x/threejs-skills` (MIT, three r188), só as 6 que servem a uma página web: fundamentals, geometry,
  materials, lighting, animation, performance. Fora: WebXR, áudio, física, exportadores, pós-processamento, React Three Fiber.
- Avaliada e recusada: `freshtechbro/claudedesignskills` (22 skills longas; empurra GSAP, Framer Motion, Spline, Babylon,
  que a regra "nenhuma biblioteca de animação" não deixa entrar).

## Decisões
- D-01 Uma cena só: uma quadra de futsal em miniatura, com jogadores de blocos (arte própria, eco do 16-bit). A rolagem
  conta a pelada: turma → link → respostas → sorteio → MVP. A cena é a explicação, não enfeite.
- D-02 `three` entra como dependência, carregado só em `/`, depois da página pronta. Sem React Three Fiber e sem lib de animação.
- D-03 Tudo que se lê é HTML do servidor. Sem WebGL, com economia de dados ou antes de carregar, fica a imagem da própria cena.
- D-04 Interação de verdade: "Sortear de novo" troca os times na cena.
- D-05 Movimento reduzido: a cena pula de um passo ao outro, sem deslizar. Parada 5 s sem rolar, a cena para de desenhar.
- D-06 Plano como o resto do app: cor chapada por face, sem sombra projetada, brilho ou névoa. Fundo `--info-container`.
- D-07 Celular: cena fixa em cima, texto passa embaixo. Computador: cena na tela toda, texto à esquerda.
- D-08 Sem `/admin`: a página não tem dado do banco.
- D-09 `/` com login continua indo para `/times?auto=1`.
