# Fase 6: Movimento em todo o app — Contexto

> Pedido do responsável em 2026-12-19: "precisamos utilizar a skill impeccable e a skill que foi utilizada no projeto
> lupa vagas para animar toda a aplicação".
>
> Mesmo caminho da fase 52 do lupa-vagas (`52-experiencia-premium`): skill **impeccable** (`animate`, `craft-floor`,
> `audit`) + skills de movimento do Emil Kowalski (`animate`, `choreograph`, `gestures`, `review-animations`),
> copiadas do lupa-vagas para `.claude/skills/` (mesmo commit, registro em `skills-lock.json`).

**Requisitos:** MOV-01 a MOV-06.
**Depende de:** 5 (PWA e produção).
**Modo da superfície (impeccable):** *Operate* em quase tudo (elenco, escalação, jogo, sorteio, perfil, admin);
a entrada (`/login`) e o convite são a única porta de entrada e ganham um pouco mais. Esta fase **não cria identidade
nova**: o mundo é o "f-sport Tactical Spec" (`docs/DESIGN.md`): plano, sem sombra, gradiente ou blur, ficha técnica +
jogo de futebol 16-bit.

## Tese de movimento

O app é um menu de jogo de futebol 16-bit: as coisas **encaixam**, não flutuam. Movimento curto, decidido e
mecânico; nada de sombra crescendo, brilho ou mola em painel.

- **Momento autoral (um só):** o **sorteio entra em campo**. Ao sortear, os jogadores pousam nas vagas do campinho em
  onda, do gol para o ataque, Time A e Time B juntos, como a escalação antes da partida num jogo de 16-bit.
  Raro (uma vez por semana), por isso pode durar 500–800 ms no total.
- **Continuidade:** troca de página só no conteúdo (topo e barra de baixo parados); painel do jogador (bottom sheet)
  sobe da borda; confirmação inline e avisos aparecem a partir de onde nascem.
- **Retorno:** toque em botão, vaga do campinho e polegar da nota; jogador que acabou de ser escalado "encaixa" na vaga;
  o cursor 16-bit do jogador selecionado pisca em degraus, como seta de menu de jogo.
- **Orçamento:** só `transform` (inclusive `translate`/`scale` individuais), `opacity` e `clip-path`. Nenhuma
  biblioteca nova (regra "Economia" do CLAUDE.md). Nada roda em ciclo fora do cursor selecionado e do esqueleto.

## Decisões

- **D-01 Kit único em `globals.css`** (bloco "Movimento"): tokens `--ease-out`, `--ease-drawer`, `--ease-snap`,
  `--d-press` (120 ms), `--d-state` (200 ms), `--d-overlay` (280 ms), `--d-moment` (420 ms); classes e regras
  compartilhadas. Nenhuma curva ou duração solta fora dos tokens.
- **D-02 Tudo dentro de `@media (prefers-reduced-motion: no-preference)`.** Conteúdo nasce visível; a animação só
  parte de um "antes". Em `reduce` fica só o que é cor/opacidade curta (a regra global que zera `transition` continua).
- **D-03 Página:** `main`/`.workspace` da `.frame` entram com opacidade + 4 px (200 ms). Topbar e barra de baixo não
  animam. Trocar de aba por `?ver=` não reanima (o React reaproveita o DOM).
- **D-04 Retorno de toque:** `.btn:active` e `.spot` (vaga clicável) com `scale` 0.97/0.94 em 120 ms; polegar da nota
  cresce enquanto é arrastado. `:hover` com movimento só em `(hover: hover) and (pointer: fine)`.
- **D-05 Painel (`.picker`):** no celular sobe de `translateY(100%)` em 280 ms com `--ease-drawer`; no desktop (faixa
  fixa) só aparece (opacidade 200 ms). Sem animação de saída (fecha na hora: saída mais rápida que entrada).
- **D-06 Escalação:** vaga que recebe jogador (`.spot.saving`) encaixa (`scale` 0.8 → 1 com `--ease-snap`, 200 ms);
  fantasma do arraste levemente maior (`scale` 1.08, sem sombra); cursor 16-bit do selecionado sobe/desce 2 px em
  `steps(1)` a cada 400 ms. Sem stagger no campinho do dia a dia (abre dezenas de vezes por dia).
- **D-07 Sorteio (momento autoral):** `DrawPitch` recebe `enter` (um número que muda a cada "Sortear"); o campinho
  remonta e cada jogador entra com `--i` (ordem da vaga, teto de 10 passos de 28 ms) de `scale(0.6)` e 10 px acima
  até o lugar, 420 ms `--ease-out`. Só no sorteio novo: abrir a página ou ajustar por arraste não reanima.
  Os cartões de texto dos times (`DrawTeams`) entram juntos, 1 batida depois (sem stagger por linha).
- **D-08 Estados:** toasts com `--ease-out` e `--d-state`; confirmação inline (`ConfirmInline`) e alertas aparecem com
  opacidade + 4 px; esqueleto (`.bone`) continua como está, com token.
- **D-09 Entrada (`/login`):** a placa com o campinho entra uma vez com as vagas vazias aparecendo em onda (mesma
  receita do sorteio, só opacidade + escala, sem jogador inventado).
- **D-10 Regra permanente:** `CLAUDE.md` e `AGENTS.md` ganham "Movimento em toda tela"; `docs/DESIGN.md` troca
  "Movimento mínimo" pela seção Movimento; brief em `.impeccable/surfaces/app.md`.
- **D-11 Guarda automática:** `tests/motion-css.test.mjs` confere que todo `animation:` de classe está dentro de
  `prefers-reduced-motion: no-preference` (ou é `none`), que não há `transition: all`, `ease-in` puro nem
  `cubic-bezier(` fora dos tokens, e que nada anima `width`/`height`/`top`/`left`.

- **D-12 Mais forte (2026-12-19, pedido do responsável: "preciso de animações mais chamativas", escolha "Tudo + listas"):**
  durações sobem um degrau (`--d-state` 240, `--d-overlay` 340, `--d-moment` 560 ms) e entra `--d-stagger` 40 ms.
  Toque encolhe mais e volta com `--ease-snap`; `:hover` sobe 2 px só com mouse. Listas (`.list`, tabela, `.todo`,
  `.teams`) entram em onda (teto de 10 passos); rostos e banco pulam. Login e convite em cascata (`.cascade`). Aba atual
  e presença respondida pulam. Campinho se desenha ao abrir (`clip-path`); só leitura com jogadores em onda; no editável
  não (as vagas remontam a cada toque). Jogador escalado encaixa com anel. Sorteio: jogadores caem de 40 px com sobra,
  onda de ~1 s. Toast cai 24 px com sobra. Continua plano: sem sombra, brilho ou blur.
- **D-13 Campinho em pé no celular (2026-12-19):** até 639 px o campinho fica em pé, o próprio gol embaixo atacando para
  cima; dois times, A embaixo e B em cima, sem rolagem lateral. `Pitch` passa `--x`/`--y`; o CSS troca os eixos e
  redesenha cada traço girado. No celular o campinho se desenha de baixo para cima.

## Fora desta fase
- View Transitions do React/Next (experimental). Animação de saída de toast e de painel (exigiria estado de saída).
