---
phase: "1"
slug: "perfil-com-foto"
status: approved
reviewed_at: "2026-12-10"
shadcn_initialized: false
preset: none
created: "2026-12-09"
---

# Phase 1 — UI Design Contract

> Contrato visual e de interação da fase 1 (Perfil com foto). Gerado pelo gsd-ui-researcher, verificado pelo gsd-ui-checker.
> Fontes, em ordem de precedência: `01-CONTEXT.md` (decisões D-01 a D-10) > `docs/DESIGN.md` > protótipos `03` e `02b` > `src/app/globals.css`.
> Itens marcados **(default escolhido pelo pesquisador — revisar)** não tinham resposta nas fontes. O dono do projeto não estava disponível nesta rodada.

---

## Design System

| Property | Value |
|----------|-------|
| Tool | none. O projeto proíbe Tailwind, UI kit e dependências novas (CLAUDE.md). Por isso o gate do shadcn não se aplica. |
| Preset | não se aplica |
| Component library | none. Usar CSS puro em `src/app/globals.css` e componentes próprios em `src/components/`. |
| Icon library | none. Usar **SVG inline próprio** (traço `currentColor`, 1.5px, viewBox 24, renderizado a 20px), no mesmo padrão do `GoogleIcon` em `src/app/login/page.tsx`. Os protótipos carregam Material Symbols por CDN, mas isso seria dependência externa e não entra. **(default escolhido pelo pesquisador — revisar)** |
| Font | Archivo (`--font-display`) para títulos e Geist Mono (`--font-mono`) para corpo e rótulos, as duas via `next/font` em `src/app/layout.tsx`. Nada muda aqui. |

### Ativos existentes a reutilizar (não é inventário de UI kit)

Com `Tool: none`, a seção `## Component Inventory` fica de fora, como manda o template. Os ativos abaixo são o design system local que a fase **deve** reutilizar antes de criar algo novo.

Enumerado por `grep -oE '^\.[a-z][a-z0-9-]*' src/app/globals.css | sort -u` (48 classes raiz) e por `ls src/components/*.tsx` (6 componentes) — design system local, sem pacote (não há versão a resolver) — 2026-12-09.

A tabela abaixo é uma lista **não exaustiva** de ativos conhecidos, não uma allowlist fechada. O executor pode usar qualquer outra classe ou componente que já exista em `globals.css` e `src/components/`, e conferir algo fora da tabela é o caminho esperado.

| Ativo | Onde | Uso nesta fase |
|-------|------|----------------|
| `.frame`, `.topbar`, `.grow` | globals.css | Estrutura da página `/perfil` (coluna única, sem `.rail`) |
| `.section` (`.strong`, `.tinted`, `.roomy`), `.stack`, `.stack-xs`, `.row`, `.between` | globals.css | Bloco de identidade e formulário |
| `.field > span + .input` | globals.css | Campo "Nome de exibição" |
| `.btn`, `.btn-accent`, `.btn-sm`, `.btn-block`, `.linkbtn` | globals.css | Botões "Salvar nome", "Trocar foto", "Remover foto" |
| `.alert`, `.alert.ok` | globals.css | Mensagens de erro e de sucesso |
| `.avatar`, `.avatar.sm` | globals.css | Base do avatar (ampliar, ver abaixo) |
| `.spot .dot`, `.spot .name` | globals.css | Rosto no campinho (ampliar, ver abaixo) |
| `.label`, `.muted`, `.accent`, `.headline`, `.num` | globals.css | Tipografia (`.small` de 12px **não** é usado nesta fase) |
| `Avatar` | src/components/Avatar.tsx | Ampliar: 2 iniciais, fallback quando `onError` dispara, tamanhos `sm`/padrão/`lg`, modo decorativo |
| `TopBar` | src/components/TopBar.tsx | Célula do usuário vira link para `/perfil`. Aceitar `current: 'perfil'` |
| `Pitch` | src/components/Pitch.tsx | Mostrar rosto (foto ou iniciais) no `.dot` e o número em selo |
| `RosterPanel` | src/components/RosterPanel.tsx | Já usa `Avatar`, então herda as 2 iniciais e o fallback sem mudança de layout |

