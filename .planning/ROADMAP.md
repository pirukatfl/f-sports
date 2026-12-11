# Roadmap: F-sports

## Overview

A base já tem login, times, convite por link e a página do time com campinho e elenco. Este roadmap completa o produto do briefing em quatro fatias verticais: primeiro o perfil com foto (para o elenco ganhar rosto), depois a escalação feita pelo dono, em seguida as duas notas de habilidade, e por fim o polimento de PWA e a publicação em produção.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [ ] **Phase 1: Perfil com foto** - Editar nome, enviar foto e exibi-la nas listas; barra inferior mobile
- [ ] **Phase 2: Escalação** - Dono define posição, número e titulares com interação estilo menu de jogo
- [ ] **Phase 3: Habilidades** - Autoavaliação, avaliar colegas e exibir as duas notas por habilidade
- [ ] **Phase 4: Vários esportes e painel admin** - Esportes, habilidades, posições e titulares por esporte, editados no painel do Payload CMS
- [ ] **Phase 5: PWA e produção** - Instalação, ícones, tela offline e deploy na Vercel com Supabase de produção

## Phase Details

### Phase 1: Perfil com foto
**Goal**: O usuário tem nome e foto próprios, e a foto aparece ao lado do nome em todo lugar que lista jogadores
**Mode:** mvp
**Depends on**: Nothing (first phase)
**Requirements**: PERF-01, PERF-02, PERF-03, PERF-04
**Success Criteria** (what must be TRUE):
  1. Usuário abre "Meu perfil", troca o nome e vê o novo nome no elenco do time
  2. Usuário envia uma foto pelo celular e ela aparece no elenco, no campinho e na lista de times
  3. Usuário sem foto aparece com avatar de iniciais, sem imagem quebrada
  4. No mobile, a barra inferior leva a Campinho, Times, Avaliar e Perfil
**Plans**: 5/5 plans executed

Plans:
**Wave 1**
- [x] 01-01-PLAN.md — Nome editável: /perfil salva o nome e o TopBar leva ao perfil (walking skeleton) — wave 1
- [x] 01-02-PLAN.md — Regra do nome no banco, cadastro seguro e limites do bucket (migration aplicada por humano) — wave 1
- [x] 01-03-PLAN.md — Rostos: Avatar com 2 iniciais e fallback, foto no campinho — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 01-04-PLAN.md — Foto de perfil: enviar, trocar e remover em /perfil — wave 2

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 01-05-PLAN.md — Barra inferior mobile (Campinho, Times, Avaliar, Perfil) — wave 3
**UI hint**: yes

### Phase 2: Escalação
**Goal**: O dono monta a escalação do time (posição, número, titulares) e todos os membros veem o resultado no campinho
**Mode:** mvp
**Depends on**: Phase 1
**Requirements**: ESC-01, ESC-02, ESC-03, ESC-04, ESC-05, ESC-06
**Success Criteria** (what must be TRUE):
  1. Dono escolhe um jogador, define posição e número, e o elenco mostra os novos valores
  2. Dono coloca 5 jogadores como titulares (slots 1–5) e o campinho mostra cada um no seu lugar; os outros ficam no banco
  3. A escalação funciona por toque e por teclado, no fluxo "selecionar jogador → escolher destino"
  4. Um membro que não é dono vê a escalação mas não encontra controles de edição, e o banco rejeita alterações dele
  5. Dono remove um jogador e um jogador sai do time; o elenco atualiza
**Plans**: 5/5 plans executed

Plans:
**Wave 1**
- [x] 02-01-PLAN.md — Regras da escalação no banco: número único, dono só mexe em posição/número/slot, troca atômica, dono não sai, notas em cascata (migration aplicada por humano) — wave 1
- [x] 02-02-PLAN.md — Escalar titulares: selecionar jogador → destino no painel e no campinho, toque e teclado; membro sem controles (tracer) — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 02-03-PLAN.md — Posição e número da camisa no painel (único por time, mensagem "Número já usado por…") — wave 2
- [x] 02-04-PLAN.md — Sair do time com confirmação inline (membro) e mensagem em /times — wave 2

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 02-05-PLAN.md — Remover jogador do time com confirmação inline (dono) e suíte completa — wave 3
**UI hint**: yes

### Phase 3: Habilidades
**Goal**: Cada jogador tem duas notas por habilidade: a própria e a média dos colegas em cada time
**Mode:** mvp
**Depends on**: Phase 1
**Requirements**: HAB-01, HAB-02, HAB-03, HAB-04, HAB-05
**Success Criteria** (what must be TRUE):
  1. Usuário define a autoavaliação das 7 habilidades e a vê no perfil
  2. Usuário abre "Avaliar", escolhe um colega de um time, envia notas e consegue alterá-las depois
  3. Ninguém consegue avaliar a si mesmo nem alguém de fora dos seus times (bloqueado pela RLS)
  4. A ficha do jogador no time mostra, por habilidade, autoavaliação e média do time com o número de votos
  5. A nota geral no elenco reflete a média dos colegas naquele time, com uma casa decimal
**Plans**: TBD
**UI hint**: yes

### Phase 4: Vários esportes e painel admin
**Goal**: O app aceita vários esportes: um admin cadastra esportes, habilidades, posições e número de titulares no painel do Payload CMS (escolha do usuário em 2026-12-11), e cada time joga um esporte
**Notes**: Payload 3 roda dentro do app Next em /admin, com login próprio de admin e tabelas num schema Postgres separado (`payload`) do mesmo Supabase. Os esportes e habilidades editados no Payload são copiados por hooks para `public.sports`/`public.skills`, que o app lê com RLS. O usuário fornece a connection string do banco no .env.local. Hospedagem na Vercel: Payload usa a conexão em pool do Supabase (porta 6543) e migrations do Payload rodam no deploy (sem push em produção); uploads, se houver, vão para o Storage do Supabase.
**Mode:** mvp
**Depends on**: Phase 3
**Requirements**: ESP-01, ESP-02, ESP-03, ESP-04, ESP-05
**Success Criteria** (what must be TRUE):
  1. Um admin entra no painel do Payload em /admin e cria, edita e desativa esportes; usuários do app não acessam o painel e não conseguem escrever nas tabelas de esportes
  2. No painel, o admin define as habilidades, as posições e o número de titulares (e a formação) de cada esporte
  3. Ao criar um time, o dono escolhe o esporte; times antigos são futsal
  4. Campinho, escalação e avaliação usam as posições, o número de titulares e as habilidades do esporte do time
**Plans**: TBD
**UI hint**: yes

### Phase 5: PWA e produção
**Goal**: O app pode ser instalado no celular e está publicado para a pelada usar de verdade
**Mode:** mvp
**Depends on**: Phase 4
**Requirements**: PWA-01, PWA-02, PWA-03
**Success Criteria** (what must be TRUE):
  1. No Android e no iOS, o app pode ser adicionado à tela inicial com nome e ícone próprios
  2. Sem internet, o app abre uma tela offline em português
  3. A URL de produção na Vercel faz login com Google e email, e um link de convite gerado lá funciona em outro aparelho
**Plans**: TBD
**UI hint**: yes

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Perfil com foto | 5/5 | In Progress | - |
| 2. Escalação | 5/5 | In Progress | - |
| 3. Habilidades | 0/TBD | Not started | - |
| 4. Vários esportes e painel admin | 0/TBD | Not started | - |
| 5. PWA e produção | 0/TBD | Not started | - |
