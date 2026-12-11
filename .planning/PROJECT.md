# F-sports

## What This Is

PWA de times de futsal: qualquer usuário cria um time, convida a galera por link e vê elenco e escalação num visual de ficha técnica inspirado nas listas de elenco dos jogos de futebol 16-bit (arte própria). Cada jogador tem foto no perfil e duas notas por habilidade: a autoavaliação e a média das notas dos colegas daquele time.

## Core Value

Montar o time e ver o elenco escalado no campinho, com foto, número, posição e nota de cada jogador, num link que qualquer pessoa da pelada consegue abrir e entrar.

## Requirements

### Validated

- ✓ Login com Google e cadastro/login com email e senha (Supabase Auth), callback, logout e rotas protegidas — base (PR 1)
- ✓ Usuário cria times e vira dono — base (PR 1)
- ✓ Membro gera link de convite; quem abre e faz login entra no time — base (PR 1)
- ✓ Página do time com campinho (5 titulares) e elenco no design system "Tactical Spec" — base (PR 1/PR 2)
- ✓ Schema completo com RLS: profiles, teams, team_members, team_invites, skills, self_ratings, peer_ratings, view team_skill_averages, bucket avatars — base

### Active

- [ ] Usuário edita o próprio nome e envia foto de perfil; a foto aparece ao lado do nome nas listas
- [ ] Dono do time define posição (GOL/FIX/ALA/PIV), número e titulares (slot 1–5) com interação estilo menu de jogo
- [ ] Usuário faz autoavaliação das habilidades (global, 1–10)
- [ ] Usuário avalia os colegas de cada time em que joga (1–10 por habilidade)
- [ ] Perfil/elenco mostram as duas notas por habilidade: autoavaliação e média do time
- [ ] App instalável (PWA) com ícones e tela offline, publicado na Vercel com Supabase de produção

### Out of Scope

- ~~Outros esportes~~ — entrou no escopo em 2026-12-11 (fase 4: vários esportes e painel admin, painel próprio em /admin, sem Payload, escolha do usuário)
- Torneios e campeonatos — fora do núcleo "montar time e avaliar"
- Agendamento de quadras — outro produto
- Chat — a conversa já acontece no grupo da pelada
- Copiar sprites, logos ou telas de jogos existentes — só inspiração, arte própria

## Context

- Brownfield: base Next.js 16 (App Router, `src/`), React 19, TypeScript strict, Supabase (Auth, Postgres com RLS, Storage `avatars`), PWA manual (`manifest.ts`, `public/sw.js`).
- Briefing do produto: `docs/BRIEFING.md`. Design system: `docs/DESIGN.md` + protótipos em `docs/design/prototipos/` (03 Perfil e autoavaliação e 05 Avaliar colegas ainda não aplicados; barra inferior mobile entra junto com Perfil e Avaliar).
- Habilidades fixas na tabela `skills`: Chute, Passe, Drible, Marcação, Velocidade, Físico, Goleiro.
- `team_skill_averages` já calcula média e número de votos por time/jogador/habilidade, respeitando RLS.
- Usuários escrevem e usam o app em português (pt-BR).

## Constraints

- **Tech stack**: Next.js + Supabase, CSS puro em `globals.css` — sem Tailwind, UI kit, ORM ou lib de estado (regra do `CLAUDE.md`).
- **Dependências**: nenhuma nova sem necessidade clara — código enxuto.
- **Segurança**: autorização vive no banco (RLS); toda tabela nova com RLS e policies na mesma migration; nunca usar service role no app.
- **Schema**: só muda via nova migration em `supabase/migrations/`, nunca editando uma aplicada.
- **Arquitetura**: Server Components e Server Actions por padrão; `'use client'` só com interação no navegador.
- **UI**: textos em pt-BR, seguindo `docs/DESIGN.md`.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Supabase para Auth, banco e storage | Login Google/email, RLS e bucket de fotos num serviço só | ✓ Good |
| Autoavaliação global, nota dos colegas por time | Briefing: duas pontuações, média separada em cada time | ✓ Good |
| Notas de 1 a 10 com uma casa decimal na exibição | Padrão do design system (`8.4`) | ✓ Good |
| Só o dono escala (posição, número, slot) | Policy "dono escala" já no schema | — Pending |
| Deploy na Vercel | Sugerido no briefing para Next.js | — Pending |
| Roadmap em fatias verticais (modo MVP) | Cada fase entrega uma tela de ponta a ponta | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-10 after initialization*