### Classes novas permitidas nesta fase (só estas)

| Classe | Finalidade |
|--------|-----------|
| `.avatar.lg` | Avatar grande do bloco de identidade (64px no mobile, 80px a partir de 1024px) |
| `.spot .dot.face` + `.spot .no` | Rosto no campinho, com o número em selo |
| `.bottomnav` (+ filhos `a`, `[aria-disabled]`, `.soon`) | Barra inferior mobile |
| `.danger` | Cor de texto e borda destrutiva (`color: var(--error); border-color: var(--error)`), usada só nos botões "Remover foto" |
| `.sr-only` | Esconder o `<input type="file">` sem tirar o foco do teclado |

---

## Spacing Scale

Usar só os tokens existentes de `globals.css`. Todos são múltiplos de 4.

| Token | Value | Usage nesta fase |
|-------|-------|------------------|
| `--gx` (xs) | 4px | Gap entre ícone e rótulo na barra inferior; gap do `.field` e do `.stack-xs` |
| `--gs` (sm) | 8px | Gap entre os botões de foto; padding superior dos itens da barra inferior; gap entre avatar e nome nas listas |
| `--gm` (md) | 16px | Gap entre o avatar grande e o texto do bloco de identidade; padding de `.section` no mobile |
| `--gl` (lg) | 24px | Gap entre o bloco do formulário e o botão "Salvar nome" |
| `--gxl` (xl) | 32px | Padding de `.section.roomy` a partir de 1024px |
| `--section` (2xl) | 48px | Não usado nesta fase |
| 3xl (64px) | não é token | Só a altura da barra inferior (ver exceções) |

Exceções:
- **Barra inferior:** altura fixa de **64px** + `env(safe-area-inset-bottom)`. Cada item é alvo de toque de no mínimo 64×80px em tela de 320px. O conteúdo das páginas privadas ganha `padding-bottom: calc(64px + env(safe-area-inset-bottom))` abaixo de 1024px (`.frame:has(.bottomnav)`). Para o `env()` funcionar no iOS, o `viewport` em `layout.tsx` precisa de `viewportFit: 'cover'`.
- **Selo do número no campinho:** altura de 16px, `min-width` de 20px, padding horizontal de 4px. Fica deslocado `-4px` para baixo e `-8px` para a direita em relação ao `.dot`.
- **Ícones:** 20px.
- **Herdado e sem alteração:** o padding de `.spot .name` (0 4px).

---

## Typography

Contrato da fase: **3 tamanhos declarados (11, 14, 28) e 2 pesos (400 e 500)**. Somado ao único tamanho herdado (13px, ver abaixo), as telas da fase renderizam **no máximo 4 tamanhos**. Todos já existem como classes.

| Role | Size | Weight | Line Height | Classe | Onde |
|------|------|--------|-------------|--------|------|
| Label | 11px | 500 | 14px (1.27), caixa alta, tracking 0.8px | `.label` / `.field > span` | Eyebrows ("Meu perfil", "01 // Nome de exibição"), rótulos da barra inferior, "em breve", selo do número, iniciais de `.avatar`/`.avatar.sm` e do rosto no campinho |
| Body | 14px | 400 | 21px (1.5) | corpo padrão (+ `.muted` quando secundário) | Valor do input de nome, linha "Conectado via…", textos de ajuda, status "Enviando foto…", pergunta da confirmação inline, nomes nas listas, alertas |
| Heading | 28px | 500 | 32px (1.14), tracking -0.4px | `.headline` | Nome do usuário no bloco de identidade (`<h1>`) e iniciais dentro do `.avatar.lg` |

