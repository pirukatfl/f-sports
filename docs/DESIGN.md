# Design system — f-sport Tactical Spec

Fonte: protótipos do Stitch em `docs/design/` (`f_sport_design_system.md` + telas em `prototipos/*.html`).
Os protótipos usam Tailwind via CDN só para desenho; no app tudo vive em CSS puro em `src/app/globals.css`.

## Princípios
- Modo claro, plano: sem sombras, gradientes ou blur. Hierarquia por tom de superfície e bordas de 1px.
- Visual de ficha técnica impressa + lista de elenco de jogo de futebol 16-bit (inspiração, arte própria).
- Movimento que encaixa, como num menu de jogo 16-bit: curto e decidido, sem sombra ou brilho (seção Movimento).

## Tokens (variáveis CSS)
| Grupo | Variáveis |
|---|---|
| Acento | `--accent #007A52`, `--on-accent`, `--accent-container #D1FAE5` |
| Tinta | `--primary #0F172A` (títulos, contornos fortes, item ativo) |
| Superfícies | `--surface #F6F8FB`, `--surface-lowest #FFF`, `--surface-low #EDF2F7`, `--surface-container #E2E8F0` |
| Texto | `--on-surface #0F172A`, `--on-surface-variant #475569`, `--outline #64748B`, `--outline-variant #CBD5E1` |
| Campinho/times | `--pitch #0F6B3E`, `--pitch-line #A7F3D0` (verde do campo; cada quadra troca os dois, ver Quadras), `--pitch-ring` (anel dos jogadores), `--team-home #DC2626`, `--team-away #1D4ED8` |
| Estado | `--success #047857` / `--success-container #D1FAE5`, `--error #DC2626` / `--error-container #FEF2F2` / `--on-error-container #B91C1C`, `--warning #D97706` / `--warning-container #FEF3C7` / `--on-warning-container #92400E`, `--info #1D4ED8` / `--info-container #DBEAFE` |
| Espaço | `--gx 4` `--gs 8` `--gm 16` `--gl 24` `--gxl 32` `--section 48` (px) |
| Cantos | `--r-sm 6` `--r 10` `--r-md 12` `--r-lg 16` `--r-xl 24` (px) |

## Tipografia
- **Archivo** (`--font-display`): `.display` (30→44px), `.headline` (28px), `.headline-md` (22px).
- **Geist Mono** (`--font-mono`): corpo 14px, `.small` 12px, `.label` 11px caixa alta, `.label-lg` 13px caixa alta.
- Números sempre com `.num` (tabular-nums). Notas inteiras de 40 a 99 (`84`); médias arredondadas para inteiro; sem nota: `-`.

## Layout
- `.frame` (máx. 1280px, bordas laterais) · `.frame.narrow` (480px, telas de fluxo único como convite).
- `.topbar`: 5 células no desktop (`.wide` some no mobile), item atual com `aria-current="page"`.
- `.workspace` 9:3 (padrão), `.w-8-4`, `.w-5-7`; filhos `.main` (área principal) e `.rail` (trilho lateral).
- `.section` (+ `.strong`, `.tinted`, `.roomy`), `.stack`, `.stack-xs`, `.row`, `.between`.

## Componentes CSS
- Botões: `.btn` (secundário), `.btn-accent` (CTA), `.btn-dark`, `.btn-white` (Google), `.btn-sm`, `.btn-block`.
- Campos: `.field > span + .input` (sublinhado), `.input.boxed` (caixa, ex.: link de convite), `.divider`.
- `.tabs` (segmentado, `aria-selected`), `.tag` (`-outline`, `-dark`, `-soft`, `-home`).
- `.card` (+ `.strong`), `.list` (lista com divisórias), `.spec` (ficha chave/valor), `.avatar` (+ `.sm`).
- `.table-wrap > .table` (elenco: `.r`, `.score`, `tr.me`, `tr.sep`).
- `.pitch` com os traços do desenho (`.line.mid/.circle/.box.l/.box.r`, `.goal`, `.net`, `.atk`, `.key`, `.arc`, `.hoop`, `.six`, `.nine`) e `.spot > .dot + .name` (componente `Pitch`). Traços por desenho em `src/lib/courts.ts`; cor e traço em `.pitch.<desenho>` no CSS.

