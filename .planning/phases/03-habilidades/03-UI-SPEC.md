---
phase: "3"
slug: "habilidades"
status: approved
reviewed_at: "2026-12-11"
shadcn_initialized: false
preset: none
created: "2026-12-11"
---

# Phase 3 — UI Design Contract

> Contrato visual e de interação da fase 3 (Habilidades). Gerado pelo gsd-ui-researcher, a ser verificado pelo gsd-ui-checker.
> Fontes, em ordem de precedência: `03-CONTEXT.md` (D-00 a D-09) > nota de escopo do coordenador (habilidades vêm do esporte do time) > `docs/DESIGN.md` > `02-UI-SPEC.md` e `01-UI-SPEC.md` (aprovados) > protótipos `03` e `05` > `src/app/globals.css`.
> Itens marcados **(Claude's choice)** não tinham resposta nas fontes. O usuário não estava disponível nesta rodada; a escolha seguiu o CONTEXT, o DESIGN.md e os contratos das fases 1 e 2, e pode ser revista.

---

## Escopo de dados que muda o layout (nota do coordenador)

- **As habilidades vêm do esporte do time.** Hoje só existe futsal (7 habilidades: Chute, Passe, Drible, Marcação, Velocidade, Físico, Goleiro), mas outros esportes entram depois. **Nenhum layout pode depender de 7 itens nem de rótulos fixos.** Toda lista de notas, toda ficha e todo cálculo de média recebe a lista de habilidades do esporte do time (ordem e nome vindos do banco) e precisa funcionar de **4 a 12 itens** sem mudança de CSS.
- **Rótulo curto (CHU, PAS…):** só aparece se o dado trouxer um código curto para a habilidade. Se não trouxer, a linha mostra só o nome. O layout nunca reserva largura fixa para o código **(Claude's choice)**. Nada de tabela de rótulos curtos no código da UI.
- **Autoavaliação por esporte:** em `/perfil`, a autoavaliação é agrupada por esporte e mostra **só os esportes em que o usuário joga** (os esportes dos times dele). Hoje isso dá um único grupo, "Futsal". Cada grupo tem o próprio formulário e o próprio botão de salvar.
- **Nota geral** (elenco, ficha, "Média por time", "Sua nota") = média inteira das habilidades **do esporte daquele time** (D-02). Sem votos: `-`.

---

## Design System

| Property | Value |
|----------|-------|
| Tool | none. O projeto proíbe Tailwind, UI kit e dependências novas (CLAUDE.md). O gate do shadcn não se aplica. |
| Preset | não se aplica |
| Component library | none. CSS puro em `src/app/globals.css` e componentes próprios em `src/components/`. |
| Icon library | none. Nenhum ícone novo. O item "Avaliar" da barra inferior já tem o ícone próprio `RateIcon` (SVG inline, traço `currentColor` 1.5px, viewBox 24, 20px). |
| Font | Archivo (`--font-display`) e Geist Mono (`--font-mono`), via `next/font`. Nada muda. |

### Ativos existentes a reutilizar (não é inventário de UI kit)

Com `Tool: none`, a seção `## Component Inventory` fica de fora, como manda o template. Os ativos abaixo são o design system local que a fase **deve** reutilizar antes de criar algo novo.

Enumerado por `grep -oE '^\.[a-z][a-z0-9-]*' src/app/globals.css | sort -u | wc -l` (55 classes raiz) e por `ls src/components/*.tsx | wc -l` (10 componentes) — design system local, sem pacote (não há versão a resolver) — 2026-12-11.

Lista **não exaustiva** de ativos conhecidos, não uma allowlist fechada. O executor pode usar qualquer outra classe ou componente que já exista em `globals.css` e `src/components/`.

| Ativo | Onde | Uso nesta fase |
|-------|------|----------------|
| `.frame`, `.workspace` (+ `.w-5-7`), `.main`, `.rail`, `.section` (`.strong`, `.tinted`, `.roomy`), `.stack`, `.stack-xs`, `.row`, `.between`, `.grow` | globals.css | Estrutura de `/perfil`, `/avaliar` e da ficha |
| `.list` (+ `a[aria-current='page']`) | globals.css | Lista de colegas em `/avaliar`; lista "Média por time" em `/perfil` |
| `.table-wrap > .table`, `.r`, `.score`, `tr.me`, `tr.sel` | globals.css | Elenco (nota geral inteira) e tabela da ficha |
| `.picker` (+ `h2`) | globals.css (fase 2) | Painel da ficha para membro (mesmo padrão do painel de escalação) |
| `.btn`, `.btn-sm`, `.btn-accent`, `.btn-block`, `.btn:disabled`, `.btn:focus-visible`, `.btn[aria-pressed='true']` | globals.css | CTAs, "Fechar", "Voltar aos colegas", links de ação da ficha |
| `.pick` | globals.css (fase 2) | Linha do elenco selecionável, agora também para membro |
| `.alert`, `.alert.ok` | globals.css | Erros e sucessos |
| `.tag`, `.tag-soft`, `.tag-outline` | globals.css | Posição na lista de colegas, selo "Dono" |
| `.label`, `.muted`, `.accent`, `.num`, `.headline`, `.headline-md`, `.sr-only`, `.mobile-only` | globals.css | Tipografia |
| `Avatar`, `SubmitButton`, `TopBar`, `BottomNav`, `RosterPanel`, `LineupBoard`, `Pitch` | src/components, src/app/times/[id] | Reuso direto; `BottomNav`, `TopBar`, `RosterPanel` e `LineupBoard` recebem as mudanças descritas abaixo |

### Classes novas permitidas nesta fase (só estas)

| Classe | Finalidade |
|--------|-----------|
| `.skills` | Contêiner de uma lista de notas (é um `fieldset` resetado: `border: 1px solid var(--on-surface); border-radius: var(--r-md); padding: 0; margin: 0; min-width: 0`). Filhos `.skill` separados por `border-top: 1px solid var(--outline-variant)`. Funciona com qualquer número de filhos |
| `.skill` | Uma habilidade: `display: flex; flex-direction: column; gap: var(--gx); padding: var(--gs) var(--gm)` |
| `.skill-val` | Valor ao lado do nome: `.headline-md` + `.num`, `min-width: 2ch; text-align: right`. Em `.skill.unset`, cor `--outline` e texto `--` |
| `.range` | `input[type=range]` próprio (ver "Controle de nota") |
| `.skill.unset` | Estado "Não sei": thumb em `--outline`, valor `--` |
| `.check` | Rótulo de checkbox "Não sei": `display: inline-flex; align-items: center; gap: var(--gs); min-height: 44px; cursor: pointer`; o `input` tem `width: 20px; height: 20px; accent-color: var(--accent)` |
| `.stat` (+ `.stat.mine`) | Caixa de número: `display: flex; flex-direction: column; gap: var(--gx); padding: var(--gs) var(--gm); border: 1px solid var(--outline-variant); border-radius: var(--r-md); background: var(--surface-low)`. `.mine`: `border-color: var(--accent)`, rótulo e valor em `--accent` |
| `.ficha` | Corpo da ficha: coluna com gap de 16px no mobile; a partir de 1024px, grade `1fr 2fr` com gap de 24px (resumo à esquerda, tabela à direita) |
| `.desktop-only` | `display: none` abaixo de 1024px (par do `.mobile-only` existente) |
| `.btn[aria-current='page']` | Time atual no seletor de time de `/avaliar`: mesmo visual de `.btn[aria-pressed='true']` |
| `.list a[aria-current='page'] .accent`, `.list a[aria-current='page'] .muted` | Dentro do colega aberto (fundo `--primary`), textos secundários e "Pendente" passam a `--on-primary` |

---

## Spacing Scale

Só os tokens existentes de `globals.css`. Todos são múltiplos de 4.

| Token | Value | Usage nesta fase |
|-------|-------|------------------|
| `--gx` (xs) | 4px | Gap interno de `.skill` (cabeçalho → range → dica) e de `.stat` (rótulo → valor) |
| `--gs` (sm) | 8px | Padding vertical de `.skill` e `.stat`; gap entre checkbox e "Não sei"; gap entre as caixas `.stat`; gap entre os botões do seletor de time |
| `--gm` (md) | 16px | Padding horizontal de `.skill` e `.stat`; gap entre grupos dentro de uma seção; padding de `.section` no mobile; gap do `.ficha` no mobile |
| `--gl` (lg) | 24px | Gap entre colunas do `.ficha` a partir de 1024px; padding do `.picker` no desktop (herdado) |
| `--gxl` (xl) | 32px | Padding de `.section.roomy` a partir de 1024px (herdado) em `/perfil` e na coluna de notas de `/avaliar` |
| `--section` (2xl) | 48px | Não usado nesta fase |
| 3xl (64px) | não é token | Não usado nesta fase |

Exceções:
- **Alvos de toque:** o `.range` tem `height: 44px` (a faixa visível tem 4px, mas a área de toque é 44px); o `.check` tem `min-height: 44px`; linhas da lista de colegas e da "Média por time" têm `min-height: 44px` (padding 8px + avatar 28px); botões do seletor de time e "Voltar aos colegas" têm `min-height: 44px`.
- **Range:** faixa de 4px de altura, thumb de 20×20px. Contorno de foco 2px com `outline-offset: 2px` (igual às fases 1 e 2).
- **Painel da ficha no mobile:** usa as exceções do `.picker` da fase 2 sem mudança (`max-height: 70dvh`, `overflow-y: auto`, safe area, `.workspace:has(.picker)` com `padding-bottom: 70dvh`).

---

## Typography

Contrato da fase: **4 tamanhos (11, 14, 22, 28) e 2 pesos (400 e 500)**. Todos já existem como classes. O 22px (`.headline-md`) entra porque os números de nota são o ponto focal das telas novas (protótipos 03 e 05).

| Role | Size | Weight | Line Height | Classe | Onde nesta fase |
|------|------|--------|-------------|--------|-----------------|
| Label | 11px | 500 | 14px (1.27), caixa alta, tracking 0.8px | `.label` / `.tag` / `th` | Eyebrows, rótulo curto da habilidade (quando existir), rótulos das caixas `.stat`, "Pendente" / "Nota 82", posição na lista de colegas, cabeçalhos da tabela da ficha, nome do esporte no grupo de autoavaliação |
| Body | 14px | 400 | 21px (1.5) | corpo padrão (+ `.muted`) | "Não sei", dica "Autoavaliação: 81", textos de ajuda, alertas, nomes nas listas, linha de votos, status `aria-live` |
| Body forte | 14px | 500 | 21px (1.5) | corpo com `font-weight: 500` | Nome da habilidade em `.skill` (é o `<label>` do range); nome do time na "Média por time"; nome no `h2` do `.picker` (herdado) |
| Score | 22px | 500 | 28px (1.27), tracking -0.2px | `.headline-md` + `.num` | `.skill-val`, valores das caixas `.stat`, média na "Média por time", título de seção "Como você pontua seu próprio jogo" |
| Heading | 28px | 500 | 32px (1.14), tracking -0.4px | `.headline` | `h1` de `/avaliar` ("Escolha um colega"), `h2` com o nome do colega avaliado; `h1` de `/perfil` já existe |

**Herdados e sem alteração (fora do contrato da fase):** `.btn` e `.btn-sm` (13px/600 e 11px/500 caixa alta), `.label-lg` e `.score` (13px/600) e os `.small` (12px) que já existem no trilho de `/times/[id]`. A fase não cria texto novo em 12px, 13px ou 600 fora desses componentes; os valores da tabela da ficha reutilizam `.score`.

Regras:
- **Toda nota é inteira** (40 a 99), sempre com `.num`. Médias são arredondadas para inteiro na exibição (D-02). Sem nota: `-` em tabelas e no elenco; `--` no `.skill-val` (mesmo padrão do número de camisa).
- Números de camisa com 2 dígitos (`07`).
- Nome do colega no `h2` e nome do time quebram linha (`overflow-wrap: anywhere`); nome na lista de colegas trunca com reticências.
- Nome de habilidade nunca é truncado (quebra linha se preciso), pois a lista é variável e vem do banco.
- Texto no código em sentence case; caixa alta só via CSS.

---

## Color

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `--surface` #F6F8FB | Fundo das páginas |
| Secondary (30%) | `--surface-container` #E2E8F0 / `--surface-low` #EDF2F7 | Seção de cabeçalho `.tinted` de `/avaliar`, fundo de `.stat`, cabeçalho da tabela, hover das listas |
| Painel | `--surface-lowest` #FFFFFF | `.picker` da ficha (herdado da fase 2) |
| Ink | `--primary` #0F172A | Colega aberto na lista (`aria-current`), time atual no seletor, linha selecionada do elenco, faixa do range, borda de `.skills` |
| Accent (10%) | `--accent` #007A52 | Apenas os elementos listados abaixo |
| Destructive | `--error` #DC2626 | Só `.alert` de erro. A fase não cria ação destrutiva |
| Neutro desligado | `--outline` #64748B | Thumb e valor `--` no estado "Não sei" (contraste 4.8:1 sobre branco) |

Accent reservado para:
1. Os CTAs da fase (`.btn.btn-accent`): **"Salvar autoavaliação"** e **"Enviar avaliação"** / **"Atualizar avaliação"**.
2. O **thumb do `.range`** (preenchido `--accent`, borda 1px `--on-surface`) e o checkbox "Não sei" (`accent-color`).
3. A caixa **"Sua nota"** (`.stat.mine`) em `/avaliar`: borda, rótulo e valor.
4. O rótulo **"Pendente"** na lista de colegas (é o que falta fazer).
5. O valor **"Média do time"** em cada linha da "Média por time" de `/perfil` (igual ao trilho de `/times/[id]`).
6. Eyebrows `.label.accent` das seções novas: "02 // Autoavaliação", "03 // Média por time", "Avaliar // {time}", "Avaliando // …", "Ficha".
7. Contorno de foco por teclado fora do campinho (`outline: 2px solid var(--accent); outline-offset: 2px`) em `.range`, `.check input`, links da lista e botões.
8. Já existentes e sem mudança: ponto da marca, `.score.accent` da sua linha no elenco, "Média do time" no trilho, `.alert.ok`.

O acento **não** marca seleção nem item atual (colega aberto, time atual, linha selecionada): isso usa `--primary`, como no resto do app. O `.skill-val` fica em `--on-surface`, não em acento **(Claude's choice: com até 12 números grandes por tela, todos em acento passariam de 10%)**.

---

## Controle de nota (D-04) — `.skill` com `.range`

Componente cliente único, usado em `/perfil` e `/avaliar` (sugestão de nome: `SkillRatings`). Recebe a lista de habilidades do esporte, os valores atuais (ou ausência) e, opcionalmente, a dica por habilidade. Renderiza um `fieldset.skills` com um `.skill` por item, na ordem do banco.

Estrutura de cada `.skill`:

```
.skill (ou .skill.unset)
  .row.between (flex-wrap: nowrap)
    label[for=range-id]  -> [span.label.muted código curto, se existir] + nome (14px/500)
    .row
      output.skill-val (22px)          -> "82" ou "--"
      label.check -> input[type=checkbox] + "Não sei" + span.sr-only " ({nome da habilidade})"
  input.range[type=range][min=40][max=99][step=1]
  p.muted (só em /avaliar)            -> "Autoavaliação: 81" ou "Sem autoavaliação"
```

Comportamento:
- **Valor inicial:** a nota salva. Sem nota salva, o `.skill` começa em **"Não sei" marcado**, o range fica em **70** e o valor mostra `--` **(Claude's choice: 70 é o meio da escala; começar em "Não sei" evita mandar nota que o usuário não escolheu)**.
- **Mover o range** (toque, arraste ou teclado) desmarca "Não sei" na hora e mostra o número. O range **nunca** fica `disabled`: no estado "Não sei" ele só fica com o thumb em `--outline`. Assim, no celular, dar nota a uma habilidade pendente é um gesto só. Tocar no próprio thumb (sem mudar o valor) ou apertar Espaço/Enter no range em "Não sei" também dá a nota da posição atual (review IN-07).
- **Marcar "Não sei"** mostra `--` e faz o envio ignorar aquela habilidade. Desmarcar volta a mostrar o valor atual do range.
- **Envio:** nada salva ao arrastar. Só o botão do formulário envia (D-04). Habilidade com nota vai como `s.{key}`. "Não sei" sobre uma nota que o formulário mostrou (ou numa habilidade mexida no formulário) vai como `c.{key}` e apaga a linha (D-03). Habilidade sem nenhum dos dois campos fica **inalterada** no banco: um formulário montado de uma leitura antiga nunca apaga notas que não mostrou (review CR-01). Se a leitura das notas falha, a página não monta o formulário (cai no `error.tsx`).
- **Visual do `.range`:** `appearance: none; width: 100%; height: 44px; background: transparent; cursor: pointer`. Faixa (`::-webkit-slider-runnable-track`, `::-moz-range-track`): 4px de altura, fundo `--on-surface`, `border-radius: 2px`. Thumb (`::-webkit-slider-thumb`, `::-moz-range-thumb`): 20×20px, círculo, fundo `--accent`, borda 1px `--on-surface` (no webkit, `margin-top: -8px` para centralizar). Sem trilha preenchida, sem sombra **(Claude's choice: o número ao lado já mostra o valor; plano como o DESIGN.md pede)**. `.skill.unset .range` muda o thumb para `--outline`. Transição só de cor, 100ms (`--t-state`).
- **Foco:** `.range:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`; checkbox idem.
- **Pendente (salvando):** o `fieldset` inteiro fica `disabled` (opacidade 0.5, `cursor: progress`) enquanto a Server Action roda.
- **Erro:** os valores e os "Não sei" ficam como o usuário deixou (o formulário não é recarregado do banco).
- **Editar depois de enviar:** mexer em qualquer range ou "Não sei" esconde o sucesso anterior (e o link "Avaliar {próximo}") e o aviso "Dê nota a pelo menos uma habilidade.", porque eles não valem mais para os valores na tela (review IN-06). Erro do servidor continua visível até o próximo envio.
- **Qualquer quantidade:** de 4 a 12 habilidades, o mesmo componente, sem colunas fixas e sem altura fixa. Uma coluna sempre, em qualquer largura **(Claude's choice: lista longa e variável fica mais fácil de varrer em coluna única, na mesma ordem da ficha)**.

Acessibilidade do controle:
- O `<label for>` com o nome da habilidade é o nome acessível do range.
- `aria-valuetext`: o número (`"82"`) ou `"Sem nota"` quando "Não sei" está marcado.
- Teclado nativo: setas ±1, Page Up/Down ±10, Home = 40, End = 99.
- O checkbox tem nome "Não sei ({habilidade})" via `.sr-only`, para os vários "Não sei" não ficarem iguais para o leitor de tela.
- O `output.skill-val` tem `aria-hidden="true"` (o valor já é anunciado pelo range).

---

## Telas

### 1. Barra inferior e TopBar (D-06)

- **BottomNav:** o item "Avaliar" vira `Link` para `/avaliar` (some o "em breve" e o `aria-disabled`). Ganha `current: 'avaliar'` com `aria-current="page"`.
- **TopBar (desktop):** sem a barra inferior, `/avaliar` precisa de entrada no topo. A 4ª célula (hoje "Sair") vira o link **"Avaliar"** (`.wide.label-lg`, `aria-current="page"` em `/avaliar`), como no protótipo. O "Sair" passa para a célula do usuário em todas as larguras (o `form` `.mobile-only` atual perde a classe) **(Claude's choice)**.

### 2. `/perfil` — Autoavaliação por esporte (D-07, HAB-01)

Página continua em coluna única (`main.grow`), com as seções empilhadas e `max-width: 640px` no conteúdo, como a seção 01 de hoje. Ordem: identidade (existe) → **01 // Nome de exibição** (existe) → **02 // Autoavaliação** (nova, `id="autoavaliacao"`) → **03 // Média por time** (nova).

**Seção 02 — `section.section.roomy#autoavaliacao`:**
1. Cabeçalho: `.label.accent` "02 // Autoavaliação" + `h2.headline-md` "Como você pontua seu próprio jogo" + `p.muted` "Escala de 40 a 99. Quem usa o app pode ver estas notas; seus colegas as veem na sua ficha."
2. **Um grupo por esporte que o usuário joga**, na ordem alfabética do nome do esporte. Cada grupo é um `<form>` próprio (`.stack`):
   - Linha `.row.between`: `span.label` com o nome do esporte ("Futsal") + `.stat` "Sua nota geral" com a média inteira das notas que o usuário deu a si mesmo nesse esporte (`--` se nenhuma). Atualiza ao vivo enquanto ele arrasta.
   - `SkillRatings` com as habilidades do esporte (sem dica por linha).
   - Alertas do grupo (`.alert` / `.alert.ok`) logo acima do botão.
   - `SubmitButton` `.btn.btn-accent.btn-block`: **"Salvar autoavaliação"**, pendente **"Salvando…"**. Com 2 ou mais grupos, o texto vira **"Salvar autoavaliação de {esporte}"** para não haver dois botões iguais.
   - Hoje existe um grupo só (Futsal); o nome do esporte aparece mesmo assim, para o layout já ser o definitivo.
3. **Sem times** (nenhum esporte): no lugar dos grupos, o estado vazio da Copywriting ("Entre num time para se autoavaliar") com `a.btn` "Ir para Meus times".

**Seção 03 — `section.section.roomy`:**
1. `.label.accent` "03 // Média por time" + `p.muted` "Cada time calcula a sua média só com as notas dos colegas daquele time."
2. `ul.list`, uma linha por time (`a` para `/times/{id}`, `min-height: 44px`):
   - esquerda (`.stack-xs`, `min-width: 0`): nome do time (14px/500, quebra linha) + `span.muted` com a linha de votos ("Até 5 votos por habilidade", "Até 1 voto por habilidade", "Ninguém avaliou você ainda"; conta votos da habilidade mais votada, não pessoas: review WR-03);
   - direita (`.stack-xs`, alinhada à direita): `.label.muted` "Média do time" + valor `.headline-md.num.accent` (`-` sem votos).
3. Sem times: a seção não aparece (o estado vazio da seção 02 já orienta).

### 3. `/avaliar` (D-06, HAB-02, HAB-03)

Rota privada. Estado na URL: `/avaliar?time={teamId}&colega={userId}` **(Claude's choice: funciona sem JS, o botão voltar do celular fecha o colega e o link "Avaliar {nome}" da ficha leva direto)**. Time padrão: `time` da URL se for um time do usuário; senão o cookie `fs_last_team` se for um time do usuário; senão o primeiro time. `colega` inválido (de fora do time ou o próprio usuário) é ignorado e a página mostra só a lista. A página só lê o cookie, não grava.

Layout: `.workspace.w-5-7` (lista 5fr à esquerda, notas 7fr à direita a partir de 1024px).

| Largura | Sem `colega` | Com `colega` |
|---------|--------------|--------------|
| < 1024px | Só a coluna da lista | Só a coluna de notas, com "Voltar aos colegas" no topo |
| ≥ 1024px | Lista + coluna de notas com o estado "Escolha um colega" | Lista (colega aberto em `--primary`) + notas |

A coluna escondida recebe `.desktop-only`; o botão "Voltar aos colegas" é `.mobile-only`.

**Coluna da lista — `div.main`:**
1. `section.section.strong.tinted`: `.label.accent` "Avaliar // {nome do time}" + `h1.headline` "Escolha um colega".
2. **Seletor de time** (só com 2 ou mais times): `span.label.muted` "Time" + `.row` (gap 8px) de `a.btn.btn-sm` (`min-height: 44px`), um por time, link para `/avaliar?time={id}`; o atual tem `aria-current="page"`. Com 1 time, não aparece.
3. `section.section`: `ul.list` com os colegas (todos os membros menos o usuário). Ordem: **pendentes primeiro, depois avaliados; dentro de cada grupo, por nome** **(Claude's choice, como no protótipo 05)**. Cada linha é `a` para `/avaliar?time=…&colega=…`:
   - esquerda (`.row`, `flex-wrap: nowrap`, `min-width: 0`): `Avatar` 28px decorativo + `span.tag.tag-soft` com a posição (`---` sem posição) + `span.num.muted` com o número (`--` sem número) + nome (trunca com reticências);
   - direita: `span.label.accent` **"Pendente"** se o usuário não deu nenhuma nota a esse colega neste time, ou `span.label.muted.num` **"Nota 82"** (média inteira das notas que **o usuário** deu a ele);
   - colega aberto: `aria-current="page"` (fundo `--primary`, textos em `--on-primary`).

**Coluna de notas — `div` com seções:**

Sem colega (só desktop): `section.section.roomy` com o estado vazio "Escolha um colega" da Copywriting.

Com colega:
1. `section.section.strong.roomy` (cabeçalho):
   - `a.btn.btn-sm.mobile-only` "Voltar aos colegas" (para `/avaliar?time=…`), primeiro item;
   - `.label.accent` "Avaliando // nº 10 · ALA" (sem número: "sem número"; sem posição: "sem posição");
   - `h2.headline` com o nome completo (`tabIndex={-1}`, recebe o foco ao abrir pela lista);
   - `.row` (gap 8px) com três `.stat`: **"Autoavaliação"** (média inteira da autoavaliação do colega no esporte do time, `--` se não tem), **"Média time"** (nota geral do colega neste time, `-` sem votos) e **"Sua nota"** (`.stat.mine`, média inteira das notas que o usuário está dando, atualiza ao vivo, `--` se tudo está em "Não sei").
2. `section.section.roomy` (formulário, `<form>` com Server Action):
   - `SkillRatings` com as habilidades do esporte do time, valores = notas que o usuário já deu a esse colega, dica por linha = "Autoavaliação: NN" ou "Sem autoavaliação".
   - `p.muted`: "Sua avaliação entra na média de {primeiro nome} apenas neste time ({time})."
   - Alertas (`.alert` e `.alert.ok`, anunciados pelas regiões vivas `sr-only` sempre montadas; ver Acessibilidade).
   - `SubmitButton` `.btn.btn-accent.btn-block`: **"Enviar avaliação"** quando o usuário ainda não deu nota a ele; **"Atualizar avaliação"** quando já deu. Pendente: **"Enviando…"**.
3. **Depois de enviar com sucesso:** continua no mesmo colega, com `.alert.ok` "Avaliação de {primeiro nome} salva." e a lista já atualizada ("Nota NN"). Se ainda há pendentes no time, abaixo do alerta aparece `a.btn.btn-sm` **"Avaliar {primeiro nome do próximo pendente}"** **(Claude's choice: agiliza avaliar o time todo depois da pelada)**.

Regras do envio (HAB-03 vive no banco; a UI só mostra o resultado):
- Todas as habilidades em "Não sei" e nenhuma nota anterior: não envia nada e mostra o erro "Dê nota a pelo menos uma habilidade." (sem chamada ao banco).
- Todas em "Não sei" com notas anteriores: apaga as notas do usuário para esse colega; sucesso "Suas notas para {primeiro nome} foram apagadas." e a linha volta a "Pendente". Não há confirmação: é a escolha explícita de "Não sei" em cada linha **(Claude's choice)**.

### 4. Ficha do jogador no time (D-05, HAB-04, HAB-05)

**Conteúdo da ficha (`.ficha`, igual para dono e membro):**

1. **Resumo** (coluna esquerda no desktop): `.row` com dois `.stat`: **"Média do time"** (nota geral inteira, `-` sem votos) e **"Autoavaliação"** (média inteira da autoavaliação no esporte do time, `-` se não tem); abaixo, `p.muted` com os votos ("Até 5 votos por habilidade", "Até 1 voto por habilidade", "Ainda sem notas dos colegas"; o número é o da habilidade mais votada, não de pessoas: review WR-03); abaixo, a ação:
   - jogador ≠ usuário: `a.btn.btn-sm` **"Avaliar {primeiro nome}"** → `/avaliar?time={id}&colega={userId}`;
   - jogador = usuário: `a.btn.btn-sm` **"Editar autoavaliação"** → `/perfil#autoavaliacao`.
2. **Tabela** (coluna direita no desktop): `.table-wrap > .table` com uma linha por habilidade do esporte do time, na ordem do banco. Colunas:

   | Coluna | Cabeçalho | Conteúdo |
   |--------|-----------|----------|
   | 1 | Habilidade | `span.label.muted` código curto (se existir) + nome |
   | 2 (`.r`) | Auto | `.score` com a autoavaliação, ou `-` |
   | 3 (`.r`) | Time | `.score` com a média do time arredondada, ou `-` |
   | 4 (`.r`) | Votos | `.num.muted` com o número de colegas que deram nota naquela habilidade (`0` quando ninguém) |

   `caption.sr-only`: "Notas de {nome} por habilidade neste time ({time})". A tabela tem altura livre (4 a 12 linhas).

**Membro (D-05):** o elenco fica selecionável só para abrir a ficha.
- `RosterPanel` recebe `onSelect` também para o membro (`button.pick`, `aria-pressed`); o campinho do membro continua sem interação **(Claude's choice: D-05 fala do elenco)**.
- Abaixo do cabeçalho "02 // Lista de elenco": `p.muted` "Toque num jogador para ver a ficha."
- Selecionar abre um `.picker` (bottom sheet no mobile, faixa fixa no pé da coluna principal no desktop, igual à fase 2) com `role="region"` e `aria-label="Ficha de {nome}"`. Cabeçalho igual ao do painel de escalação: `Avatar` 28px + `.stack-xs` com `span.label.accent` **"Ficha"** e `h2` com o nome (`tabIndex={-1}`, recebe o foco) + `button.btn.btn-sm` "Fechar". Abaixo, `p.muted` "nº 10 · ALA" e o `.ficha`.
- Esc fecha; o foco volta para a linha que abriu. Tocar na mesma linha fecha; tocar noutra troca a ficha.

**Dono:** a ficha entra no `.picker` de escalação já existente (`LineupBoard`), **depois do `.picker-body` e antes de "Remover do time"**, separada por `border-top: 1px solid var(--outline-variant)` e 16px de padding acima, com `span.label.muted` "Ficha" no topo **(Claude's choice: ação destrutiva continua por último)**. O eyebrow do painel continua "Escalando".

**Nota geral inteira (D-02) em toda a página `/times/[id]`:**
- Coluna "Média" do elenco: inteiro (`84`), `-` sem votos.
- "Titulares · média {N}" acima do campinho: inteiro.
- "Média do time" no card "Sua ficha neste time" do trilho: inteiro.

---

## Pontos focais

| Tela / estado | Ponto focal | Como se garante |
|---------------|-------------|-----------------|
| `/perfil`, seção 02 | **Os números de cada habilidade** (`.skill-val`, 22px) | Maior texto repetido da seção; o thumb em acento é a única cor viva na lista |
| `/avaliar`, sem colega (mobile) | **O primeiro "Pendente"** da lista | Pendentes vêm primeiro, rótulo em acento |
| `/avaliar`, com colega | **A caixa "Sua nota"** e depois as linhas de nota | `.stat.mine` é a única caixa com borda de acento; o CTA verde fecha a tela |
| Ficha | **"Média do time"** | Primeira caixa do resumo, à esquerda/topo; a tabela vem depois |

---

## Copywriting Contract

Voz do DESIGN.md: direta, esportiva, pt-BR, sentence case. Termos fixos: **Autoavaliação**, **Média do time**, **Time**. Textos neutros quanto a gênero (review IN-10): nada de "dele"/"dela" nem "do {time}"; a autoavaliação do colega aparece como "Autoavaliação" e "Autoavaliação: NN", e o nome do time vai entre parênteses.

| Element | Copy |
|---------|------|
| Primary CTA (avaliar, primeira vez) | Enviar avaliação |
| Primary CTA (avaliar, já avaliou) | Atualizar avaliação |
| Primary CTA (avaliar, pendente) | Enviando… |
| Primary CTA (perfil) | Salvar autoavaliação (com 2+ esportes: Salvar autoavaliação de {esporte}) |
| Primary CTA (perfil, pendente) | Salvando… |
| Opção sem nota | Não sei |
| Valor sem nota | -- |
| Eyebrows | 02 // Autoavaliação · 03 // Média por time · Avaliar // {time} · Avaliando // nº {NN} · {POS} · Ficha |
| Título da autoavaliação | Como você pontua seu próprio jogo |
| Ajuda da autoavaliação | Escala de 40 a 99. Quem usa o app pode ver estas notas; seus colegas as veem na sua ficha. |
| Caixa no grupo do esporte | Sua nota geral |
| Ajuda da "Média por time" | Cada time calcula a sua média só com as notas dos colegas daquele time. |
| Votos na "Média por time" | Até {N} votos por habilidade / Até 1 voto por habilidade / Ninguém avaliou você ainda |
| Título de `/avaliar` | Escolha um colega |
| Rótulo do seletor de time | Time |
| Estado do colega na lista | Pendente / Nota {NN} |
| Voltar (mobile) | Voltar aos colegas |
| Caixas do colega | Autoavaliação · Média time · Sua nota |
| Dica por habilidade | Autoavaliação: {NN} / Sem autoavaliação |
| Escopo da nota | Sua avaliação entra na média de {primeiro nome} apenas neste time ({time}). |
| Próximo pendente | Avaliar {primeiro nome} |
| Dica do elenco (membro) | Toque num jogador para ver a ficha. |
| Caixas da ficha | Média do time · Autoavaliação |
| Votos na ficha (também no card "Sua ficha neste time", com ponto final) | Até {N} votos por habilidade / Até 1 voto por habilidade / Ainda sem notas dos colegas |
| Cabeçalhos da tabela da ficha | Habilidade · Auto · Time · Votos |
| Ações da ficha | Avaliar {primeiro nome} / Editar autoavaliação |
| Fechar a ficha | Fechar |
| Sucesso: autoavaliação | Autoavaliação salva. |
| Sucesso: autoavaliação só com "Não sei" sobre notas salvas | Notas da autoavaliação apagadas. |
| Sucesso: avaliação | Avaliação de {primeiro nome} salva. |
| Sucesso: notas apagadas | Suas notas para {primeiro nome} foram apagadas. |
| Empty state heading (`/avaliar` sem times) | Você ainda não está em nenhum time |
| Empty state body (`/avaliar` sem times) | Crie um time ou entre por um link de convite para avaliar os colegas. + botão **Ir para Meus times** |
| Empty state heading (time só com você) | Só você neste time por enquanto |
| Empty state body (time só com você) | Chame a pelada com o link de convite e volte para avaliar. + botão **Abrir o time** |
| Empty state heading (desktop, sem colega aberto) | Escolha um colega |
| Empty state body (desktop, sem colega aberto) | Toque num nome da lista para dar as notas. Você pode mudar depois. |
| Empty state (`/perfil`, sem times) | Entre num time para se autoavaliar. As habilidades dependem do esporte do time. + botão **Ir para Meus times** |
| Error: nota fora da faixa | As notas vão de 40 a 99. |
| Error: nada marcado (colegas e autoavaliação; checado no cliente e no servidor) | Dê nota a pelo menos uma habilidade. |
| Error: avaliar a si mesmo (RLS) | Você não pode avaliar a si mesmo. |
| Error: colega de fora do time (RLS) | Você só pode avaliar colegas dos seus times. |
| Error: sessão expirada (Server Action sem usuário) | Sua sessão expirou. Entre de novo. |
| Error: colega saiu do time | Esse jogador não está mais no time. A lista foi atualizada. |
| Error: falha ao enviar avaliação | Não foi possível enviar a avaliação. Verifique a conexão e tente de novo. |
| Error: falha ao salvar autoavaliação | Não foi possível salvar a autoavaliação. Tente de novo. |
| Error: salvo em parte (notas gravadas, "Não sei" não apagados; as duas escritas não são atômicas) | As notas foram salvas, mas as marcadas "Não sei" não foram apagadas. Envie de novo. |
| Destructive confirmation | Nenhuma ação destrutiva com confirmação nesta fase. Apagar as próprias notas de um colega só acontece marcando "Não sei" em todas as habilidades e enviando, e o resultado é anunciado ("Suas notas para {primeiro nome} foram apagadas."). |

Os erros de `/perfil` seguem o padrão de códigos fixos da página (`?erro=`/`?ok=` mapeados; o valor cru da URL nunca é renderizado) e aparecem dentro do grupo do esporte, não na seção 01.

---

## Acessibilidade e teclado

- **`/avaliar`:** ordem de foco: TopBar → seletor de time → lista de colegas → cabeçalho do colega → ranges e "Não sei" na ordem do banco → CTA. Ao abrir um colega pela lista, o foco vai para o `h2` com o nome. No mobile, com o colega aberto, a coluna da lista (e o `h1` visível) some; fica um `h1.sr-only.mobile-only` "Avaliar colegas · {time}" para a hierarquia de títulos começar no `h1` (review IN-10). No mobile, "Voltar aos colegas" é o primeiro foco da coluna. Enquanto envia, o CTA fica só com `aria-disabled` (nunca `disabled`, que jogaria o foco no `<body>`): o foco continua no botão, e o link "Avaliar {próximo}" fica logo antes dele (review WR-04). Vale também para a autoavaliação.
- **Lista de colegas:** links com nome acessível completo: "{nome}, {posição}, número {NN}: pendente" / "…: sua nota 82".
- **Ficha (membro):** mesmo modelo do painel da fase 2: `button.pick` com `aria-pressed`, foco no `h2` ao abrir, Esc fecha e devolve o foco, `role="region"` com `aria-label`.
- **Status:** `.stat.mine` "Sua nota" e "Sua nota geral" não são `aria-live` (mudariam a cada passo do range); sucesso em `.alert.ok`, erro em `.alert`. Os anúncios saem de dois `p.sr-only` sempre montados no formulário (`role="status"` + `aria-live="polite"` e `role="alert"`), dos quais só o texto muda (esvaziam durante o envio); os `.alert` visíveis repetem o texto com `aria-hidden="true"` (review IN-05: região viva inserida já com texto costuma não ser lida).
- **Desabilitado durante envio:** `fieldset disabled` nativo e `SubmitButton` `disabled`.
- Sem sombras, gradientes, blur ou fundo escurecido (DESIGN.md). `prefers-reduced-motion` já zera transições.

---

## UI Considerations

Considerações de estado resolvidas: 19 cobertas, 3 por backstop, 0 sem resolução.

| Category | Element(s) | Status | Resolution / Reason |
|----------|------------|--------|---------------------|
| zero-one-many | Lista de habilidades (perfil, avaliar, ficha) | ✅ covered | As três telas renderizam as habilidades do esporte do time vindas do banco, na ordem do banco, sem número fixo de linhas nem rótulo curto fixo no código |
| zero-one-many | Grupos de esporte em `/perfil` | ✅ covered | Um formulário por esporte em que o usuário joga; com 1 esporte o botão é "Salvar autoavaliação", com 2+ é "Salvar autoavaliação de {esporte}" |
| empty | `/perfil` sem times | ✅ covered | Sem times, a seção 02 mostra o estado vazio "Entre num time para se autoavaliar…" com "Ir para Meus times" e a seção 03 não aparece |
| empty | `/avaliar` sem times | ✅ covered | Mostra "Você ainda não está em nenhum time" com "Ir para Meus times" (Copywriting) |
| empty | Time só com o usuário | ✅ covered | Mostra "Só você neste time por enquanto" com "Abrir o time" |
| empty | Desktop sem colega aberto | ✅ covered | A coluna de notas mostra "Escolha um colega" e a ajuda |
| partial | Habilidade sem nota | ✅ covered | Sem nota salva, a linha começa em "Não sei" com `--` e range em 70; mover o range desmarca "Não sei"; "Não sei" sobre uma nota mostrada envia `c.{key}` e apaga a nota; habilidade sem nota e sem toque não é enviada (fica inalterada) |
| partial | Colega sem autoavaliação | ✅ covered | "Autoavaliação" mostra `--` e cada linha mostra "Sem autoavaliação" |
| partial | Jogador sem votos na ficha | ✅ covered | "Média do time" e a coluna Time mostram `-`, Votos mostra `0` e a linha de votos diz "Ainda sem notas dos colegas" |
| partial | Jogador sem número ou posição | ✅ covered | Eyebrow mostra "sem número"/"sem posição"; lista de colegas mostra `--` e `---` |
| zero-one-many | Linhas de votos | ✅ covered | 0 / 1 / N têm copy própria em "Média por time" e na ficha |
| populated | Lista de colegas | ✅ covered | Pendentes primeiro, depois avaliados, por nome; avaliados mostram "Nota NN" (média do que o usuário deu) |
| populated | Reavaliar | ✅ covered | Com notas já dadas, o formulário vem preenchido e o CTA diz "Atualizar avaliação" |
| populated | Nota geral inteira | ✅ covered | Elenco, média dos titulares, trilho, ficha e "Média por time" mostram inteiros (ex.: `84`) ou `-` sem votos |
| loading | Envio de notas | ✅ covered | Durante o envio, o `fieldset` fica desabilitado e o CTA mostra "Enviando…" / "Salvando…" |
| error | Falha ou rejeição ao salvar | ✅ covered | Erros aparecem em `.alert` acima do CTA e os valores ficam como o usuário deixou |
| error | Tudo em "Não sei" sem nota anterior | ✅ covered | Mostra "Dê nota a pelo menos uma habilidade." sem chamar o banco |
| error | URL com `colega` ou `time` inválido | ✅ covered | `colega` de fora do time ou o próprio usuário é ignorado (mostra a lista); `time` inválido cai no cookie ou no primeiro time |
| error | Colega removido enquanto aberto | ✅ covered | O envio mostra "Esse jogador não está mais no time. A lista foi atualizada." e a lista revalida |
| long-text | Nomes longos | ✅ covered | `h2` do colega e nome do time quebram linha; nome na lista de colegas trunca com reticências; nome de habilidade quebra linha e nunca trunca |
| overflow | 12 habilidades no `.picker` da ficha no mobile | 🧪 backstop | Em 360×740 com 12 linhas, o painel rola dentro de 70dvh e o "Fechar" continua alcançável no topo (teste visual) |
| overflow | `/avaliar` no mobile com colega aberto | 🧪 backstop | Em 360×740, a lista some, "Voltar aos colegas" é o primeiro item e o CTA fica acima da barra inferior (teste visual) |
| overflow | Range no iOS Safari e no Chrome Android | 🧪 backstop | O thumb de 20px em acento, a faixa de 4px e a área de toque de 44px aparecem iguais nos dois navegadores; arrastar desmarca "Não sei" (teste visual) |

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| none | nenhum. O projeto não usa shadcn nem registry de terceiros. | não se aplica |

---

## Checker Sign-Off

- [ ] Dimension 1 Copywriting: PASS
- [ ] Dimension 2 Visuals: PASS
- [ ] Dimension 3 Color: PASS
- [ ] Dimension 4 Typography: PASS
- [ ] Dimension 5 Spacing: PASS
- [ ] Dimension 6 Registry Safety: PASS
- [ ] Dimension 7 Inventory Provenance: PASS

**Approval:** pending