**Componentes herdados fora do contrato desta fase (sem nenhuma alteração):** `.btn` (e `.btn-sm`) e `.label-lg` continuam em 13px/600 caixa alta, como hoje em todo o app (botões, células do TopBar, `.score` do elenco). A fase não cria nem altera esse estilo. Os botões novos da fase ("Enviar foto", "Trocar foto", "Remover foto", "Manter foto", "Salvar nome"/"Salvando…") reutilizam `.btn` tal como está, por consistência com o resto do app; por isso a página renderiza 4 tamanhos (11, 13, 14, 28) e o peso 600 aparece apenas dentro de `.btn`/`.label-lg` herdados. No TopBar, a fase muda só a estrutura da célula do usuário (vira link), sem tocar na tipografia. Fora dos botões, qualquer texto novo usa apenas as 3 linhas da tabela.

**Mudança obrigatória no peso das iniciais:** como o `Avatar` é alterado nesta fase, `.avatar` passa de `font-weight: 600` para **500** (11px/500, mesma linha do Label). Assim nenhum estilo criado ou alterado pela fase usa 600.

O `.small` (12px) **não** é usado nesta fase. Textos secundários usam o corpo de 14px com `.muted`.

Regras:
- O nome no `<h1>` quebra linha com `overflow-wrap: anywhere` e nunca é truncado.
- Números (selo da camisa, contagem de times) levam `.num` (tabular-nums).
- As iniciais do `.avatar.lg` usam `font-family: var(--font-display)`, 28px/500.

---

## Color

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `--surface` #F6F8FB | Fundo da página, da barra inferior e do TopBar |
| Secondary (30%) | `--surface-container` #E2E8F0 / `--surface-low` #EDF2F7 | Bloco de identidade (`.section.tinted`), fundo do avatar de iniciais, hover (`--surface-low`) |
| Ink | `--primary` #0F172A | Item ativo da barra inferior (`aria-current="page"`), bordas fortes, selo do número no campinho |
| Accent (10%) | `--accent` #007A52 | Apenas os elementos listados abaixo |
| Destructive | `--error` #DC2626 | Texto do botão "Remover foto" e `.alert` de erro |

Accent reservado para:
1. O botão primário "Salvar nome" (`.btn-accent`), o único CTA de acento na tela.
2. Os eyebrows de seção (`.label.accent`): "Meu perfil" e "01 // Nome de exibição".
3. O sublinhado do input em foco (`.input:focus`, já existe).
4. O contorno de foco por teclado (`:focus-visible` / `:focus-within`): `outline: 2px solid var(--accent); outline-offset: 2px`. Vale para os itens da barra inferior, para o `<label>` que abre o seletor de foto e para os botões da página.
5. O ponto da marca (`.brand::before`, já existe) e o `.alert.ok` (fundo `--accent-container`, texto `--success`, já existe).

O acento **não** marca o item ativo da navegação. Item ativo usa `--primary` com texto `--on-primary`, igual ao `aria-current` do TopBar e ao protótipo 03.

Rosto no campinho: o `.dot` mantém `--team-home` #DC2626 como fundo das iniciais e borda de 1px `#fff`. O selo do número usa fundo `--primary`, texto `--on-primary` e borda de 1px `#fff`.

Item desabilitado ("Avaliar"): texto e ícone em `--outline` #64748B sobre `--surface` (cerca de 4.5:1), sem hover e `cursor: default`.

---

## Layouts e componentes

### 1. Rota `/perfil` ("Meu perfil"). Fonte: D-07, protótipo 03 (só o bloco de identidade)

Estrutura: `.frame` > `TopBar current="perfil"` > `main.grow` (coluna única, só o bloco de identidade e o formulário de nome, conforme D-07) > `BottomNav current="perfil"`. Não há `aside.rail` nem lista de times nesta tela; a contagem de times aparece só na linha mono "Conectado via… · Participa de N times". O conteúdo das duas seções tem `max-width: 640px` dentro da moldura, para o campo de nome não esticar em 1280px. **(default escolhido pelo pesquisador — revisar: largura de 640px)**