## Quadras (`sports.shape`)
Oito desenhos, só CSS: a classe do `.pitch` é a chave. `--pitch-line` (traços e texto das vagas vazias) e `--pitch-ring` (anel dos jogadores) passam de 4,5:1 sobre `--pitch`; nas quadras claras tinta e branco trocam de lugar (nome, foco, seleção).
| Chave | Nome no /admin | `--pitch` | `--pitch-line` | Traços |
|---|---|---|---|---|
| `quadra` | Quadra de futsal | `#17306B` | `#DBEAFE` | meio, círculo, áreas em D |
| `campo` | Campo de futebol | `#0F6B3E` | `#A7F3D0` | meio, círculo, áreas, gols |
| `society` | Campo society | `#5FCF7B` | `#0B3D22` | meio, círculo, áreas |
| `volei` | Quadra de vôlei | `#C4531A` | `#FFFFFF` | rede, linhas de ataque |
| `areia` | Quadra de areia (vôlei) | `#ECD49B` | `#4A3210` | rede |
| `basquete` | Quadra de basquete | `#C68642` | `#2E1A08` | meio, círculo, garrafões, arcos de três, cestas |
| `handebol` | Quadra de handebol | `#0E7490` | `#FFFFFF` | meio, áreas de 6 m, linhas de 9 m, gols |
| `futebol_areia` | Campo de areia (futebol) | `#ECD49B` | `#4A3210` | meio, gols |
- Esportes de rede: com um time o campinho é a metade dele (rede na borda direita); com dois a rede fica no meio.
- Valor desconhecido vira `quadra`; o tamanho de vagas e nomes não muda com o desenho.

## Voz
- Direto, esportivo, brasileiro. Sentence case em títulos; CAIXA ALTA só em rótulos mono.
- Termos fixos: **Time**, **Pelada**, **Autoavaliação**, **Média do time**, **Campinho**.
- Botões com verbo: "Entrar com Google", "Criar time", "Copiar link de convite", "Enviar avaliação".

## Telas
| Protótipo | Rota | Status |
|---|---|---|
| 01 Login e cadastro | `/login` | aplicado |
| 02 / 02b Campinho e elenco | `/times/[id]` | aplicado (um time, 5 titulares) |
| 04 Meus times e convites | `/times` + trilho do time | aplicado (sem busca de usuários e permissões) |
| 06 Aceitar convite | `/convite/[token]` | aplicado |
| 03 Meu perfil e autoavaliação | — | a fazer (usar `.field`, `.card`, sliders) |
| 05 Avaliar colegas | — | a fazer |
| Barra inferior mobile (Campinho/Times/Avaliar/Perfil) | — | entra junto com Perfil e Avaliar |

## Mensagens

- Resultado de uma ação é **toast** (`ToastProvider`/`useToast` em `src/components/Toaster.tsx`; `Flash` para `?ok=`/`?erro=`): verde `success` (feito), vermelho `error` (servidor ou rede falhou), amarelo `warning` (conferência barrou, fez só em parte ou pede atenção), azul `info` (neutro, nada salvo ainda).
- `.alert` / `.alert.warn` ficam só no que é permanente: erro de um campo, falha de carregamento e aviso de estado.

## Movimento (fase 6)
Bloco "Movimento" no fim de `src/app/globals.css`; decisões em `.planning/phases/06-movimento/06-CONTEXT.md`.
Feito com a skill impeccable (`animate`) e as skills do Emil Kowalski (`animate`, `choreograph`, `review-animations`).

| Token | Valor | Uso |
|---|---|---|
| `--ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | entradas e retorno (padrão) |
| `--ease-drawer` | `cubic-bezier(0.32, 0.72, 0, 1)` | painel que sobe da borda |
| `--ease-snap` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | encaixe curto do jogador na vaga; nunca em painel |
| `--d-press` / `--d-state` / `--d-overlay` / `--d-moment` | 120 / 200 / 280 / 420 ms | toque / estado e página / painel / cada jogador no sorteio |

| O quê | Como |
|---|---|
| Troca de página | `.frame > main`: opacidade + 4 px, 200 ms. Topo e barra de baixo parados |
| Toque | `.btn:active` escala 0.97; vaga do campinho 0.94; polegar da nota 1.2 |
| Painel do jogador (`.picker`) | sobe da borda no celular (280 ms); no desktop só aparece. Fecha na hora |
| Escalação | jogador recém-posto (`.spot.saving`) encaixa; cursor 16-bit do selecionado pisca em degraus |
| Sorteio (momento autoral) | `Pitch enter` + `--i`: jogadores pousam do gol para o ataque, Time A e B juntos (até ~700 ms). Só no sorteio novo |
| Login | vagas da placa aparecem em onda, uma vez |
| Avisos | toast desce 8 px; `ConfirmInline` (`.confirm`) e alerta em região `aria-live` aparecem com a página |

Regras: tudo dentro de `prefers-reduced-motion: no-preference` (em `reduce`, toast e painel só aparecem); conteúdo nasce
visível; só `transform`/`translate`/`scale`/`opacity`/`clip-path`; sem stagger em lista do dia a dia; nenhuma
biblioteca. Guarda: `tests/motion-css.test.mjs`.
