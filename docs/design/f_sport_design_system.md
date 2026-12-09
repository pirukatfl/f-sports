---
name: "f-sport Tactical Spec System"
description: "Warm paper-grey Swiss sports specification system with carbon ink hairlines, Archivo display type, Geist Mono tabular metrics, and a single muted crimson accent for weekly futsal squads."
---

## Overview

**f-sport** é uma aplicação web responsiva feita para turmas de futsal semanais organizarem times, acompanharem autoavaliações e registrarem notas pós-jogo entre colegas. O visual combina a precisão técnica de uma ficha de especificação impressa com a nostalgia tática das telas de escalação do *International Superstar Soccer* (Super Nintendo).

A direção visual é limpa, arredondada e moderna em modo claro: papel cinza-quente como base, cartões com cantos suaves (`12px` a `24px`), pílulas para posições e ações rápidas, linhas finas de 1px dividindo listas e tabelas de atributos, e apenas um acento carmesim discreto para ações principais e destaques de comparação.

## Colors

O sistema usa uma base clara e vibrante em branco-gelo (`#F6F8FB`) com tinta azul-marinho profunda (`#0F172A`) para títulos e contornos, verde esmeralda vibrante (`#007A52`) como acento principal de energia esportiva e azul royal (`#1D4ED8`) + vermelho vivo (`#DC2626`) para diferenciar os dois times no campinho e nas tabelas de elenco.

- **Primary / Accent:** Verde esmeralda vibrante (`#007A52`) para CTAs principais, abas ativas e destaques de comparação.
- **Surfaces:** Branco-gelo (`surface`) e cinza-azulado suave (`surface-container`) com divisórias nítidas (`outline-variant`).
- **Campinho & Times:** Gramado vivo (`#0F6B3E`), Time A em vermelho vivo (`#DC2626`) e Time B em azul royal (`#1D4ED8`).

```yaml
colors:
  accent: "#007A52"
  on-accent: "#FFFFFF"
  pitch: "#0F6B3E"
  on-pitch: "#FFFFFF"
  pitch-line: "#A7F3D0"
  team-home: "#DC2626"
  on-team-home: "#FFFFFF"
  team-away: "#1D4ED8"
  on-team-away: "#FFFFFF"
  success: "#047857"
  on-success: "#FFFFFF"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  light:
    primary: "#0F172A"
    on-primary: "#FFFFFF"
    primary-container: "#E2E8F0"
    on-primary-container: "#0F172A"
    secondary: "#007A52"
    on-secondary: "#FFFFFF"
    secondary-container: "#D1FAE5"
    on-secondary-container: "#065F46"
    tertiary: "#D9480F"
    on-tertiary: "#0D0D0D"
    error: "#DC2626"
    on-error: "#FFFFFF"
    background: "#F6F8FB"
    on-background: "#0F172A"
    surface: "#F6F8FB"
    surface-dim: "#E2E8F0"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#EDF2F7"
    surface-container: "#E2E8F0"
    surface-container-high: "#CBD5E1"
    surface-container-highest: "#B8C4D4"
    on-surface: "#0F172A"
    surface-variant: "#E2E8F0"
    on-surface-variant: "#475569"
    outline: "#64748B"
    outline-variant: "#CBD5E1"
    inverse-surface: "#0F172A"
    inverse-on-surface: "#F8FAFC"
```

## Typography

A tipografia combina **Archivo** em peso regular/médio para manchetes e títulos de seção em caixa de sentença com **Geist Mono** para todo o corpo de texto, rótulos em caixa alta, tabelas de elenco, notas numéricas e botões. Todos os números de pontuação e médias usam `tabular-nums` para alinhamento vertical perfeito nas listas estilo *Superstar Soccer*.

```yaml
typography:
  display-lg:
    fontFamily: "Archivo"
    fontSize: 44px
    fontWeight: 400
    lineHeight: 48px
    letterSpacing: -0.8px
  display-lg-mobile:
    fontFamily: "Archivo"
    fontSize: 30px
    fontWeight: 400
    lineHeight: 34px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Archivo"
    fontSize: 28px
    fontWeight: 500
    lineHeight: 32px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Archivo"
    fontSize: 22px
    fontWeight: 500
    lineHeight: 28px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Archivo"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  body-md:
    fontFamily: "Geist Mono"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Geist Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Geist Mono"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.4px
  label-sm:
    fontFamily: "Geist Mono"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.8px
```

## Layout & Spacing

No desktop (`>= 1024px`), a aplicação usa um grid de 12 colunas com largura máxima de `1280px`, barra superior de 5 células com borda de 1px e divisão inferior 3:1 (74% área principal de campinho/tabelas à esquerda e 26% trilho lateral de filtros, troca de time e CTA à direita). No mobile (`390px`), o conteúdo empilha em coluna única com margem lateral de `16px`, mantendo a barra inferior fixa para alternar entre **Campinho**, **Times**, **Avaliar** e **Perfil**.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 16px
```

## Elevation & Depth

Plano absoluto sem sombras projetadas, desfoques (`backdrop-blur`) ou gradientes decorativos. A hierarquia é construída exclusivamente com mudança de tom entre superfícies (`surface` → `surface-container-low` → `surface-container`), bordas contínuas de `1px` em `outline-variant` e regras sólidas de `1px` em `on-surface` abaixo dos cabeçalhos de tabela.

## Shapes

Cantos arredondados e modernos em toda a interface: botões e inputs usam `10px` (`DEFAULT`) ou pílula (`full`), cartões e painéis usam `12px` (`md`) a `16px` (`lg`), o campinho e molduras maiores usam `16px` (`lg`) a `24px` (`xl`), e avatares, badges de posição e marcadores no campinho usam `rounded-full` para um visual contemporâneo e amigável.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Transições secas e imediatas, sem animações de entrada ou loops decorativos. Alterações de estado em botões, abas e sliders respondem em `100ms` com `ease-out` apenas em `opacity`, `color` e `background-color`. Respeita `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tom de voz:** Direto, esportivo e brasileiro ("resenha organizada"). Evita jargão corporativo ou inglês desnecessário.
- **Capitalização:** Sentence case em títulos e descrições; `UPPERCASE` em rótulos técnicos mono (`POS`, `GER`, `AUTO`, `MÉDIA`, `CONVIDAR`).
- **Terminologia fixa:** Use sempre **Time** (não "equipe" ou "clube"), **Pelada** (para o jogo semanal), **Autoavaliação** (nota que o próprio jogador se dá), **Média do time** (nota calculada pelos colegas daquele time) e **Campinho** (diagrama tático).
- **Botões com verbos:** "Entrar com Google", "Criar time", "Copiar link de convite", "Salvar minhas notas", "Enviar avaliação".
- **Números:** Notas sempre com uma casa decimal (`8.4`) ou escala inteira `0–99` estilo *Superstar Soccer* quando exibida na tabela de elenco, sempre com `tabular-nums`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Alert** → `@components/alert.html` — `alert-info`
- **Avatar** → `@components/avatar.html` — `avatar-image`, `avatar-editable`
- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-status`, `badge-success`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-accent`, `button-secondary`, `button-primary-disabled`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Checkbox** → `@components/checkbox.html` — `checkbox-standard`, `checkbox-group`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-error`, `input-field-icon`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Select** → `@components/select.html` — `select-native`, `select-custom`
- **Slider** → `@components/slider.html` — `slider-continuous`, `slider-discrete`, `slider-range`
- **Table** → `@components/table.html` — `table-standard`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`
- **Toggle** → `@components/toggle.html` — `toggle-standard`, `toggle-label`, `toggle-description`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