**Seção A: bloco de identidade** (`section.section.strong.tinted.roomy`)
- `.row` com gap de 16px e `flex-wrap: nowrap`, alinhada ao centro:
  - `Avatar size="lg"`: 64px no mobile e 80px a partir de 1024px, `border-radius: 50%`, borda de 1px `--on-surface`, `object-fit: cover`. Sem foto, mostra as iniciais (fundo `--surface-container`, texto `--on-surface`, Archivo 28px/500).
  - `.stack-xs`:
    - `span.label.accent`: "Meu perfil"
    - `h1.headline`: nome completo do perfil
    - `span.muted` (corpo de 14px): "Conectado via Google · Participa de 3 times" (ver copy)
- Logo abaixo, uma `.row` de 8px com os controles de foto (estado normal):
  - `<label class="btn btn-sm">` envolvendo `<input type="file" accept="image/jpeg,image/png,image/webp" class="sr-only">`. O texto é "Enviar foto" quando não há foto e "Trocar foto" quando há.
  - `button.btn.btn-sm.danger` com o texto "Remover foto". **Só aparece quando `avatar_url` não é null.** Abre a confirmação inline (ver item 6).
  - `p.muted` (corpo de 14px, ocupa a linha inteira): texto de ajuda da foto.
  - `p` com `role="status"` e `aria-live="polite"` (corpo de 14px): status do upload (vazio quando em repouso).
- Os alertas da foto (`.alert` / `.alert.ok`) aparecem dentro desta seção, abaixo dos controles.
- O protótipo 03 mostra "camisa · posição · pé" no eyebrow e "Minha nota geral" à direita. Os dois **ficam de fora** (D-01, D-07; a nota entra na fase 3).

**Seção B: nome de exibição** (`section.section.roomy`)
- `span.label.accent`: "01 // Nome de exibição"
- `<form>` (Server Action) com `.stack`:
  - `label.field` > `span` "Nome de exibição" + `input.input` com `name="name"`, `required`, `minLength={2}`, `maxLength={40}`, `autoComplete="name"`, `defaultValue` igual ao nome atual e placeholder `Ex.: Rafael Mendes`.
  - `p.muted` (corpo de 14px): "De 2 a 40 caracteres. É assim que o time vê você no elenco e no campinho."
  - `button.btn.btn-accent`: "Salvar nome". Ocupa a largura toda no mobile (`.btn-block` abaixo de 1024px); no desktop fica alinhado à direita, como no protótipo 03. **(default escolhido pelo pesquisador — revisar)**
  - **Estado pendente:** enquanto a Server Action roda, o botão fica `disabled` (opacidade 0.5, `cursor: progress`), com o texto "Salvando…" e `aria-disabled="true"`. Isso usa `useFormStatus` num pequeno componente cliente de botão de envio (React 19, sem dependência nova). Ao terminar, volta para "Salvar nome".
- Erro e sucesso do nome usam `?erro=` e `?ok=` na URL, como já faz `/times`. O alerta aparece acima do campo.

### 1a. Pontos focais

| Tela | Ponto focal | Como se garante |
|------|-------------|-----------------|
| `/perfil` | **Bloco de identidade: avatar grande + nome no `<h1>`** | É a primeira seção, com fundo `--surface-container` (`.tinted`) e borda inferior forte. O avatar de 64/80px e o `.headline` de 28px são os maiores elementos da tela. O único elemento com acento sólido ("Salvar nome") fica abaixo, na seção B, como ação secundária na hierarquia de leitura |
| `/times/[id]`, campinho | **Os 5 rostos titulares dentro do campinho** | Os círculos de 40px com foto ou iniciais (o maior elemento repetido sobre o verde `--pitch`), cada um com o selo do número e a pílula do nome. O elenco abaixo repete os rostos em 28px, como apoio |
| Barra inferior | Item ativo | Bloco sólido `--primary`, o único fundo escuro da barra |

### 2. `Avatar` (PERF-03, D-06)

| Variante | Tamanho | Iniciais | Onde |
|----------|---------|----------|------|
| `sm` | 24px | 11px/500 (era 600; muda nesta fase) | TopBar |
| padrão | 28px | 11px/500 (era 600; muda nesta fase) | Elenco (`RosterPanel`) |
| `lg` | 64px, ou 80px a partir de 1024px | Archivo 28px/500 | Bloco de identidade do `/perfil` |
| campinho | 40px (estilo do `.dot.face`) | 11px/500, branco sobre `--team-home` | `Pitch` |

