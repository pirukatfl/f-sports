---
phase: "2"
slug: "escalacao"
status: approved
reviewed_at: "2026-12-10"
shadcn_initialized: false
preset: none
created: "2026-12-10"
---

# Phase 2 — UI Design Contract

> Contrato visual e de interação da fase 2 (Escalação). Gerado pelo gsd-ui-researcher, verificado pelo gsd-ui-checker.
> Fontes, em ordem de precedência: `02-CONTEXT.md` (D-01 a D-09) > `docs/DESIGN.md` > `01-UI-SPEC.md` (fase 1, aprovado) > protótipos `02` e `02b` > `src/app/globals.css`.
> Itens marcados **(Claude's choice)** não tinham resposta nas fontes. O usuário não estava disponível nesta rodada; a escolha seguiu o CONTEXT, o DESIGN.md e o contrato da fase 1, e pode ser revista.

---

## Design System

| Property | Value |
|----------|-------|
| Tool | none. O projeto proíbe Tailwind, UI kit e dependências novas (CLAUDE.md). O gate do shadcn não se aplica. |
| Preset | não se aplica |
| Component library | none. CSS puro em `src/app/globals.css` e componentes próprios em `src/components/`. |
| Icon library | none. Nenhum ícone novo nesta fase. O cursor de seleção é desenhado em CSS (ver "Cursor de seleção"). Se algum ícone for inevitável, segue o padrão da fase 1: SVG inline próprio, traço `currentColor` 1.5px, viewBox 24, 20px. |
| Font | Archivo (`--font-display`) e Geist Mono (`--font-mono`), via `next/font`. Nada muda. |

### Ativos existentes a reutilizar (não é inventário de UI kit)

Com `Tool: none`, a seção `## Component Inventory` fica de fora, como manda o template. Os ativos abaixo são o design system local que a fase **deve** reutilizar antes de criar algo novo.

Enumerado por `grep -oE '^\.[a-z][a-z0-9-]*' src/app/globals.css | sort -u | wc -l` (51 classes raiz) e por `ls src/components/*.tsx | wc -l` (9 componentes) — design system local, sem pacote (não há versão a resolver) — 2026-12-10.

Lista **não exaustiva** de ativos conhecidos, não uma allowlist fechada. O executor pode usar qualquer outra classe ou componente que já exista em `globals.css` e `src/components/`.

| Ativo | Onde | Uso nesta fase |
|-------|------|----------------|
| `.workspace > .main + .rail`, `.section` (`.strong`, `.tinted`), `.stack`, `.stack-xs`, `.row`, `.between` | globals.css | Estrutura atual de `/times/[id]`, sem mudança de layout |
| `.pitch`, `.spot`, `.spot .dot.face`, `.spot .no`, `.spot .name`, `.spot.empty` | globals.css | Campinho; ganha estados de seleção e destino (classes novas abaixo) |
| `.table-wrap > .table`, `tr.me`, `tr.sep`, `.score` | globals.css | Elenco; linhas viram selecionáveis só para o dono |
| `.btn`, `.btn-sm`, `.btn-accent`, `.btn-block`, `.danger`, `.btn:disabled`, `.btn:focus-visible` | globals.css | Botões do painel, "Remover do time", "Sair do time" |
| `.field > span + .input` | globals.css | Campo "Número da camisa" |
| `.alert`, `.alert.ok` | globals.css | Erros e sucessos |
| `.tag`, `.tag-outline` | globals.css | Selo "Dono" no elenco e estado atual no painel |
| `.label`, `.muted`, `.accent`, `.num`, `.headline`, `.sr-only` | globals.css | Tipografia e textos só para leitor de tela |
| `Avatar` | src/components/Avatar.tsx | Rosto no painel (28px, decorativo) |
| `Pitch` | src/components/Pitch.tsx | Continua Server Component para membro; o dono recebe a versão interativa (ver "Componentes") |
| `RosterPanel` | src/components/RosterPanel.tsx | Idem |
| `SubmitButton` | src/components/SubmitButton.tsx | Botão "Salvar número" com estado pendente |

### Classes novas permitidas nesta fase (só estas)

| Classe | Finalidade |
|--------|-----------|
| `button.spot` (reset) | Slot do campinho como botão: `background: none; border: 0; padding: 0; font: inherit; color: inherit; cursor: pointer; min-width: 44px; min-height: 44px` |
| `.spot.sel` + `.spot.sel::before` | Jogador selecionado no campinho, com o cursor |
| `.spot.target` | Slot que é destino válido enquanto há seleção |
| `.spot:focus-visible` | Foco branco no campinho (ver Color) |
| `.pick` | Botão que ocupa a célula "Atleta" da linha do elenco (dono) |
| `.table tr.sel` + cursor em `td:first-child::before` | Linha selecionada no elenco |
| `.btn[aria-pressed='true']` | Opção atual (destino e posição): fundo `--primary`, texto `--on-primary`, borda `--primary` |
| `.picker` (+ `.picker-body`) | Painel de escalação: bottom sheet no mobile, faixa fixa no pé da coluna principal no desktop |
| `.dest` | Botão de destino com duas linhas (slot + ocupante) |
| `.input.short` | Campo de número com `width: 80px` |

---

## Spacing Scale

Só os tokens existentes de `globals.css`. Todos são múltiplos de 4.

| Token | Value | Usage nesta fase |
|-------|-------|------------------|
| `--gx` (xs) | 4px | Gap entre as duas linhas do botão `.dest`; gap do `.field`; gap entre cursor e círculo no campinho |
| `--gs` (sm) | 8px | Gap entre botões das grades de destino e posição; gap entre avatar e nome no cabeçalho do painel; gap entre campo de número e "Salvar número" |
| `--gm` (md) | 16px | Padding do `.picker` no mobile; gap entre os grupos do painel no mobile |
| `--gl` (lg) | 24px | Padding do `.picker` e gap entre as colunas do `.picker-body` a partir de 1024px |
| `--gxl` (xl) | 32px | Não usado nesta fase |
| `--section` (2xl) | 48px | Não usado nesta fase |
| 3xl (64px) | não é token | Não usado nesta fase |

Exceções:
- **Alvos de toque:** todo controle de escalação tem no mínimo **44×44px**. `button.spot` tem `min-width/min-height: 44px` (círculo de 40px + pílula do nome = cerca de 44×56px). Botões `.dest` e de posição têm `min-height: 44px`. O `.pick` do elenco tem `min-height: 44px` (padding de 8px da célula + avatar de 28px).
- **Cursor de seleção:** 10×6px no campinho (apontando para baixo) e 6×10px no elenco (apontando para a direita), desenhado em degraus de 2px.
- **Contorno de foco:** 2px com `outline-offset: 2px` (igual à fase 1).
- **Altura do painel no mobile:** `max-height: 70dvh` com `overflow-y: auto`. Enquanto o painel está aberto abaixo de 1024px, `.workspace:has(.picker)` ganha `padding-bottom: 70dvh` para que qualquer linha do elenco possa rolar para cima do painel.
- **Safe area:** o `.picker` no mobile soma `env(safe-area-inset-bottom)` ao padding inferior (mesmo critério da barra inferior).

---

## Typography

Contrato da fase: **3 tamanhos (11, 14, 28) e 2 pesos (400 e 500)**, os mesmos da fase 1. Todos já existem como classes.

| Role | Size | Weight | Line Height | Classe | Onde nesta fase |
|------|------|--------|-------------|--------|-----------------|
| Label | 11px | 500 | 14px (1.27), caixa alta, tracking 0.8px | `.label` / `.field > span` / `.tag` | Eyebrows do painel ("Escalando", "Destino", "Posição"), rótulo "Número da camisa", segunda linha dos botões `.dest` (ocupante), selo "Dono", tag de estado atual no painel |
| Body | 14px | 400 | 21px (1.5) | corpo padrão (+ `.muted`) | Dicas do campinho, linha de estado atual do painel, ajuda do número, perguntas de confirmação, alertas, status `aria-live` |
| Body forte | 14px | 500 | 21px (1.5) | corpo com `font-weight: 500` | Nome do jogador no cabeçalho do painel (único uso) |
| Heading | 28px | 500 | 32px (1.14), tracking -0.4px | `.headline` | Sem uso novo. O `<h1>` "Campinho & elenco" já existe e não muda |

**Herdados e sem alteração (fora do contrato da fase):** `.btn` e `.btn-sm` (13px/600 e 11px/500 caixa alta), `.label-lg` e `.score` (13px/600), e os três `.small` (12px) que já existem em `/times/[id]` ("Média = nota dos colegas neste time", nomes da lista de times no trilho, "Baseado em N avaliações"). A fase não cria texto novo em 12px nem em 600. Os botões novos (destinos, posições, "Salvar número", "Fechar", "Remover do time", "Sair do time" e as confirmações) reutilizam `.btn` tal como está, por consistência com o resto do app.

Regras:
- Números de camisa sempre com `.num` e 2 dígitos (`07`), como já faz o elenco.
- O nome no cabeçalho do painel quebra linha com `overflow-wrap: anywhere`; nunca é truncado. A segunda linha do `.dest` (primeiro nome do ocupante) trunca com reticências na largura do botão.
- Texto no código em sentence case; a caixa alta vem do CSS (`.label`, `.btn`).

---

## Color

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `--surface` #F6F8FB | Fundo da página |
| Secondary (30%) | `--surface-container` #E2E8F0 / `--surface-low` #EDF2F7 | Seção do campinho (`.tinted`), cabeçalho da tabela, hover de linhas e botões |
| Painel | `--surface-lowest` #FFFFFF | Fundo do `.picker`, com borda superior de 1px `--on-surface`. Separa o painel da página sem sombra |
| Ink | `--primary` #0F172A | Linha selecionada no elenco, opção atual (`aria-pressed="true"`) nos botões de destino e posição |
| Accent (10%) | `--accent` #007A52 | Apenas os elementos listados abaixo |
| Destructive | `--error` #DC2626 | Botões "Remover do time" e "Sair do time" (`.danger`) e `.alert` de erro |
| Campinho | `--pitch` #0F6B3E, `--pitch-line` #A7F3D0, `--surface-lowest` #FFFFFF | Fundo, linhas e alvos vagos; branco para cursor, anel de seleção e foco sobre o verde |

Accent reservado para:
1. O botão "Salvar número" (`.btn.btn-accent`), o único CTA de acento que a fase cria.
2. O eyebrow "Escalando" no cabeçalho do painel (`.label.accent`).
3. O contorno de foco por teclado **fora do campinho** (`.btn:focus-visible`, `.pick:focus-visible`: `outline: 2px solid var(--accent); outline-offset: 2px`) e o sublinhado do `.input:focus` (já existe).
4. Já existentes na página e sem mudança: ponto da marca, eyebrows "Time ativo // …" e "02 // Lista de elenco", "Média do time" no trilho, botão "Convidar por link", `.score.accent` da sua linha e `.alert.ok`.

O acento **não** marca seleção nem opção atual: isso usa `--primary`, como o item ativo do TopBar, da barra inferior e das `.tabs`.

**Exceção de contraste no campinho:** `--accent` sobre `--pitch` tem contraste de cerca de 1.2:1, então no campinho o foco, o cursor e o anel de seleção usam `--surface-lowest` (#FFF, cerca de 6.6:1 sobre `--pitch`). Regra: `.spot:focus-visible .dot { outline: 2px solid var(--surface-lowest); outline-offset: 2px; }` e o `outline` do próprio botão fica `none`.

Linha selecionada no elenco: fundo `--primary`, texto `--on-primary`; dentro dela, `.muted`, `.accent` e `.score.accent` passam a `--on-primary`, e `.tag-outline` usa `border-color: currentColor`. Precedência: `tr.sel` vence `tr.me` e o `:hover`.

---

## Layouts e componentes

### 1. Quem vê o quê (ESC-05, D-01)

`isOwner` = o `user.id` é o `owner_id` do time (ou a linha com `role = 'owner'` em `team_members`). O servidor decide e só manda os controles para o dono.

| Elemento | Dono | Membro |
|----------|------|--------|
| Campinho | Interativo (`button.spot`, seleção, destinos) | Igual a hoje (`role="img"`, sem botões) |
| Elenco | Célula "Atleta" vira `button.pick` | Igual a hoje |
| Dica abaixo do campinho | Sim (ver copy) | Só no estado "sem titulares" (copy própria) |
| Painel de escalação | Abre ao selecionar | Nunca é renderizado |
| Selo "Dono" ao lado do nome do dono | Sim | Sim |
| "Remover do time" | No painel, para qualquer jogador que não seja o dono | Não existe |
| "Sair do time" | Não existe (D-07) | No card "Sua ficha neste time" do trilho |

Para o membro, nenhum botão, cursor, dica de edição ou atributo `aria-pressed` aparece. O HTML entregue a ele não contém o painel (renderização condicional no servidor, não `display: none`).

### 2. Pontos focais

| Tela / estado | Ponto focal | Como se garante |
|---------------|-------------|-----------------|
| `/times/[id]`, sem seleção | **Os 5 rostos titulares no campinho** | Igual à fase 1: círculos de 40px sobre o verde, maior elemento repetido da tela |
| `/times/[id]`, com seleção (dono) | **O jogador selecionado com o cursor** e, logo depois, **os destinos** | Cursor branco + anel de 2px no campinho, ou linha invertida em `--primary` no elenco. Os slots vagos ganham borda tracejada de 2px e o papel do slot; o painel em `--surface-lowest` aparece no pé da tela com a grade de destinos como primeiro grupo |
| Painel | Grade "Destino" | É o primeiro grupo e o maior bloco do painel; a opção atual fica em `--primary` |

### 3. Estados do fluxo "selecionar jogador → escolher destino" (ESC-03, ESC-04, D-02, D-03)

| Estado | Entra quando | O que se vê |
|--------|--------------|-------------|
| **Ocioso** | Página carrega; "Fechar"; Esc; jogador removido | Campinho e elenco normais. Slots ocupados e linhas do elenco são botões. Slots vagos **não** são botões neste estado (não há quem mandar para lá) e aparecem como hoje ("--" / "vago"). Dica: "Escolha um jogador no campinho ou no elenco para escalar." |
| **Selecionado (P)** | Toque/Enter num slot ocupado ou numa linha do elenco | Cursor em P (campinho, se titular) e linha de P invertida (elenco, sempre). Os 5 slots viram destinos (`.spot.target`), inclusive os vagos, que mostram o papel do slot (GOL/FIX/ALA/PIV) no lugar de "--". O slot do próprio P fica com `aria-pressed="true"`. O painel abre. A dica muda para "Escolha o destino de {primeiro nome}: um slot do campinho ou o banco." |
| **Salvando** | Escolha de destino, posição ou número | Todos os controles do painel e os slots ficam `disabled` (opacidade 0.5, `cursor: progress`). O status do painel mostra "Salvando…". Sem movimento otimista: o campinho e o elenco mudam quando a página revalida **(Claude's choice)** |
| **Selecionado após salvar** | Server Action volta com sucesso | P continua selecionado e o painel continua aberto, já com os valores novos, para o dono ajustar posição e número em seguida. O status mostra a mensagem de sucesso **(Claude's choice)** |
| **Erro** | Server Action volta com erro | P continua selecionado; `.alert` (`role="alert"`) dentro do painel com a copy correspondente; nada muda no campinho |

Regras de toque/clique:
- **Slot ocupado, sem seleção:** seleciona o jogador daquele slot.
- **Slot (vago ou ocupado), com seleção:** é o destino. Vago: P vai para lá. Ocupado por Q: troca atômica, Q vai para onde P estava (outro slot ou banco) (D-03).
- **Slot do próprio P, com seleção:** não faz nada (é a opção atual, `aria-pressed="true"`).
- **Linha do elenco, com seleção:** troca a seleção para aquele jogador. Linhas nunca são destino; o banco é escolhido pelo botão "Banco" do painel **(Claude's choice: previsível e igual no toque e no teclado)**.
- **Linha de P, com seleção:** fecha a seleção (alterna).
- **Ao entrar num slot:** se P não tem posição, recebe a do slot (1 = GOL, 2 = FIX, 3 e 4 = ALA, 5 = PIV). Se já tem, a posição não muda (D-04). Ir para o banco não apaga a posição.

### 4. Cursor de seleção (arte própria, Claude's choice)

Inspiração: o cursor de menu dos jogos de futebol 16-bit. Desenho próprio, feito só com CSS, sem imagem.

- **No campinho** (`.spot.sel::before`): triângulo "pixelado" apontando para baixo, 10px de largura e 6px de altura, em 3 degraus de 2px (5, 3 e 1 "pixels" de 2px). Cor `--surface-lowest`. Fica centralizado 4px acima do círculo. Forma: `clip-path: polygon(0 0, 10px 0, 10px 2px, 8px 2px, 8px 4px, 6px 4px, 6px 6px, 4px 6px, 4px 4px, 2px 4px, 2px 2px, 0 2px)`.
- O círculo do selecionado ganha anel: `outline: 2px solid var(--surface-lowest); outline-offset: 2px`. A pílula do nome inverte: fundo `--surface-lowest`, texto `--primary`.
- **No elenco** (`.table tr.sel td:first-child::before`): o mesmo triângulo girado para a direita (6×10px), cor `--on-primary`, antes do número, com 4px de gap.
- Sem piscar e sem animação: só a transição de 100ms em cor e fundo (`--t-state`). `prefers-reduced-motion` já zera transições.

### 5. Slots como destino (`.spot.target`)

- **Vago:** a borda tracejada passa de 1px para 2px em `--pitch-line`, o círculo mostra o papel do slot (11px/500, `--pitch-line`) e a pílula continua "vago". Hover e foco: fundo `--pitch-line`, texto `--pitch`.
- **Ocupado:** visual igual ao normal; hover e foco mostram o anel branco de 2px. O nome acessível explica a troca (ver Acessibilidade).
- O campinho mostra a legenda de papel só no modo destino; fora dele, nada muda em relação à fase 1.

### 6. Painel de escalação (`.picker`, D-01, Claude's choice no formato)

**Formato:** um único componente com CSS responsivo, sem modal, sem sombra e sem fundo escurecido (a página continua tocável, para o dono poder tocar no campinho).
- **Abaixo de 1024px:** bottom sheet. `position: fixed; inset-inline: 0; bottom: 0; z-index: 40` (acima da barra inferior, que tem 30, e a cobre enquanto o painel está aberto). Fundo `--surface-lowest`, borda superior de 1px `--on-surface`, `border-radius: var(--r-lg) var(--r-lg) 0 0`, padding de 16px (+ safe area embaixo), `max-height: 70dvh`, `overflow-y: auto`.
- **A partir de 1024px:** último filho de `.workspace > .main`, com `position: sticky; bottom: 0`. Ocupa a largura da coluna principal (não cobre o trilho), fundo `--surface-lowest`, borda superior de 1px `--on-surface`, padding de 24px, sem raio. `.picker-body` vira grade de 3 colunas (`5fr 3fr 4fr`, gap de 24px): Destino | Posição | Número.
- No mobile, `.picker-body` é uma coluna com gap de 16px, na ordem Destino → Posição → Número → Remover.
- `role="region"` com `aria-label="Escalar {nome}"`.

**Conteúdo, de cima para baixo:**

1. **Cabeçalho** (`.row.between`, `flex-wrap: nowrap`):
   - à esquerda, `.row` de 8px: `Avatar` 28px decorativo + `.stack-xs` com `span.label.accent` "Escalando" e `h2` com o nome completo (14px/500, `tabIndex={-1}`, recebe o foco ao abrir);
   - à direita, `button.btn.btn-sm` "Fechar".
2. **Estado atual** (`p.muted`, 14px): "Agora: slot 3 · ALA · nº 10", "Agora: banco · ALA · sem número", "Agora: banco · sem posição · sem número".
3. **Status** (`p` com `role="status"` e `aria-live="polite"`): vazio em repouso; "Salvando…" e as mensagens de sucesso. Os erros aparecem logo abaixo, em `.alert` com `role="alert"`.
4. **Destino** — `span.label.muted` "Destino" + grade de 6 botões `.btn.dest` (3 colunas no mobile e no desktop, 2 linhas, gap de 8px, `min-height: 44px`). Cada botão tem duas linhas em coluna, gap de 4px:

   | Botão | Linha 1 | Linha 2 (`.label`, primeiro nome ou estado) |
   |-------|---------|---------------------------------------------|
   | 1 | `1 · GOL` | ocupante ou "vago" |
   | 2 | `2 · FIX` | ocupante ou "vago" |
   | 3 | `3 · ALA` | ocupante ou "vago" |
   | 4 | `4 · ALA` | ocupante ou "vago" |
   | 5 | `5 · PIV` | ocupante ou "vago" |
   | Banco | `Banco` | "{N} reservas", "1 reserva" ou "vazio" (sem contar P) |

   O destino atual de P tem `aria-pressed="true"` (fundo `--primary`) e não faz nada ao ser tocado. Os outros têm `aria-pressed="false"`.
5. **Posição** — `span.label.muted` "Posição" + grade de 4 botões `.btn` (GOL, FIX, ALA, PIV; 4 colunas, gap de 8px, `min-height: 44px`). A posição atual tem `aria-pressed="true"`. Tocar noutra salva na hora. Não há "sem posição": uma vez definida, só muda **(Claude's choice; o requisito pede definir, não limpar)**.
6. **Número** — `<form>` com Server Action: `label.field` com `span` "Número da camisa" + `.row` de 8px com `input.input.short` (`name="number"`, `type="text"`, `inputMode="numeric"`, `pattern="[0-9]*"`, `maxLength={2}`, `autoComplete="off"`, `defaultValue` com o número atual sem zero à esquerda, placeholder `--`) e `SubmitButton` com `className="btn btn-sm btn-accent"`, texto "Salvar número" e `pendingText` "Salvando…". Abaixo, `p.muted`: "De 1 a 99, sem repetir no time. Deixe vazio para tirar o número." Enter no campo salva. **Entrada por campo de texto numérico, não por seletor** (Claude's choice: 99 opções num seletor são lentas no celular).
7. **Remover do time** — separado por uma borda superior de 1px `--outline-variant` e 16px de padding acima: `button.btn.btn-sm.danger` "Remover do time". **Não aparece quando P é o dono.** Abre a confirmação inline (item 8).

**Teclado no painel:** Esc fecha (de qualquer ponto do painel, do campinho ou do elenco). Tab percorre cabeçalho → destinos → posições → número → remover.

### 7. Campinho do dono

- O contêiner continua `.pitch`, mas troca `role="img"` por `role="group"` com `aria-label="Campinho: titulares"` (um grupo não pode ser `img` com botões dentro).
- Cada slot vira `button.spot` (type="button"), com as mesmas coordenadas de `SPOTS`. Slots vagos no estado ocioso continuam `div.spot.empty` (não focáveis).
- Abaixo do campinho, dentro da mesma seção, `p.muted` com a dica do estado atual (`aria-live="polite"`).
- O `Pitch` do membro não muda. Sugestão para o planejador: um componente cliente (`LineupBoard`) que recebe `players` e renderiza campinho + elenco + painel só para o dono; para o membro, a página continua usando `Pitch` e `RosterPanel` como Server Components.

### 8. Elenco do dono

- A célula "Atleta" envolve avatar + nome num `button.pick` (`type="button"`, reset de botão, largura total, `text-align: left`, `min-height: 44px`, mesma `.row` de hoje). Hover da linha continua `--surface-low`.
- A linha selecionada recebe `tr.sel` e o botão `aria-pressed="true"`. O cursor aparece antes do número.
- Selo **"Dono"** (`span.tag.tag-outline`) depois do nome do dono, para dono e membro **(Claude's choice: deixa claro quem escala)**.
- Linha "Reservas" (`tr.sep`) continua igual.

### 9. Remover do time (dono, D-07) — confirmação inline

1. Tocar em "Remover do time" troca, no mesmo lugar, o botão por: `p` (14px) "Remover {nome} do time? {Primeiro nome} sai do elenco e do campinho." + `.row` de 8px com `button.btn.btn-sm.danger` **"Remover do time"** (confirma) e `button.btn.btn-sm` **"Manter no time"** (cancela). `role="group"`, `aria-label="Confirmar remoção de {nome}"`.
2. O foco vai para "Manter no time". Cancelar volta ao botão original e devolve o foco a ele.
3. Confirmar: os dois botões ficam `disabled`, o de confirmar mostra "Removendo…". No sucesso, o painel fecha, a página revalida e aparece `.alert.ok` (`role="status"`) no topo da seção "02 // Lista de elenco": "{Nome} saiu do elenco." O foco vai para o eyebrow dessa seção. No erro, volta ao botão original com `.alert` no painel.
4. Sem modal e sem `window.confirm`, igual ao "Remover foto" da fase 1.

### 10. Sair do time (membro, D-07) — confirmação inline

- No card "Sua ficha neste time" do trilho, abaixo do texto de notas, separado por 8px: `button.btn.btn-sm.danger` "Sair do time". Só para quem não é dono.
- Confirmação inline no mesmo lugar: `p` (14px) "Sair do {nome do time}? Você sai do elenco e, para voltar, precisa entrar de novo por um link de convite." + `button.btn.btn-sm.danger` **"Sair do time"** (confirma) e `button.btn.btn-sm` **"Ficar no time"** (cancela, recebe o foco). Confirmar mostra "Saindo…".
- Sucesso: redireciona para `/times?ok=…` com "Você saiu do {nome do time}." A página `/times` hoje só lê `?erro=`; ela passa a ler `?ok=` e mostrar `.alert.ok` com `role="status"`. O cookie do último time (`fs_last_team`) é apagado se apontar para o time que o usuário deixou, para o item "Campinho" da barra inferior não levar a uma página inexistente.
- Erro: `.alert` no card, botões de volta ao normal.

---

## Copywriting Contract

Voz do DESIGN.md: direta, esportiva, pt-BR, sentence case. Caixa alta só via CSS. "Slot" é o termo de jogo já usado no CONTEXT; "Banco" e "Reservas" seguem o elenco atual.

| Element | Copy |
|---------|------|
| Primary CTA | Salvar número |
| Primary CTA (pendente) | Salvando… |
| Dica do campinho (dono, ocioso) | Escolha um jogador no campinho ou no elenco para escalar. |
| Dica do campinho (dono, com seleção) | Escolha o destino de {primeiro nome}: um slot do campinho ou o banco. |
| Eyebrow do painel | Escalando |
| Fechar o painel | Fechar |
| Estado atual (exemplos) | Agora: slot 3 · ALA · nº 10 / Agora: banco · ALA · sem número / Agora: banco · sem posição · sem número |
| Grupos do painel | Destino · Posição · Número da camisa |
| Botões de destino | 1 · GOL, 2 · FIX, 3 · ALA, 4 · ALA, 5 · PIV, Banco (segunda linha: primeiro nome, "vago", "{N} reservas", "1 reserva" ou "vazio") |
| Ajuda do número | De 1 a 99, sem repetir no time. Deixe vazio para tirar o número. |
| Placeholder do número | -- |
| Status salvando | Salvando… |
| Sucesso: para o slot | {Primeiro nome} no slot 3. |
| Sucesso: troca | Troca feita: {A} no slot 3, {B} no banco. / Troca feita: {A} no slot 3, {B} no slot 5. |
| Sucesso: para o banco | {Primeiro nome} foi para o banco. |
| Sucesso: posição | Posição salva: ALA. |
| Sucesso: número | Número salvo: 10. |
| Sucesso: número removido | Número removido. |
| Sucesso: remoção | {Nome} saiu do elenco. |
| Sucesso: saída (em `/times`) | Você saiu do {nome do time}. |
| Selo do dono | Dono |
| Empty state heading (sem titulares) | Não há título extra: o campinho mostra os 5 slots "vago" e a tag do cabeçalho mostra "5v5 // 0 escalados" |
| Empty state body (sem titulares, dono) | Nenhum titular ainda. Escolha um jogador e mande para um slot. |
| Empty state body (sem titulares, membro) | O dono ainda não escalou os titulares. |
| Empty state (só o dono no elenco) | Só você no elenco por enquanto. Chame a pelada com o link de convite. |
| Error: número repetido (D-05) | Número já usado por {nome}. Escolha outro. |
| Error: número fora da faixa | O número vai de 1 a 99. |
| Error: sem permissão (RLS) | Só o dono do time pode mudar a escalação. |
| Error: jogador não está mais no time | Esse jogador não está mais no time. A lista foi atualizada. |
| Error: falha genérica ao salvar | Não foi possível salvar. Verifique a conexão e tente de novo. |
| Error: falha ao remover | Não foi possível remover {nome}. Tente de novo. |
| Error: falha ao sair | Não foi possível sair do time. Tente de novo. |
| Destructive confirmation | Remover do time: "Remover {nome} do time? {Primeiro nome} sai do elenco e do campinho." com **Remover do time** (confirma) e **Manter no time** (cancela) |
| Destructive confirmation | Sair do time: "Sair do {nome do time}? Você sai do elenco e, para voltar, precisa entrar de novo por um link de convite." com **Sair do time** (confirma) e **Ficar no time** (cancela) |
| Confirmação: em andamento | Removendo… / Saindo… |

Termo "Fechar" em vez de "Cancelar" (D-02 fala em "Cancelar"): como cada mudança salva na hora (D-06), "Cancelar" sugeriria desfazer o que já foi salvo. O comportamento é o mesmo do D-02: tira a seleção. **(Claude's choice)**

---

## Acessibilidade e teclado (ESC-04)

- **Ordem de foco (dono):** TopBar → slots ocupados do campinho (1 a 5) → dica → linhas do elenco → painel (quando aberto) → trilho. Com seleção ativa, os slots vagos entram na ordem.
- **Ativação:** Enter e Espaço (botões nativos). **Esc** fecha a seleção de qualquer ponto do campinho, do elenco ou do painel.
- **Foco ao abrir o painel:** vai para o `h2` com o nome (`tabIndex={-1}`), que é anunciado. Ao fechar (Fechar ou Esc), o foco volta para o botão que abriu a seleção. Depois de uma troca pelo campinho, o foco fica no slot tocado.
- **`aria-pressed`:** `button.pick` e `button.spot` do selecionado = `true`; destino e posição atuais = `true`; os demais = `false`. Não usar `aria-selected` (não é um `listbox`/`grid`).
- **Nome acessível dos slots** (`aria-label`):
  - ocioso, ocupado: "Slot 3, ALA: Eduardo Lima, número 10. Selecionar."
  - com seleção, vago: "Mandar {nome de P} para o slot 3, ALA (vago)."
  - com seleção, ocupado por Q: "Mandar {nome de P} para o slot 3, ALA. Troca com {nome de Q}."
  - slot do próprio P: "Slot 3, ALA: {nome de P}, selecionado."
- **Nome acessível dos destinos no painel:** "Slot 3, ALA, ocupado por Eduardo. Troca de lugar." / "Slot 1, GOL, vago." / "Banco, 4 reservas."
- **Status:** dica do campinho e status do painel com `aria-live="polite"`; erros em `.alert` com `role="alert"`; sucesso de remoção com `role="status"`.
- **Foco visível:** acento fora do campinho; branco sobre o verde (ver Color).
- **Desabilitado durante o salvamento:** `disabled` nativo nos botões (o leitor de tela anuncia), opacidade 0.5.
- Sem sombras, gradientes, blur ou fundo escurecido (DESIGN.md).

---

## UI Considerations

Considerações de estado resolvidas: 15 cobertas, 2 por backstop, 0 sem resolução.

| Category | Element(s) | Status | Resolution / Reason |
|----------|------------|--------|---------------------|
| empty | Campinho sem titulares | ✅ covered | Com 0 titulares, os 5 slots aparecem "vago", a tag mostra "5v5 // 0 escalados" e a dica mostra a copy "sem titulares" do dono ou do membro (Copywriting Contract) |
| empty | Elenco só com o dono | ✅ covered | Com 1 jogador no elenco, aparece "Só você no elenco por enquanto. Chame a pelada com o link de convite." |
| empty | Banco vazio | ✅ covered | Sem reservas, a linha "Reservas" não aparece e o botão "Banco" do painel mostra "vazio" |
| partial | Jogador sem posição ou sem número | ✅ covered | O elenco mostra "---" e "--"; o painel mostra "sem posição" / "sem número" no estado atual e nenhum botão de posição pressionado; no campinho o titular sem número aparece sem o selo |
| zero-one-many | Contagem do banco no botão "Banco" | ✅ covered | 0 vira "vazio", 1 vira "1 reserva" e 2 ou mais vira "{N} reservas" (sem contar o selecionado) |
| populated | Troca entre slot ocupado e selecionado | ✅ covered | Mandar P para o slot de Q troca os dois de uma vez (Q vai para o slot ou para o banco de onde P saiu) e o status mostra "Troca feita: …" |
| populated | Posição sugerida pelo slot | ✅ covered | P sem posição que entra no slot 1 passa a GOL (2 = FIX, 3 e 4 = ALA, 5 = PIV); P com posição mantém a dele |
| loading | Salvamento de destino, posição ou número | ✅ covered | Enquanto a Server Action roda, os controles do painel e os slots ficam desabilitados e o status mostra "Salvando…" |
| error | Número repetido | ✅ covered | Salvar um número já usado mostra "Número já usado por {nome}. Escolha outro." e o valor digitado fica no campo |
| error | Número inválido | ✅ covered | 0, 100 ou texto mostra "O número vai de 1 a 99." e nada é salvo; campo vazio tira o número |
| error | Rejeição pela RLS | ✅ covered | Se o banco recusar a mudança, aparece "Só o dono do time pode mudar a escalação." e o campinho não muda |
| error | Jogador saiu enquanto estava selecionado | ✅ covered | Se o jogador já não está no time, aparece "Esse jogador não está mais no time. A lista foi atualizada.", a seleção fecha e a página revalida |
| partial | Confirmação de remover / sair | ✅ covered | "Remover do time" e "Sair do time" trocam o botão pela pergunta inline; o foco vai para a opção segura ("Manter no time" / "Ficar no time"); confirmar mostra "Removendo…" / "Saindo…" |
| empty | Controles para membro | ✅ covered | Para quem não é dono, o HTML não tem `button.spot`, `button.pick`, painel, dica de edição nem "Remover do time"; o dono não vê "Sair do time" |
| long-text | Nomes longos no painel e nos destinos | ✅ covered | O nome no `h2` do painel quebra linha; a segunda linha do `.dest` e a pílula do campinho truncam com reticências |
| overflow | Painel no mobile cobrindo o elenco e a barra inferior | 🧪 backstop | Em 360×740 e no iPhone, com o painel aberto, toda linha do elenco consegue rolar para cima do painel (padding de 70dvh) e o painel respeita a safe area (teste visual) |
| overflow | Painel fixo no pé da coluna no desktop | 🧪 backstop | Em 1280×800, o painel sticky não cobre o trilho e a última linha do elenco fica visível acima dele ao rolar até o fim (teste visual) |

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
