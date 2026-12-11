---
phase: "4"
slug: "varios-esportes-e-painel-admin"
status: approved
reviewed_at: "2026-12-11"
shadcn_initialized: false
preset: none
created: "2026-12-11"
---

# Phase 4 — UI Design Contract

> Contrato visual e de interação da fase 4 (Vários esportes e painel admin). Gerado pelo gsd-ui-researcher, a ser verificado pelo gsd-ui-checker.
> Fontes, em ordem de precedência: `04-CONTEXT.md` (D-01 a D-06) > `docs/DESIGN.md` > `03-UI-SPEC.md`, `02-UI-SPEC.md` e `01-UI-SPEC.md` (aprovados) > `src/app/globals.css` e componentes atuais (`Pitch`, `LineupBoard`, `/times`). Não há protótipo para `/admin`; o painel reutiliza os padrões de `/times` (lista + formulário no trilho), de `/perfil` (coluna única de 640px) e do painel de escalação (salvar na hora, status `aria-live`).
> Itens marcados **(Claude's choice)** não tinham resposta nas fontes. O usuário não estava disponível nesta rodada; a escolha seguiu o CONTEXT, o DESIGN.md e os contratos das fases 1 a 3, e pode ser revista.

---

## Regras de dados que mudam o layout (leia antes de planejar)

- **Formação = só as linhas de linha, como o jogador fala** (decisão do coordenador, substitui a leitura "o primeiro número é o goleiro" de D-02): futsal `1-2-1`, futebol `4-4-2`, vôlei `3-3`, basquete `2-3`. Cada esporte tem o booleano **"Tem goleiro"** (padrão: sim).
- **Titulares = soma das linhas + 1 se tem goleiro.** Não é um campo à parte: é calculado e mostrado ao vivo ("5 titulares (goleiro + 1-2-1)"). Assim não existe o erro "soma ≠ titulares".
- **Numeração das vagas:** com goleiro, a vaga 1 é o goleiro e as vagas de linha seguem linha por linha, de trás para a frente. Sem goleiro, a vaga 1 é a primeira da linha de trás. Futsal continua `1-2-1` + goleiro = 5 vagas com a numeração de hoje (1 goleiro, 2 fixo, 3 e 4 alas, 5 pivô).
- **Limites da formação** (D-02 deixa o teto para o planejador): de 1 a 5 linhas, de 1 a 6 jogadores por linha, total de 1 a 15 titulares contando o goleiro. Com o goleiro, o campinho tem no máximo 6 colunas; acima disso os rostos se sobrepõem num celular de 360px **(Claude's choice)**.
- **Sigla da posição é a chave.** Uma posição tem sigla (2 a 4 letras, A–Z) e nome. A sigla é o que `team_members.position` guarda e o que aparece no campinho, no elenco e nos botões; ela **não muda** depois de criada (CONTEXT: chaves imutáveis). O nome muda. Para "trocar" uma sigla, o admin desativa a posição e cria outra **(Claude's choice)**.
- **Habilidade:** a chave é gerada do nome na criação e nunca aparece na UI. O admin edita nome e sigla curta (opcional, 2 a 4 letras A–Z, como `skills.short`).
- **Desativado some do app, não do banco.** Posição desativada sai dos botões de posição e das sugestões de vaga; quem já tem essa posição continua com ela. Habilidade desativada sai da autoavaliação, da avaliação, da ficha e das médias; as notas ficam guardadas e voltam a contar se ela for reativada.

---

## Design System

| Property | Value |
|----------|-------|
| Tool | none. O projeto proíbe Tailwind, UI kit e dependências novas (CLAUDE.md). O gate do shadcn não se aplica. |
| Preset | não se aplica |
| Component library | none. CSS puro em `src/app/globals.css` e componentes próprios em `src/components/`. |
| Icon library | none. Nenhum ícone novo. Subir e descer itens usam botões com texto ("Subir", "Descer"). |
| Font | Archivo (`--font-display`) e Geist Mono (`--font-mono`), via `next/font`. Nada muda. |

### Ativos existentes a reutilizar (não é inventário de UI kit)

Com `Tool: none`, a seção `## Component Inventory` fica de fora, como manda o template. Os ativos abaixo são o design system local que a fase **deve** reutilizar antes de criar algo novo.

Enumerado por `grep -oE '^\.[a-z][a-z0-9-]*' src/app/globals.css | sort -u | wc -l` (62 classes raiz) e por `ls src/components/*.tsx | wc -l` (12 componentes) — design system local, sem pacote (não há versão a resolver) — 2026-12-11.

Lista **não exaustiva** de ativos conhecidos, não uma allowlist fechada. O executor pode usar qualquer outra classe ou componente que já exista em `globals.css` e `src/components/`.

| Ativo | Onde | Uso nesta fase |
|-------|------|----------------|
| `.frame`, `.workspace` (+ `.w-8-4`), `.main`, `.rail`, `.section` (`.strong`, `.tinted`, `.roomy`), `.stack`, `.stack-xs`, `.row`, `.between`, `.grow` | globals.css | Estrutura de `/admin` (igual a `/times`) e do editor do esporte (coluna única, igual a `/perfil`) |
| `.list` (+ `.list a`, `.list .item`) | globals.css | Lista de esportes; checklist de ativação |
| `.card` (+ `.strong`) | globals.css | Formulário "Novo esporte" no trilho (igual a "Criar novo time") |
| `.field > span + .input`, `.input.short` | globals.css | Todos os campos do painel e o seletor de esporte |
| `.check` | globals.css (fase 3) | Checkboxes "Ativo" e "Tem goleiro" e rádios "Quadra" / "Campo" |
| `.btn`, `.btn-sm`, `.btn-accent`, `.btn-dark`, `.btn-block`, `.danger`, `.btn[aria-disabled='true']`, `.btn:focus-visible` | globals.css | CTAs, salvar por seção, subir/descer/editar, desativar |
| `.alert`, `.alert.ok` | globals.css | Erros e sucessos |
| `.tag`, `.tag-dark`, `.tag-outline`, `.tag-soft` | globals.css | "Ativo" / "Desativado", sigla da posição e da habilidade, "{N} times", esporte do time |
| `.pitch`, `.line`, `.spot`, `.spot.empty`, `.dot`, `.name`, `.spot.target`, `.spot.sel` | globals.css | Campinho genérico e prévia do admin |
| `.picker`, `.picker-body`, `.dest`, `.btn[aria-pressed='true']` | globals.css (fase 2) | Painel de escalação com vagas e posições vindas do esporte |
| `.label`, `.muted`, `.accent`, `.num`, `.headline`, `.headline-md`, `.sr-only` | globals.css | Tipografia |
| `Pitch`, `LineupBoard`, `ConfirmInline`, `SubmitButton`, `TopBar`, `BottomNav`, `SkillRatings`, `PlayerSheet` | src/components, src/app/times/[id] | `Pitch` vira genérico; `LineupBoard` recebe vagas e posições do esporte; `ConfirmInline` confirma a redução de titulares; os demais só recebem dados |

### Classes novas permitidas nesta fase (só estas)

| Classe | Finalidade |
|--------|-----------|
| `select.input` | Seletor nativo com o visual do `.input` (sublinhado, fundo transparente): `cursor: pointer; padding-right: var(--gl)`. A seta é a nativa. `select` entra no reset `button, input, select { font: inherit; color: inherit; }` |
| `.pitch.campo` | Desenho "campo": `aspect-ratio: 3 / 2`; marcações em porcentagem (ver "Campinho genérico") |
| `.pitch .goal` (+ `.l`, `.r`) | Pequena área do campo: `top: 50%; width: 5%; height: 28%; transform: translateY(-50%); border-width: 2px`; `.l { left: 0; border-left-width: 0 }`, `.r { right: 0; border-right-width: 0 }`. Só existe em `.pitch.campo` |
| `.pitch.dense` | Formação cheia: `.dot` de 32×32px, `.name` com `max-width: min(48px, 11cqw)` (`.pitch.dense` é `container-type: inline-size`; no celular a pílula encolhe para caber no passo entre colunas, revisão IN-09) e `.no` no `right: -8px` da base |
| `--depth` (variável no `style` do `.pitch`) | Maior número de jogadores numa linha. `.pitch.dense { min-height: max(260px, calc(var(--depth) * 64px)); }` |
| `.entry` (+ `.entry.off`) | Linha editável das listas de posições e habilidades: `display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--gs); padding: var(--gs) var(--gm); min-height: 44px`. `.entry .btn { min-height: 44px }`. `.off`: nome e sigla em `--outline` |
| `.slots` | Grade das sugestões por vaga: `display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: var(--gs) var(--gm)` |

Nada de sombra, gradiente, blur ou fundo escurecido (DESIGN.md).

---

## Spacing Scale

Só os tokens existentes de `globals.css`. Todos são múltiplos de 4.

| Token | Value | Usage nesta fase |
|-------|-------|------------------|
| `--gx` (xs) | 4px | Gap do `.field` (rótulo → campo); gap entre nome e linha de resumo na lista de esportes |
| `--gs` (sm) | 8px | Gap entre botões de uma linha `.entry`; gap vertical da grade `.slots`; padding vertical de `.entry` e `.list .item` |
| `--gm` (md) | 16px | Padding horizontal de `.entry`; gap horizontal de `.slots`; gap entre campos de um formulário; padding de `.section` no mobile |
| `--gl` (lg) | 24px | Gap do trilho (herdado); `padding-right` do `select.input` (espaço da seta) |
| `--gxl` (xl) | 32px | Padding de `.section.roomy` a partir de 1024px (herdado) |
| `--section` (2xl) | 48px | Não usado nesta fase |
| 3xl (64px) | não é token | Altura por jogador no `--depth` do `.pitch.dense` (64px = 16 × 4) |

Exceções:
- **Alvos de toque:** botões de `.entry` ("Subir", "Descer", "Editar", "Salvar alteração", "Cancelar edição", "Desativar", "Reativar") têm `min-height: 44px`; `.check` já tem 44px; `select.input` herda a altura do `.input` existente (fora do contrato de espaçamento desta fase) + área de toque do rótulo inteiro (`label.field`), como os campos de texto existentes.
- **Contorno de foco:** 2px com `outline-offset: 2px` (igual às fases 1 a 3). `select.input:focus` usa o mesmo sublinhado em acento do `.input:focus`.
- **Largura do editor:** conteúdo das seções com `max-width: 640px` e `width: 100%`, como `/perfil`.
- **Campinho denso:** `.dot` de 32px (múltiplo de 4) e pílula de no máximo 48px; em campinho estreito (celular), no máximo 11% da largura, menos que o passo de 12,4% entre 6 colunas.

---

## Typography

Contrato da fase: **4 tamanhos (11, 14, 22, 28) e 2 pesos (400 e 500)**, os mesmos da fase 3. Todos já existem como classes.

| Role | Size | Weight | Line Height | Classe | Onde nesta fase |
|------|------|--------|-------------|--------|-----------------|
| Label | 11px | 500 | 14px (1.27), caixa alta, tracking 0.8px | `.label` / `.field > span` / `.tag` | Eyebrows e títulos de seção do editor ("01 // Nome e status"), rótulos de campo, siglas, "Ativo"/"Desativado", "OK"/"Falta", "Vaga 1" |
| Body | 14px | 400 | 21px (1.5) | corpo padrão (+ `.muted`) | Ajudas, resumo dos esportes na lista, alertas, status `aria-live`, opções do `select` |
| Body forte | 14px | 500 | 21px (1.5) | corpo com `font-weight: 500` | Nome do esporte na lista; nome da posição/habilidade na `.entry`; contagem ao vivo "5 titulares (goleiro + 1-2-1)" |
| Score | 22px | 500 | 28px (1.27), tracking -0.2px | `.headline-md` | Título "Cadastrar esporte" do card do trilho; título "Nova pelada semanal" (existe) |
| Heading | 28px | 500 | 32px (1.14), tracking -0.4px | `.headline` | `h1` "Esportes" em `/admin`; `h1` com o nome do esporte no editor |

**Herdados e sem alteração (fora do contrato):** `.btn` e `.btn-sm` (13px/600 e 11px/500 caixa alta), `.label-lg` e `.score` (13px/600) e os `.small` (12px) que já existem. A fase não cria texto novo em 12px, 13px ou 600.

Regras:
- Siglas sempre em caixa alta (guardadas assim; o servidor converte `ala` → `ALA`).
- Formação e contagens com `.num` (`4-4-2`, `11 titulares`, `03 times`).
- Nome do esporte no `h1` e nomes de posição/habilidade quebram linha (`overflow-wrap: anywhere`), nunca truncam. A pílula do campinho trunca com reticências (já é assim).
- Texto no código em sentence case; caixa alta só via CSS.
- Títulos de seção do editor são `h2.label.accent` (hierarquia correta sem aumentar o texto).

---

## Color

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `--surface` #F6F8FB | Fundo das páginas |
| Secondary (30%) | `--surface-container` #E2E8F0 / `--surface-low` #EDF2F7 | Cabeçalhos `.tinted`, card do trilho, hover das listas, `.tag-soft` |
| Ink | `--primary` #0F172A | `.tag-dark` "Ativo", opções pressionadas no painel de escalação, bordas fortes |
| Accent (10%) | `--accent` #007A52 | Apenas os elementos listados abaixo |
| Destructive | `--error` #DC2626 | Botões "Desativar" (`.btn.btn-sm.danger`), confirmação "Diminuir titulares" e `.alert` de erro |
| Desligado | `--outline` #64748B | Texto de itens desativados (`.entry.off`), "Falta" no checklist |
| Campinho | `--pitch` #0F6B3E, `--pitch-line` #A7F3D0, `--surface-lowest` #FFFFFF | Quadra e campo usam as mesmas cores; branco para foco e seleção sobre o verde (fase 2) |

Accent reservado para:
1. Os dois CTAs novos (`.btn.btn-accent`): **"Criar esporte"** (trilho de `/admin`) e **"Salvar formação"** (editor). Os outros botões de salvar do editor são `.btn.btn-dark` ("Salvar nome e status") ou `.btn.btn-sm.btn-dark` ("Adicionar posição", "Adicionar habilidade", "Salvar alteração" de linha) **(Claude's choice: uma só ação em acento por tela, a formação é o centro do editor)**.
2. Eyebrows e títulos de seção `.label.accent`: "Admin // Esportes ({NN})", "Novo esporte", "Admin // Esporte", "01 // Nome e status", "02 // Formação", "03 // Posições", "04 // Habilidades", "Admin" (em `/perfil`).
3. "OK" (`span.label.accent`) no checklist de ativação.
4. Contorno de foco por teclado fora do campinho e sublinhado de `.input:focus` / `select.input:focus`; `accent-color` de `.check` (checkbox e rádios).
5. Já existentes e sem mudança: ponto da marca, "Criar novo time" (eyebrow), "Time ativo // …", "Média do time", `.alert.ok`, CTAs das fases 2 e 3.

O acento **não** marca estado "Ativo" do esporte (isso é `.tag-dark`, tinta) nem item selecionado. O botão "Criar time" continua `.btn-dark`, como hoje.

---

## Campinho genérico (D-06, ESP-05)

`Pitch` deixa de ter coordenadas fixas. Recebe `lines: number[]` (só as linhas de linha, ex.: `[1, 2, 1]`), `goalkeeper: boolean`, `shape: 'quadra' | 'campo'` e `suggest: Record<number, string | null>` (sigla sugerida por vaga), além do que já recebe. Coordenadas calculadas por uma função pura (sugestão: `formationSpots(lines, goalkeeper)` em `src/lib/`, com teste), sem coordenada manual.

**Colunas do campinho:** `colunas = (goleiro ? [1] : []) + linhas`. Com goleiro, ele é uma coluna de 1 jogador à esquerda; sem goleiro, a primeira coluna é a linha de trás.

**Numeração das vagas:** coluna por coluna, da esquerda (goleiro, se houver; depois a linha de trás) para a direita (ataque); dentro de cada coluna, de cima para baixo. Futsal `1-2-1` + goleiro: vaga 1 goleiro, 2 fixo, 3 ala de cima, 4 ala de baixo, 5 pivô (igual à numeração de hoje). Vôlei `3-3` sem goleiro: vagas 1 a 3 na coluna de trás, 4 a 6 na da frente.

**Posição de cada vaga (x%, y%):**
- `k` = número de colunas, `i` = índice da coluna (0 a k−1): `x = 8 + i × 62 / (k − 1)`; com `k = 1`, `x = 39`.
- `n` = jogadores na coluna, `j` = índice na coluna (0 a n−1): `y = 50 + (j − (n − 1) / 2) × min(56, 78 / (n − 1))`; com `n = 1`, `y = 50`.
- Futsal (`1-2-1` + goleiro, 4 colunas) dá (8, 50), (28.7, 50), (49.3, 22), (49.3, 78), (70, 50): praticamente o desenho atual. O time ocupa da área até a entrada do ataque, como hoje.

**Formato (`shape`, escolhido pelo admin; Claude's choice: um campo `Desenho` no esporte, padrão Quadra):**

| Formato | Proporção | Marcações |
|---------|-----------|-----------|
| Quadra (`.pitch`) | `2 / 1` (atual) | As de hoje: linha do meio, círculo de 80px, áreas de 40×112px. **Futsal fica idêntico.** |
| Campo (`.pitch.campo`) | `3 / 2` | Linha do meio; círculo com `height: 24%; aspect-ratio: 1; width: auto`; grande área `.box` com `width: 14%; height: 56%`; pequena área `.goal` com `width: 5%; height: 28%`. Tudo em porcentagem, borda 2px `--pitch-line` |

**Densidade:** `.pitch.dense` quando há 5 ou mais colunas (contando o goleiro) **ou** alguma linha com 4 ou mais jogadores. O `style` recebe `--depth` = maior linha. Futsal (4 colunas, no máximo 2 por linha) **não** é denso.

**Rótulos das vagas:** o texto que hoje vem de `SLOT_POSITION` passa a vir de `suggest`. Vaga sem sugestão: no modo destino o círculo vago mostra o número da vaga (`.num`) em vez da sigla, e os nomes acessíveis omitem a posição ("Slot 3: vago.", "Mandar {nome} para o slot 3 (vago).").

**`aria-label`** do campinho só leitura: "Campinho com os titulares, formação {goleiro e 1-2-1}" (sem goleiro: "formação {3-3}"). Editável: "Campinho: titulares" (como hoje).

---

## Telas

### 1. Entrada no painel e acesso (D-01, ESP-01)

- **Quem não é admin** e abre `/admin` ou `/admin/esportes/...` recebe **404** (`notFound()`), sem dizer que a página existe **(Claude's choice)**. Sem login, o proxy já manda para `/login` (`/admin` não entra na lista `PUBLIC`).
- **Entrada:** só para admin, em `/perfil`, depois da seção 03: `section.section.roomy` com `h2.label.accent` "Admin" + `p.muted` "Esportes, posições e habilidades do app." + `a.btn` "Abrir painel admin" → `/admin`. Quem não é admin não recebe essa seção no HTML. O TopBar não muda (as 5 células já estão ocupadas) **(Claude's choice)**.
- **TopBar e barra inferior em `/admin`:** `TopBar` sem item atual; `BottomNav` sem item atual (o `current` passa a ser opcional). A célula "Futsal semanal" do TopBar (sem time) passa a dizer "Pelada semanal".

### 2. `/admin` — lista de esportes (ESP-02)

Layout `.workspace.w-8-4`, o mesmo de `/times`.

**Coluna principal (`div.main`):**
1. `section.section.strong.tinted.roomy`: `span.label.accent` "Admin // Esportes ({NN})" + `h1.headline` "Esportes".
2. `section.section.roomy`: alertas (`?ok=`/`?erro=` com códigos fixos, como `/perfil`) + `ul.list`, um `li > a` por esporte (`min-height: 44px`), ordem por `sort` e depois nome, link para `/admin/esportes/{key}`:
   - esquerda (`.stack-xs`, `min-width: 0`): nome do esporte (14px/500, quebra linha) + `span.muted.num` "5 titulares · goleiro + 1-2-1 · 4 posições · 7 habilidades" (sem goleiro: "6 titulares · 3-3 · …"; contando só os ativos);
   - direita (`.row`, gap 8px): `span.tag.tag-dark` **"Ativo"** ou `span.tag.tag-outline` **"Desativado"** + `span.label.muted.num` "{NN} times".

**Trilho (`aside.rail`):** `form.card.strong` (gap 16px), igual ao "Criar novo time":
1. `.stack-xs`: `span.label.accent` "Novo esporte" + `h2.headline-md` "Cadastrar esporte".
2. `label.field` "Nome" + `input.input` (`name="label"`, `minLength=2`, `maxLength=40`, `required`, placeholder "Ex.: Futebol society").
3. `label.field` "Formação" + `input.input` (`name="formation"`, `inputMode="text"`, `autoComplete="off"`, `required`, placeholder "Ex.: 2-3-1") + `p.muted` "Só os jogadores de linha, de trás para a frente, separados por hífen. Ex.: 1-2-1, 4-4-2."
4. `label.check`: checkbox `name="goalkeeper"` (marcado por padrão) + "Tem goleiro".
5. Alertas do formulário: `p.sr-only` `role="status"` `aria-live="polite"` sempre montado + `.alert` visível (padrão do editor).
6. Botão `.btn.btn-accent.btn-block` **"Criar esporte"**, pendente **"Criando…"** (`aria-disabled` durante o envio).

Envio manual (componente cliente `NewSportForm`, `onSubmit` + transição, como o editor): um erro (formação inválida, conferida antes de enviar; nome, letras ou esporte repetido, conferidos no servidor) aparece no card **sem limpar o que foi digitado** nem desmarcar "Tem goleiro" **(revisão WR-05)**.

Esporte novo nasce **desativado** e com desenho Quadra. Sucesso: redireciona para o editor com `.alert.ok` "Esporte criado. Cadastre posições e habilidades e depois ative." **(Claude's choice: um esporte sem posições nem habilidades não pode aparecer para quem cria time)**.

### 3. `/admin/esportes/[key]` — editor do esporte (ESP-02, ESP-03)

Coluna única: `main.grow` dentro do `.frame`, seções empilhadas, conteúdo de cada seção com `max-width: 640px` (como `/perfil`). Chave inexistente: 404.

**Cabeçalho — `section.section.strong.tinted.roomy`:**
1. `a.btn.btn-sm` "Voltar aos esportes" (→ `/admin`), primeiro item.
2. `span.label.accent` "Admin // Esporte" + `h1.headline` com o nome do esporte.
3. `.row` (gap 8px): `.tag.tag-dark` "Ativo" ou `.tag.tag-outline` "Desativado" + `.tag.tag-soft.num` "{N} times" + `span.label.muted` "Chave: {key}".

**Seção 01 — `section.section.roomy`, `<form>` próprio:**
1. `h2.label.accent` "01 // Nome e status".
2. `label.field` "Nome" + `input.input` (2 a 40 caracteres, `defaultValue` = nome atual).
3. `label.check`: checkbox `name="active"` + "Ativo" + `p.muted` abaixo: "Ativo: aparece para quem cria um time. Desativado: os times que já existem continuam funcionando; ninguém cria time novo com ele."
4. **Checklist de ativação** (só quando algo falta e o esporte está desativado): `ul.list` com três `li > .item`: texto ("Formação válida", "Pelo menos 1 posição ativa", "Pelo menos 1 habilidade ativa") + `span.label.accent` **"OK"** ou `span.label.muted` **"Falta"**. Enquanto falta algo, o checkbox "Ativo" fica `disabled` e a ajuda acrescenta "Complete a lista para ativar." (o servidor valida de novo).
5. Alertas + `SubmitButton` `.btn.btn-dark` **"Salvar nome e status"**, pendente **"Salvando…"**.
6. Desativar não pede confirmação: é reversível e a ajuda já explica o efeito **(Claude's choice)**.

**Seção 02 — `section.section.roomy`, `<form>` próprio (componente cliente, sugestão: `FormationEditor`):**
1. `h2.label.accent` "02 // Formação".
2. `label.field` "Formação" + `input.input` (`name="formation"`, `inputMode="text"`, `autoComplete="off"`, `spellCheck={false}`, placeholder "1-2-1", `aria-describedby` → ajuda e erro).
3. `p.muted` ajuda: "Só os jogadores de linha, de trás para a frente, separados por hífen. O goleiro conta à parte. Ex.: 1-2-1 (futsal), 4-4-2 (futebol), 3-3 (vôlei)."
4. `label.check`: checkbox `name="goalkeeper"` + **"Tem goleiro"** (marcado por padrão em esporte novo). Ajuda `p.muted`: "Com goleiro, a vaga 1 é dele e conta como mais um titular." **Com times usando o esporte, o checkbox fica `disabled`** e a ajuda acrescenta "Com times usando este esporte, o goleiro não pode ser ligado ou desligado." (o servidor recusa a mudança com o mesmo texto; sem times, continua livre) **(revisão WR-01: ligar ou desligar o goleiro renumeraria as vagas de linha, mas os jogadores ficam no número da vaga)**.
5. **Contagem ao vivo** — `p.num` (14px/500, `aria-live="polite"`): **"5 titulares (goleiro + 1-2-1)"**; sem goleiro: **"6 titulares (3-3)"**; 1 titular: "1 titular (…)". Atualiza a cada tecla e ao marcar/desmarcar "Tem goleiro". Com a formação inválida: `p.muted` "-- titulares" **(substitui a caixa `.stat` "Titulares")**.
6. `fieldset` sem borda com `legend.label.muted` "Desenho" + dois `label.check` com rádio: **"Quadra"** e **"Campo"**.
7. **Prévia** — `span.label.muted` "Prévia" + `Pitch` só leitura com a formação digitada, o goleiro, o desenho escolhido e as sugestões atuais. Cada vaga aparece como `.spot.empty`: círculo com a sigla sugerida (ou o número da vaga sem sugestão) e pílula "Vaga {n}". `role="img"`, `aria-label` "Prévia do campinho: {5} titulares, goleiro e {1-2-1}" (sem goleiro: "Prévia do campinho: {6} titulares, {3-3}"). Atualiza ao vivo (formação e "Tem goleiro"); com a formação inválida, a prévia mantém o último desenho válido e fica com `opacity: 0.5`.
8. **Sugestão por vaga (D-03)** — `span.label.muted` "Posição sugerida por vaga" + `p.muted` "Quem entra numa vaga sem ter posição recebe a sugerida." + `.slots` com um `label.field` por vaga: `span` "Vaga {n}" + `select.input` (`name="suggest.{n}"`) com "Sem sugestão" + as posições ativas na ordem do esporte, cada opção "{SIGLA} · {nome}". Uma sugestão gravada que aponta para posição desativada aparece como "Sem sugestão", mas salvar a formação não a apaga: ela só muda se o admin escolher outra opção na vaga, e volta a valer quando a posição for reativada **(revisão WR-06: "desativado some do app, não do banco")**. A grade cresce e encolhe com a formação; vagas novas começam em "Sem sugestão". Uma vaga que some enquanto o admin digita (ex.: passar por `1-2` a caminho de `1-2-1`) e volta antes de salvar recupera a sugestão que tinha **(revisão WR-02)**. Sem posições ativas: em vez da grade, `p.muted` "Cadastre posições na seção 03 para sugerir uma por vaga." Ligar ou desligar "Tem goleiro" (só sem times, ver item 4) renumera as vagas: as sugestões já escolhidas acompanham a vaga de linha (não o número); ao desligar, a sugestão do goleiro fica guardada e volta para a vaga 1 se ele for ligado de novo (sem sugestão guardada, a vaga 1 entra como "Sem sugestão") **(Claude's choice; revisão WR-02)**.
9. Erro de formação (`p.alert`, `role="alert"`, id ligado ao `aria-describedby`): aparece ao sair do campo ou ao enviar, não a cada tecla; some assim que a formação volta a ser válida **(Claude's choice)**.
10. Alertas do envio (`p.sr-only` `role="status"` `aria-live="polite"` sempre montado + `.alert`/`.alert.ok` visível com `aria-hidden`, como nas seções 03 e 04; revisão IN-04) + `SubmitButton` `.btn.btn-accent.btn-block` **"Salvar formação"**, pendente **"Salvando…"**. Salva formação, "Tem goleiro", desenho e sugestões juntos. O servidor lê e valida tudo antes de gravar; grava a formação e depois as sugestões. Se só as sugestões falharem, o alerta diz que a formação foi salva e as sugestões não, e a página é revalidada de qualquer jeito **(revisão WR-03)**.
11. **Menos titulares com times existentes:** se o novo total (linhas + goleiro) é menor que o atual e algum time do esporte tem alguém nas vagas que somem ({X} na pergunta = só esses times, contados por `sport_teams_over`; revisão IN-01), o botão abre a confirmação inline (`ConfirmInline`, ver Copywriting) no lugar dele. Enter no campo da formação abre a mesma confirmação (foco em "Manter {M} titulares"; revisão IN-03). Depois de confirmar, o foco vai para "Salvar formação". Confirmar manda os jogadores das vagas que deixam de existir para o banco, em todos os times do esporte **(Claude's choice: não travar a edição; o dono reescala depois)**. Mais titulares ou mesma soma com linhas diferentes: salva direto; os jogadores mantêm o número da vaga.

**Seção 03 — Posições (`section.section.roomy`):**
1. `h2.label.accent` "03 // Posições" + `p.muted` "A sigla aparece no campinho e no elenco e não muda depois de criada."
2. Status da seção: `p.sr-only` `role="status"` `aria-live="polite"` sempre montado + `.alert`/`.alert.ok` visíveis (padrão da fase 3).
3. `ul.list` com um `li.entry` por posição, na ordem do esporte (ativas e desativadas juntas, na ordem):
   - esquerda (`.row`, `flex-wrap: nowrap`, `min-width: 0`): `span.num.muted` ordem ("01") + `span.tag.tag-soft` sigla + nome (14px/500, quebra linha) + `span.tag.tag-outline` **"Desativada"** se for o caso (linha em `.entry.off`);
   - direita (`.row`, gap 8px; no mobile desce para a linha de baixo pelo `flex-wrap`): `button.btn.btn-sm` **"Subir"** e **"Descer"** (`aria-label` "Subir {nome}" / "Descer {nome}"; o primeiro não tem "Subir" ativo e o último não tem "Descer" ativo: `aria-disabled="true"`) + `button.btn.btn-sm` **"Editar"**.
   - Subir/descer salvam na hora (sem botão salvar), com os botões em `aria-disabled` durante o envio. O foco fica no mesmo botão da linha que se moveu; se ele ficou inativo (chegou ao topo ou ao fim), o foco vai para o outro botão de ordem da mesma linha.
4. **Editar** troca a linha, no mesmo lugar, por um `<form>` (`.stack`): `span.tag.tag-soft` sigla (só leitura) + `label.field` "Nome" + `input.input` (2 a 30 caracteres) + `.row` com `button.btn.btn-sm.btn-dark` **"Salvar alteração"**, `button.btn.btn-sm` **"Cancelar edição"** e, separado à direita, `button.btn.btn-sm.danger` **"Desativar"** (ou `button.btn.btn-sm` **"Reativar"** numa desativada). O foco vai para o campo Nome; Cancelar e Esc voltam à linha e devolvem o foco a "Editar". Só uma linha em edição por vez.
5. **Adicionar** — abaixo da lista, `form.row` (`align-items: flex-end`): `label.field` "Sigla" + `input.input.short` (`maxLength=4`, `autoCapitalize="characters"`, placeholder "ALA") + `label.field.grow` "Nome" + `input.input` (placeholder "Ala") + `SubmitButton` `.btn.btn-sm.btn-dark` **"Adicionar posição"** (`min-height: 44px`), pendente **"Adicionando…"**. Depois do sucesso, os campos limpam e o foco volta para "Sigla". Com 12 posições ativas, o formulário dá lugar a `p.muted` "Limite de 12 posições ativas. Desative uma para criar outra." **(Claude's choice: o painel de escalação mostra 4 por linha; 12 cabem em 3 linhas)**.
6. Lista vazia: estado vazio da Copywriting no lugar da `ul`.

**Seção 04 — Habilidades (`section.section.roomy`):** mesmo padrão da seção 03, com estas diferenças:
- `h2.label.accent` "04 // Habilidades" + `p.muted` "Na ordem desta lista, as habilidades aparecem na autoavaliação, na avaliação dos colegas e na ficha."
- Linha: ordem + `span.tag.tag-soft` sigla curta (só se existir) + nome + "Desativada".
- Editar: `label.field` "Nome" (2 a 30) + `label.field` "Sigla curta (opcional)" + `input.input.short` (`maxLength=4`, placeholder "PAS"; vazio tira a sigla).
- Adicionar: "Nome" (placeholder "Passe") + "Sigla curta (opcional)" (mesmo rótulo da edição; revisão IN-06) + **"Adicionar habilidade"**. Limite: 12 habilidades ativas (o contrato da fase 3 cobre até 12).

### 4. `/times` — criar time com esporte (D-04, ESP-04)

No `form.card.strong` do trilho, entre o título e "Nome do time":
- `label.field` "Esporte" + `select.input` (`name="sport"`, `required`) com os esportes **ativos**, ordem por `sort`, opção "{nome} · {N} titulares"; selecionado: futsal (ou o primeiro ativo se futsal estiver desativado).
- `p.muted` "O esporte não muda depois."
- Sempre aparece, mesmo com um esporte ativo só **(Claude's choice: deixa claro que o time tem esporte e qual)**.
- Nenhum esporte ativo: o `select` dá lugar a `p.alert` "Nenhum esporte disponível agora. Tente mais tarde." e o botão "Criar time" fica `disabled`.
- Falha ao ler os esportes (rede, RLS): o `select` dá lugar a `p.alert` "Não foi possível carregar os esportes. Recarregue a página." e "Criar time" fica `disabled` **(revisão IN-07: não confundir com "nenhum esporte ativo")**.
- O botão "Criar time" (`.btn.btn-dark.btn-block`) não muda.

Na lista de times (`ul.list`), a esquerda vira `.stack-xs` com o nome + `span.label.muted` com o esporte ("Futsal"); a direita continua "Abrir campinho".

### 5. `/times/[id]` — campinho, escalação e ficha pelo esporte (ESP-05)

- **Cabeçalho:** a tag "5v5 // {n} escalados" vira `"{T}v{T} // {n} escalados"` com `T` = titulares do esporte; ao lado das tags, `span.tag.tag-soft` com o nome do esporte.
- **Acima do campinho:** "Formação {formação do esporte}", só as linhas, como hoje (futsal continua "Formação 1-2-1"; vôlei "Formação 3-3").
- **Campinho:** `Pitch` genérico com linhas, desenho e sugestões do esporte (membro e dono).
- **Painel de escalação (`LineupBoard`):**
  - **Destino:** um `.btn.dest` por vaga (1 a T) + "Banco", grade de 3 colunas como hoje (com 15 vagas, 6 linhas; o painel já rola dentro de 70dvh). Linha 1 do botão: "{n} · {SIGLA}" com sugestão, "{n}" sem sugestão. Linha 2 sem mudança.
  - **Posição:** um botão por posição **ativa** do esporte, na ordem do esporte, grade de 4 colunas que quebra linha (`repeat(4, 1fr)`), `min-height: 44px`. Texto = sigla; `aria-label` "{SIGLA}, {nome}". Jogador com posição desativada: nenhum botão pressionado; a linha "Agora" continua mostrando a sigla dele.
  - Ao entrar numa vaga sem ter posição, o jogador recebe a sugestão da vaga; vaga sem sugestão não muda a posição.
  - Textos de sucesso e nomes acessíveis seguem os da fase 2, trocando a sigla fixa pela sugestão da vaga (e omitindo-a quando não há).
- **Ficha, autoavaliação e avaliação:** só as habilidades **ativas** do esporte do time, na ordem do admin (os componentes da fase 3 já aceitam a lista variável).

---

## Pontos focais

| Tela / estado | Ponto focal | Como se garante |
|---------------|-------------|-----------------|
| `/admin` | **A lista de esportes** com o estado Ativo/Desativado | Maior bloco da coluna principal; "Ativo" em `.tag-dark` é o único preenchimento escuro da linha |
| Editor, seção 02 | **A prévia do campinho** | Único bloco verde da tela, logo abaixo do campo; muda a cada tecla; "Salvar formação" é o único botão em acento |
| Editor, seções 03 e 04 | **As siglas** nas linhas | `.tag-soft` alinhadas à esquerda depois do número de ordem |
| `/times` (criar) | **O seletor "Esporte"** | Primeiro campo do card, antes do nome |
| `/times/[id]` | **Os rostos no campinho** (igual às fases anteriores) | Mesmo desenho; só a quantidade e o formato mudam |

---

## Copywriting Contract

Voz do DESIGN.md: direta, esportiva, pt-BR, sentence case. Termos fixos: **Esporte**, **Formação**, **Titulares**, **Vaga** (na configuração; o painel de escalação continua dizendo "slot", como na fase 2), **Posição**, **Habilidade**, **Sigla**, **Ativo / Desativado**.

| Element | Copy |
|---------|------|
| Primary CTA (`/admin`) | Criar esporte |
| Primary CTA (`/admin`, pendente) | Criando… |
| Primary CTA (editor) | Salvar formação |
| Primary CTA (editor, pendente) | Salvando… |
| Botões secundários do editor | Salvar nome e status · Adicionar posição · Adicionar habilidade · Salvar · Cancelar · Editar · Subir · Descer · Desativar · Reativar · Voltar aos esportes |
| Pendentes secundários | Salvando… · Adicionando… |
| Entrada em `/perfil` | Admin · Esportes, posições e habilidades do app. · Abrir painel admin |
| Eyebrows e títulos | Admin // Esportes ({NN}) · Esportes · Novo esporte · Cadastrar esporte · Admin // Esporte · 01 // Nome e status · 02 // Formação · 03 // Posições · 04 // Habilidades |
| Estado do esporte | Ativo / Desativado · {N} times · Chave: {key} |
| Resumo na lista | {T} titulares · {formação} · {P} posições · {H} habilidades |
| Ajuda do status | Ativo: aparece para quem cria um time. Desativado: os times que já existem continuam funcionando; ninguém cria time novo com ele. |
| Checklist de ativação | Formação válida · Pelo menos 1 posição ativa · Pelo menos 1 habilidade ativa · OK / Falta · Complete a lista para ativar. |
| Ajuda da formação | Só os jogadores de linha, de trás para a frente, separados por hífen. O goleiro conta à parte. Ex.: 1-2-1 (futsal), 4-4-2 (futebol), 3-3 (vôlei). |
| Ajuda da formação (card de criação) | Só os jogadores de linha, de trás para a frente, separados por hífen. Ex.: 1-2-1, 4-4-2. |
| Goleiro | Tem goleiro · Com goleiro, a vaga 1 é dele e conta como mais um titular. · (com times) Com times usando este esporte, o goleiro não pode ser ligado ou desligado. |
| Contagem ao vivo | {T} titulares (goleiro + {formação}) / {T} titulares ({formação}) / 1 titular ({formação}) / -- titulares |
| Desenho | Desenho · Quadra · Campo |
| Prévia | Prévia · Vaga {n} |
| Sugestão por vaga | Posição sugerida por vaga · Quem entra numa vaga sem ter posição recebe a sugerida. · Sem sugestão · {SIGLA} · {nome} |
| Ajuda das posições | A sigla aparece no campinho e no elenco e não muda depois de criada. |
| Ajuda das habilidades | Na ordem desta lista, as habilidades aparecem na autoavaliação, na avaliação dos colegas e na ficha. |
| Campos | Nome · Formação · Sigla · Sigla curta (opcional) · Esporte · Nome do time (existe) |
| Placeholders | Ex.: Futebol society · Ex.: 2-3-1 · 1-2-1 · ALA · Ala · Passe · PAS |
| Item desativado | Desativada |
| Limite | Limite de 12 posições ativas. Desative uma para criar outra. / Limite de 12 habilidades ativas. Desative uma para criar outra. |
| Seletor ao criar time | Esporte · {nome} · {N} titulares · O esporte não muda depois. |
| Esporte na lista de times | {nome do esporte} |
| Tag do time | {T}v{T} // {n} escalados |
| Formação no campinho | Formação {formação} |
| Sucesso: esporte criado | Esporte criado. Cadastre posições e habilidades e depois ative. |
| Sucesso: nome e status | Nome e status salvos. |
| Sucesso: ativado | {Esporte} ativado. Quem cria time já pode escolher. |
| Sucesso: desativado | {Esporte} desativado. Os times que já existem continuam funcionando. |
| Sucesso: formação | Formação salva: {formação}, {T} titulares. |
| Sucesso: posição | Posição {SIGLA} adicionada. / Posição {SIGLA} salva. / Posição {SIGLA} reativada. |
| Sucesso: posição desativada | Posição {SIGLA} desativada. Quem já tem essa posição continua com ela. |
| Sucesso: habilidade | Habilidade {nome} adicionada. / Habilidade {nome} salva. |
| Sucesso: habilidade desativada | Habilidade {nome} desativada. Ela some das avaliações; as notas ficam guardadas. |
| Sucesso: habilidade reativada | Habilidade {nome} reativada. As notas antigas voltam a contar. |
| Sucesso: ordem | {Nome} foi para o {n}º lugar. |
| Aviso: lista "Times por esporte" cortada | Mostrando {n} de {T} times: a lista para em 1000. A contagem de cada esporte inclui todos. (`p.muted` abaixo do título; o título e cada grupo usam as contagens de `sport_team_counts`; revisão IN-08) |
| Empty state heading (`/admin` sem esportes) | Nenhum esporte ainda |
| Empty state body (`/admin` sem esportes) | Cadastre o primeiro esporte no formulário "Novo esporte". |
| Empty state (sem posições) | Nenhuma posição ainda. Adicione a primeira abaixo, ex.: GOL · Goleiro. |
| Empty state (sem habilidades) | Nenhuma habilidade ainda. Adicione a primeira abaixo, ex.: Passe · PAS. |
| Empty state (sugestões sem posições) | Cadastre posições na seção 03 para sugerir uma por vaga. |
| Empty state (criar time sem esporte ativo) | Nenhum esporte disponível agora. Tente mais tarde. |
| Error: leitura dos esportes em `/times` | Não foi possível carregar os esportes. Recarregue a página. |
| Error: formação vazia | Escreva a formação, ex.: 1-2-1. |
| Error: formação com outros caracteres | Use só números separados por hífen, ex.: 4-4-2. |
| Error: linha fora da faixa | Cada linha vai de 1 a 6 jogadores. |
| Error: linhas demais | Use no máximo 5 linhas. |
| Error: titulares demais | A formação passa de 15 titulares. |
| Error: nome do esporte | O nome vai de 2 a 40 caracteres. |
| Error: nome repetido | Já existe um esporte com esse nome. |
| Error: sigla inválida | A sigla tem de 2 a 4 letras, sem acento. |
| Error: sigla repetida | Já existe a posição {SIGLA} neste esporte. |
| Error: nome de posição ou habilidade | O nome vai de 2 a 30 caracteres. |
| Error: habilidade repetida | Já existe a habilidade {nome} neste esporte. |
| Error: ativar incompleto | Para ativar, o esporte precisa de formação válida, 1 posição e 1 habilidade ativas. |
| Error: desativar a última ativa | Um esporte ativo precisa de pelo menos 1 posição ativa. Desative o esporte antes. / Um esporte ativo precisa de pelo menos 1 habilidade ativa. Desative o esporte antes. |
| Error: formação salva sem as sugestões | A formação foi salva, mas as sugestões por vaga não. Confira as vagas e salve de novo. |
| Error: goleiro com times | Com times usando este esporte, o goleiro não pode ser ligado ou desligado. |
| Error: sem permissão (RLS) | Só o admin pode mudar os esportes. |
| Error: sessão expirada | Sua sessão expirou. Entre de novo. |
| Error: genérico | Não foi possível salvar. Verifique a conexão e tente de novo. |
| Error: criar time com esporte desativado | Esse esporte não está mais disponível. Escolha outro. |
| Destructive confirmation | Diminuir titulares: "Diminuir para {N} titulares? Em {X} times, quem está nas vagas {N+1} a {M} vai para o banco." com **Diminuir titulares** (confirma, `.danger`), **Manter {M} titulares** (cancela, recebe o foco); em andamento **Salvando…** |
| Destructive confirmation | Desativar (esporte, posição, habilidade): sem confirmação, é reversível; o efeito está na ajuda e no sucesso (ver acima) |

Erros e sucessos vindos da URL seguem o padrão de códigos fixos (`?erro=`/`?ok=` mapeados; o valor cru nunca é renderizado). Erros do banco viram texto fixo por SQLSTATE, como `lineupError`.

---

## Acessibilidade e teclado

- **`/admin`:** ordem de foco TopBar → lista de esportes → formulário do trilho. Links da lista com nome acessível completo: "{nome}, {ativo|desativado}, {T} titulares, {N} times".
- **Editor:** ordem de foco: "Voltar aos esportes" → seção 01 → formação → "Tem goleiro" → rádios do desenho (a contagem ao vivo não é focável) → selects das vagas → "Salvar formação" → seção 03 → seção 04. A prévia é `role="img"`, fora da ordem de foco.
- **Formação:** `aria-describedby` com a ajuda e o erro; `aria-invalid="true"` enquanto o erro aparece. A contagem "{T} titulares (…)" anuncia a mudança (`aria-live="polite"`), inclusive ao marcar/desmarcar "Tem goleiro"; o erro usa `role="alert"` só ao sair do campo ou ao enviar.
- **Listas editáveis:** cada `li.entry` tem os botões com nomes completos ("Subir Ala", "Descer Ala", "Editar Ala", "Desativar Ala"). O formulário de edição tem `aria-label` "Editar {nome}". Esc no formulário cancela. Os anúncios de sucesso/erro saem da região `sr-only` sempre montada da seção (padrão da fase 3); os `.alert` visíveis repetem o texto com `aria-hidden="true"`.
- **Envio:** os botões ficam com `aria-disabled` (nunca `disabled`, que tira o foco), como no painel de escalação; os campos ficam `readOnly`.
- **Rádios e checkbox:** nativos dentro de `label.check` (44px de altura). O checkbox "Ativo" desabilitado tem a ajuda ligada por `aria-describedby`.
- **`select`:** nativo, rótulo por `label.field`.
- **Painel de escalação:** nomes acessíveis da fase 2 com a sigla sugerida da vaga; sem sugestão, a parte da posição some.
- `prefers-reduced-motion` já zera transições. Sem sombras, gradientes, blur ou fundo escurecido.

---

## UI Considerations

Considerações de estado resolvidas: 23 cobertas, 4 por backstop, 0 sem resolução.

| Category | Element(s) | Status | Resolution / Reason |
|----------|------------|--------|---------------------|
| error | Acesso a `/admin` sem ser admin | ✅ covered | Usuário logado que não é admin recebe 404 em `/admin` e no editor; a seção "Admin" de `/perfil` não existe no HTML dele; escrita direta nas tabelas é recusada pelo banco e vira "Só o admin pode mudar os esportes." |
| empty | `/admin` sem esportes | ✅ covered | Mostra "Nenhum esporte ainda" com "Cadastre o primeiro esporte no formulário \"Novo esporte\"." |
| empty | Esporte sem posições / sem habilidades | ✅ covered | A seção mostra o estado vazio com exemplo e o formulário de adicionar logo abaixo; as sugestões por vaga mostram "Cadastre posições na seção 03…" |
| partial | Esporte novo incompleto | ✅ covered | Nasce desativado; o checklist mostra OK/Falta e o checkbox "Ativo" fica desabilitado até tudo estar OK; o servidor recusa com "Para ativar, o esporte precisa de…" |
| populated | Formação válida | ✅ covered | A contagem mostra "{T} titulares (goleiro + {formação})" ou "{T} titulares ({formação})" e a prévia desenha uma vaga por titular: com goleiro, a vaga 1 é dele e as de linha seguem de trás para a frente e de cima para baixo |
| zero-one-many | Esporte sem goleiro | ✅ covered | Com "Tem goleiro" desmarcado, titulares = soma das linhas, a vaga 1 é a primeira da linha de trás e o campinho não tem coluna de goleiro (ex.: vôlei 3-3 = 6 vagas em 2 colunas) |
| error | Formação inválida | ✅ covered | Vazia, com letras, linha com 0 ou mais de 6, mais de 5 linhas ou mais de 15 titulares (contando o goleiro) mostram a copy própria ao sair do campo; a contagem mostra "-- titulares" e a prévia fica no último desenho válido com opacidade 0.5 |
| zero-one-many | Linhas da formação | ✅ covered | 1 linha centraliza em x=39%; 1 jogador numa linha fica em y=50%; de 2 em diante as coordenadas seguem a fórmula do contrato |
| populated | Futsal sem mudança visual | ✅ covered | Futsal `1-2-1` com goleiro em Quadra tem as mesmas 5 vagas, numeração e marcações de hoje, sem `.dense` |
| zero-one-many | Sugestão por vaga | ✅ covered | A grade `.slots` tem uma vaga por titular e acompanha a formação; vaga sem sugestão mostra o número no campinho e não muda a posição de quem entra |
| partial | Diminuir titulares com times | ✅ covered | "Salvar formação" abre a confirmação "Diminuir para {N} titulares?…" com foco em "Manter {M} titulares"; confirmar manda para o banco quem está nas vagas que somem |
| populated | Reordenar posições e habilidades | ✅ covered | "Subir"/"Descer" salvam na hora, anunciam "{Nome} foi para o {n}º lugar." e o foco fica no botão da linha movida |
| partial | Item desativado | ✅ covered | Linha em `--outline` com tag "Desativada" e botão "Reativar"; posição desativada some dos botões de posição e das sugestões, quem já a tem continua com ela; habilidade desativada some da autoavaliação, da avaliação, da ficha e das médias |
| error | Sigla ou nome inválido / repetido | ✅ covered | Mostra a copy própria na seção e mantém o que foi digitado nos campos |
| overflow | Limite de 12 posições / habilidades ativas | ✅ covered | Com 12 ativas, o formulário de adicionar dá lugar a "Limite de 12 … ativas. Desative uma para criar outra." |
| error | Desativar a última posição/habilidade de esporte ativo | ✅ covered | O servidor recusa com "Um esporte ativo precisa de pelo menos 1 … ativa. Desative o esporte antes." |
| populated | Criar time com esporte | ✅ covered | O card mostra "Esporte" com os esportes ativos ("Futsal · 5 titulares"), futsal pré-selecionado, e "O esporte não muda depois." |
| empty | Nenhum esporte ativo ao criar time | ✅ covered | O seletor dá lugar a "Nenhum esporte disponível agora. Tente mais tarde." e "Criar time" fica desabilitado |
| error | Esporte desativado entre abrir e enviar | ✅ covered | O envio mostra "Esse esporte não está mais disponível. Escolha outro." |
| populated | Time de outro esporte em `/times/[id]` | ✅ covered | A tag mostra "{T}v{T} // n escalados", o esporte aparece em `.tag-soft`, a formação é a do esporte, o painel tem T vagas + Banco e só as posições ativas do esporte |
| partial | Jogador com posição desativada | ✅ covered | Nenhum botão de posição pressionado; "Agora: … · {SIGLA} · …" continua mostrando a sigla |
| long-text | Nomes de esporte, posição e habilidade | ✅ covered | Quebram linha no `h1`, na lista e nas `.entry`; opções do `select` usam o texto nativo; a pílula do campinho trunca com reticências |
| loading | Salvamentos do painel | ✅ covered | Botões em `aria-disabled` e campos `readOnly` durante o envio, com o texto pendente ("Salvando…", "Criando…", "Adicionando…") |
| overflow | Campo `4-4-2` com goleiro e formação de 5 linhas + goleiro (6 colunas) em 360px | 🧪 backstop | Em 360×740, `.pitch.campo.dense` mostra 11 a 15 rostos de 32px sem um círculo cobrir outro; pílulas podem truncar, mas não ficam por cima dos círculos vizinhos (teste visual) |
| overflow | Linha com 6 jogadores | 🧪 backstop | Em 360×740, `--depth: 6` dá ao campinho 384px de altura e as 6 vagas da linha ficam separadas (teste visual) |
| overflow | Painel de escalação com 15 vagas no mobile | 🧪 backstop | Em 360×740, os 16 botões de destino rolam dentro de 70dvh e "Fechar" continua alcançável (teste visual) |
| overflow | `.entry` no mobile | 🧪 backstop | Em 360px, sigla e nome ficam na primeira linha e "Subir/Descer/Editar" descem para a segunda, cada um com 44px de altura (teste visual) |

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