- **Iniciais:** primeira letra da primeira palavra + primeira letra da última palavra do nome (depois do trim), em maiúsculas. Nome de uma palavra gera 1 letra. Nome vazio gera "?". Exemplos: "Rafael Canhoto Mendes" vira "RM"; "Dudu" vira "D".
- **Fallback:** se a `src` falhar (`onError`), troca para as iniciais na hora. Nunca exibir ícone de imagem quebrada. Por isso o `Avatar` precisa ser componente cliente pequeno, ou ter um subcomponente cliente só para a imagem.
- **Acessibilidade:** quando o nome aparece em texto ao lado (TopBar, elenco, campinho), o avatar é decorativo: `alt=""` e `aria-hidden="true"`. No bloco de identidade, a imagem usa `alt="Sua foto de perfil"` e as iniciais usam `aria-label="Sem foto: iniciais de {nome}"`. **(default escolhido pelo pesquisador — revisar)**
- Continuar com `<img>` puro (já há `eslint-disable`). Fotos do Google que já estão em `avatar_url` continuam aparecendo.

### 3. Rosto no campinho (`Pitch`, critério 2). Decisão de discricionariedade

Decisão: **a foto vai dentro do `.dot` e o número vai num selo**. Assim cada titular tem rosto, número e nome, que é o valor central do produto. **(default escolhido pelo pesquisador — revisar)**

- `.spot .dot.face`: 40px, `border-radius: 50%`, borda de 1px `#fff`, `overflow: hidden`, `position: relative`.
  - Com foto: `<img>` com `object-fit: cover` preenchendo o círculo.
  - Sem foto: iniciais (11px/500, `#fff`) sobre `--team-home`.
- `.spot .no`: selo absoluto sobre o canto inferior direito do `.dot` (offset de -4px/-8px), 16px de altura, `min-width` de 20px, `border-radius: 8px`, fundo `--primary`, texto `--on-primary` 11px/500 `.num`, borda de 1px `#fff`. O texto é o número com 2 dígitos ("09"). **Não aparece quando `number` é null.**
- `.spot .name`: sem alteração (primeiro nome em pílula `--primary`). Ganha `max-width: 96px; overflow: hidden; text-overflow: ellipsis` para nomes longos.
- O `.spot.empty` não muda: círculo tracejado de 40px com "--" e "vago", sem selo.
- O `role="img"` e o `aria-label` do campinho continuam iguais.

### 4. `TopBar` (D-08)

- A célula do usuário (a última) passa a ter um `<Link href="/perfil">` envolvendo `Avatar sm` + o primeiro nome. No `/perfil` esse link recebe `aria-current="page"` e fica no estilo ativo (`--primary`). O formulário "Sair" do mobile continua como **irmão** do link, nunca dentro dele (form dentro de link é HTML inválido).
- O primeiro nome tem `max-width: 120px` com reticências no mobile.
- `Props.current` ganha a opção `'perfil'`.

### 5. Barra inferior mobile `BottomNav` (PERF-04, D-09). Fonte: protótipos 03 e 02b

- `nav.bottomnav` com `aria-label="Navegação principal"`. Fica fixa embaixo (`position: fixed; inset-inline: 0; bottom: 0; z-index: 30`), com fundo `--surface`, borda superior de 1px `--on-surface`, `grid-template-columns: repeat(4, 1fr)`, altura de 64px e `padding-bottom: env(safe-area-inset-bottom)`.
- **Some a partir de 1024px** (`display: none`). Aparece só em páginas privadas (`/times`, `/times/[id]`, `/perfil`). Nunca em `/login` nem em `/convite/[token]`.
- Item (`a`): `display: flex; flex-direction: column; align-items: center; gap: 4px; padding-top: 8px`. Mostra o ícone SVG de 20px e, abaixo, o rótulo em `.label` (11px/500, caixa alta). Hover usa fundo `--surface-low`. O ativo (`aria-current="page"`) usa fundo `--primary` com texto e ícone `--on-primary`. Transição de 100ms ease-out (`--t-state`).
- Ordem e destinos:

| # | Rótulo | Ícone (SVG próprio) | Destino | Ativo quando |
|---|--------|---------------------|---------|--------------|
| 1 | Campinho | bola (círculo com pentágono) | último time aberto, senão o primeiro time, senão `/times` (critério do planejador, D-09) | rota `/times/[id]` |
| 2 | Times | duas silhuetas | `/times` | rota `/times` |
| 3 | Avaliar | três sliders | nenhum (desabilitado) | nunca, na fase 1 |
| 4 | Perfil | uma silhueta | `/perfil` | rota `/perfil` |

- **"Avaliar" desabilitado:** renderiza um `<span aria-disabled="true">` (não é link e não recebe foco), com cor `--outline`. Abaixo de "Avaliar" vem uma terceira linha `span.label.soon` com "em breve", também em `--outline`. O nome acessível fica "Avaliar, em breve". Os ícones e rótulos dos 4 itens ficam alinhados pelo topo (padding-top de 8px), e a linha extra só aparece nesse item.
- O desenho dos ícones é próprio, simples e sem cópia de jogos ou de bibliotecas.

### 6. Fluxo de foto (PERF-02, D-03, D-04, D-05)

1. O usuário toca em "Enviar foto" ou "Trocar foto" e abre o seletor nativo (no celular aparecem câmera e galeria).
2. Validação no cliente, antes de processar: o MIME do arquivo precisa ser exatamente `image/jpeg`, `image/png` ou `image/webp` (o mesmo conjunto do `accept`), e o arquivo precisa ter no máximo 5 MB. Se falhar, mostra `.alert` com a copy correspondente e não envia nada. No iPhone, o Safari converte fotos HEIC para JPEG quando o `accept` não inclui HEIC; se mesmo assim chegar outro tipo, vale o erro de formato.
3. O navegador recorta o quadrado central, redimensiona para 256×256 e converte para WebP via canvas. Se a decodificação falhar, mostra o alerta "Não deu para ler essa imagem…".
4. **Estado enviando:** o avatar grande já mostra a prévia local (URL do blob). Os botões de foto ficam `disabled` (opacidade 0.5, `cursor: progress`). O rótulo do botão vira "Enviando…" e o status mostra "Enviando foto…".
5. **Sucesso:** a página atualiza (`router.refresh()`), mostra `.alert.ok` com "Foto atualizada." e a nova foto aparece no TopBar.
6. **Falha:** o avatar volta para a imagem anterior (ou para as iniciais) e mostra `.alert` de erro. Os botões voltam ao normal.
7. O envio é **imediato** ao escolher o arquivo, sem botão "Salvar foto" separado. **(default escolhido pelo pesquisador — revisar)**

**Remover foto (destrutivo), com confirmação inline:**
1. Ao tocar em "Remover foto", a `.row` dos controles de foto é substituída, no mesmo lugar, por um bloco de confirmação: `p` (corpo de 14px) com a pergunta "Remover sua foto? Você volta a aparecer com as iniciais." e uma `.row` de 8px com dois botões:
   - `button.btn.btn-sm.danger`: **"Remover foto"** (confirma).
   - `button.btn.btn-sm`: **"Manter foto"** (cancela).
2. O foco do teclado vai para "Manter foto", a opção segura. O bloco tem `role="group"` com `aria-label="Confirmar remoção da foto"`.
3. **Manter foto:** o bloco volta aos controles normais, nada muda e o foco volta para o botão "Remover foto" original.
4. **Remover foto:** os dois botões ficam `disabled` e o confirmar mostra "Removendo…". Depois o app apaga o arquivo, grava `avatar_url = null`, volta para as iniciais, retorna aos controles normais (agora só com "Enviar foto") e mostra "Foto removida.". Em falha, volta aos controles normais com o `.alert` "Não foi possível remover a foto. Tente de novo."
5. Sem modal, sem `window.confirm`, sem sombra; o bloco usa o mesmo fundo `.tinted` da seção.

### 7. Onde a foto aparece (PERF-03)

| Lugar | Componente | Tamanho |
|-------|-----------|---------|
| TopBar, em todas as páginas privadas, inclusive `/times` | `Avatar sm` | 24px |
| Elenco do time | `RosterPanel` > `Avatar` | 28px |
| Campinho | `Pitch` > `.dot.face` | 40px |
| Meu perfil | `Avatar lg` | 64/80px |

Na lista `/times` (só nomes de time) **não** entram avatares de jogadores, seguindo a leitura adotada no CONTEXT. **(default escolhido pelo pesquisador — revisar; o planejador confirma)**

---

## Copywriting Contract

Voz do DESIGN.md: direta, esportiva, em pt-BR e em sentence case. CAIXA ALTA aparece só nos rótulos mono, via classe CSS; o texto no código fica em sentence case.

| Element | Copy |
|---------|------|
| Primary CTA | Salvar nome |
| Primary CTA (pendente) | Salvando… |
| Título da página (`<title>` / eyebrow) | Meu perfil |
| Rótulo do campo | Nome de exibição |
| Placeholder do campo | Ex.: Rafael Mendes |
| Ajuda do campo | De 2 a 40 caracteres. É assim que o time vê você no elenco e no campinho. |
| Botão de foto (sem foto) | Enviar foto |
| Botão de foto (com foto) | Trocar foto |
| Botão de foto (enviando) | Enviando… |
| Botão destrutivo | Remover foto |
| Ajuda da foto | JPG, PNG ou WebP até 5 MB. A foto é cortada em quadrado. |
| Status do upload (aria-live) | Enviando foto… |
| Linha de vínculo | Conectado via Google · Participa de 3 times / Conectado via e-mail · Participa de 1 time / Conectado via e-mail · Ainda sem times |
| Sucesso: nome | Nome salvo. |
| Sucesso: foto | Foto atualizada. |
| Sucesso: remoção | Foto removida. |
| Empty state heading (sem foto) | Não há título extra: o próprio `<h1>` com o nome continua como título, e o avatar mostra as iniciais |
| Empty state body (sem foto) | Botão "Enviar foto" + ajuda "JPG, PNG ou WebP até 5 MB. A foto é cortada em quadrado." (próximo passo: enviar uma foto) |
| Empty state (zero times) | Linha de vínculo termina em "Ainda sem times". Não há lista de times nesta tela (D-07) |
| Error: nome fora da regra | O nome precisa ter de 2 a 40 caracteres. |
| Error: falha ao salvar o nome | Não foi possível salvar o nome. Tente de novo. |
| Error: formato não aceito (MIME fora de JPG/PNG/WebP) | Formato não aceito. Escolha uma foto JPG, PNG ou WebP. |
| Error: arquivo acima de 5 MB | A foto passa de 5 MB. Escolha uma imagem menor. |
| Error: imagem ilegível (decode/canvas) | Não deu para ler essa imagem. Tente outra foto. |
| Error: falha no upload | Não foi possível enviar a foto. Verifique a conexão e tente de novo. |
| Error: falha ao remover | Não foi possível remover a foto. Tente de novo. |
| Destructive confirmation | Remover foto: confirmação inline "Remover sua foto? Você volta a aparecer com as iniciais." com os botões **Remover foto** (confirma) e **Manter foto** (cancela) |
| Confirmação: removendo | Removendo… |
| Barra inferior | Campinho · Times · Avaliar · Perfil |
| Barra inferior: item desabilitado | em breve |
| TopBar: link do usuário (aria-label) | Meu perfil |

Os termos fixos do DESIGN.md continuam valendo: **Time**, **Campinho**, **Meus times**. "Elenco" é usado na ajuda do campo.

---

## UI Considerations

Considerações de estado resolvidas: 13 cobertas, 2 por backstop, 0 sem resolução.

| Category | Element(s) | Status | Resolution / Reason |
|----------|------------|--------|---------------------|
| empty | Avatar sem foto (em todos os lugares) | ✅ covered | Usuário com `avatar_url` null aparece com 1 ou 2 iniciais (primeiro + último nome) no TopBar, no elenco, no campinho e no `/perfil`, sem imagem quebrada |
| error | Avatar com `src` que falha | ✅ covered | Quando `onError` dispara, o avatar troca para as iniciais na hora e nunca aparece o ícone de imagem quebrada |
| empty | Botão "Remover foto" | ✅ covered | "Remover foto" só aparece quando `avatar_url` não é null |
| partial | Confirmação inline de remoção | ✅ covered | Tocar em "Remover foto" troca os controles pela pergunta com "Remover foto" / "Manter foto"; o foco vai para "Manter foto", cancelar não muda nada e confirmar mostra "Removendo…" até terminar |
| loading | Upload de foto | ✅ covered | Durante o envio, a prévia local aparece no avatar grande, os botões ficam desabilitados, o botão mostra "Enviando…" e o status aria-live mostra "Enviando foto…" |
| error | Validação de arquivo (tipo, 5 MB, decode) | ✅ covered | Arquivo fora de JPG/PNG/WebP, acima de 5 MB ou ilegível mostra o `.alert` com a copy correspondente da Copywriting Contract, e nada é enviado |
| error | Falha de upload ou de remoção | ✅ covered | Em falha de rede ou de Storage, o avatar volta ao estado anterior e aparece o `.alert` correspondente |
| error | Nome inválido ou falha ao salvar | ✅ covered | Nome com menos de 2 ou mais de 40 caracteres (depois do trim) é recusado com "O nome precisa ter de 2 a 40 caracteres." e o valor digitado fica no campo |
| populated | Nome salvo e foto trocada | ✅ covered | Depois de salvar, o novo nome e a nova foto aparecem no TopBar e no elenco/campinho do time ao recarregar |
| long-text | Nome com 40 caracteres | ✅ covered | O `<h1>` do perfil quebra linha sem truncar. O nome no campinho trunca com reticências em 96px e o do TopBar em 120px. O elenco rola na horizontal dentro de `.table-wrap` |
| zero-one-many | "Participa de N times" (único lugar do `/perfil` que fala de times) | ✅ covered | 0 vira "Ainda sem times", 1 vira "Participa de 1 time" e 2 ou mais vira "Participa de N times" |
| partial | Campinho com titular sem número | ✅ covered | Titular com `number` null aparece com o rosto e sem o selo do número |
| overflow | Barra inferior cobrindo o conteúdo / safe area do iOS | 🧪 backstop | Abaixo de 1024px, o último elemento de cada página privada fica visível acima da barra de 64px + safe-area (teste visual em 360×740 e iPhone) |
| loading | Foto do Google lenta ou bloqueada | 🧪 backstop | Avatar com URL externa lenta mostra o fundo `--surface-container` até carregar e cai para as iniciais em erro (verificação visual) |
| loading | Envio do formulário de nome (pending) | ✅ covered | Enquanto a Server Action roda, o botão "Salvar nome" fica desabilitado com o texto "Salvando…" (`useFormStatus`) e volta a "Salvar nome" ao terminar |

---

## Interação e acessibilidade

- O `<input type="file">` fica escondido com `.sr-only` (nunca `display: none`) dentro do `<label class="btn">`. O label mostra o anel de foco com `:focus-within`, e o teclado (Tab + Enter/Espaço) abre o seletor.
- Os alertas de erro usam `role="alert"` (padrão já usado em `/times` e `/login`). Os de sucesso usam `role="status"`.
- O campo de nome tem rótulo visível ("Nome de exibição") ligado pelo `<label class="field">`.
- Os itens da barra inferior têm alvo mínimo de 64×80px. Não usar `title` como única pista; o texto "em breve" fica visível.
- Movimento: só a transição de 100ms em cor e fundo, e `prefers-reduced-motion` já zera as transições.
- Sem sombras, gradientes ou blur (princípio do DESIGN.md). O estado desabilitado usa só opacidade e cor.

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
