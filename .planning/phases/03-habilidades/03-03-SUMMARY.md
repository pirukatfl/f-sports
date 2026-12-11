---
phase: 03-habilidades
plan: 03
subsystem: avaliar / ratings
status: complete
tags: [habilidades, avaliar, peer-ratings, server-action, navegacao]
requires:
  - "03-01 migration (peer_ratings anônimas, insert/update with check, team_skill_averages) - aplicada pelo usuário em 2026-12-11"
  - "03-02 ratings.ts, SkillRatings, CSS da fase 3"
provides:
  - "savePeerRatings Server Action (upsert na PK + delete dos 'Não sei')"
  - "Rota privada /avaliar (time -> colega -> notas), mobile e desktop"
  - "BottomNav 'Avaliar' como link; TopBar com 'Avaliar' na 4ª célula e 'Sair' na célula do usuário"
affects: ["03-04 (o link 'Avaliar {nome}' da ficha aponta para /avaliar?time=…&colega=…)"]
tech-stack:
  added: []
  patterns:
    - "Formulário por colega remontado por key `${team}:${colega}` (sem estado vazando entre colegas)"
    - "useActionState disparado em startTransition a partir do onSubmit (mesmo padrão do SelfRatingForm)"
    - "Guarda no cliente (tudo 'Não sei' sem nota anterior) + backstop no servidor (nada gravado e nada apagado -> NOTHING_RATED)"
key-files:
  created:
    - src/app/avaliar/actions.ts
    - src/app/avaliar/PeerRatingForm.tsx
    - src/app/avaliar/page.tsx
  modified:
    - src/components/BottomNav.tsx
    - src/components/TopBar.tsx
    - src/app/globals.css
decisions:
  - "Seletor de time fica dentro da seção de cabeçalho da lista (depois do h1), não numa seção própria: mesma ordem de foco do UI-SPEC sem uma borda a mais"
  - "Nota da lista ('Nota NN') e 'Média time' usam overall() (média das notas por habilidade, arredondada uma vez), filtradas às habilidades do esporte do time"
  - "O delete dos 'Não sei' usa .select('skill') para saber se algo saiu; sem nada gravado e nada apagado a action devolve 'Dê nota a pelo menos uma habilidade.'"
metrics:
  duration: "~30 min"
  completed: 2026-12-11
actuals:
  tokens: 5900
  tasks: 2
  commits: 2
plan_head_before: e2b23338e6b2462ad354a72b3c28e027c4b735fb
plan_head_after: dd9be1c7db4d25e85771341a6621be4267718096
---

# Phase 3 Plan 03: Avaliar colegas (/avaliar + savePeerRatings) Summary

Rota privada `/avaliar`: escolhe o time pela URL, pelo cookie `fs_last_team` ou pelo primeiro time, lista os colegas (pendentes primeiro) e abre o formulário de notas de um colega. Esse formulário tem cabeçalho com "Auto dele", "Média time" e "Sua nota" ao vivo, mais uma linha por habilidade do esporte do time com a dica da autoavaliação. O envio passa pela Server Action `savePeerRatings`, que grava as notas com upsert na PK e apaga as marcadas "Não sei"; quem decide membro, autor e esporte é o RLS. A barra inferior e a TopBar ganharam a entrada "Avaliar".

## Tasks

| # | Task | Commit | Arquivos |
|---|------|--------|----------|
| 1 (tracer) | BottomNav Avaliar -> lista -> formulário -> savePeerRatings -> peer_ratings -> "Nota NN" | 5003f49 | src/app/avaliar/{actions.ts,PeerRatingForm.tsx,page.tsx}, src/components/BottomNav.tsx |
| 2 | Contrato completo de /avaliar + TopBar | dd9be1c | src/app/avaliar/{page.tsx,PeerRatingForm.tsx}, src/components/TopBar.tsx, src/app/globals.css |

## O que foi feito

- **savePeerRatings(teamId, ratedId, prev, form):** `getUser()` primeiro; `isUuid` nos dois ids; o próprio id é recusado com "Você não pode avaliar a si mesmo." antes de qualquer consulta; lê `teams.sport` (null -> texto do 42501) e as chaves das habilidades desse esporte; `parseRatings` só sobre essas chaves (inválido -> 23514). Faz upsert com `onConflict: 'team_id,rater_id,rated_id,skill'` e `updated_at` explícito. Os "Não sei" são apagados com `delete ... .select('skill')`. Erros passam pelo `ratingError` (texto fixo, nunca o texto do banco); no 23503 roda `revalidatePath('/avaliar')` antes de responder. No sucesso revalida `/avaliar` e `/times/{id}` e devolve `{ ok: true, cleared }`.
- **PeerRatingForm:** cabeçalho (`Voltar aos colegas` só no mobile, `Avaliando // nº NN · POS`, `h2` com `tabIndex={-1}` que recebe o foco ao montar, três `.stat`), `SkillRatings` com dicas, texto de escopo, alertas (`role="alert"` / `role="status"`), "Avaliar {próximo}" depois do sucesso, CTA "Enviar avaliação" / "Atualizar avaliação" / "Enviando…".
- **page.tsx:** `searchParams` e `cookies()` com await; membros com `profiles!team_members_user_id_fkey`; `peer_ratings` filtrado por `rater_id = user.id` (D-01); médias só de `team_skill_averages`; `?colega=` inválido é ignorado; estados vazios (sem time, só você, nenhum colega aberto no desktop); colunas alternadas abaixo de 1024px; seletor de time com `aria-current`; linhas com `colleagueLabel` como nome acessível.
- **BottomNav:** "Avaliar" virou `Link href="/avaliar"` com `current: 'avaliar'` (o "em breve" saiu).
- **TopBar:** a 4ª célula agora é o link "Avaliar"; o "Sair" da célula do usuário perdeu o `.mobile-only` e aparece em qualquer largura.

## Verificação

- `npm test`: 52/52.
- `npm run typecheck`: limpo.
- `npm run build`: compila, `/avaliar` sai como rota dinâmica (ver nota de ambiente).
- As duas cadeias automáticas do plano (Tasks 1 e 2) terminam com exit 0.
- Contagens de aceitação conferidas: `savePeerRatings` 1, `onConflict` 1, texto do banco 0, `SELF_RATE` 2, `revalidatePath('/avaliar')` 2, FK nomeada 1, `<PeerRatingForm key=` 1, `href="/avaliar"` 1 no BottomNav e 1 na TopBar, "em breve" 0, `'avaliar'` 2 no BottomNav e 2 na TopBar, `className="mobile-only"` 0 na TopBar, "Só você neste time por enquanto" 1, "Toque num nome da lista…" 1, `aria-current` 2 em page.tsx, "Auto dele" 1, `tabIndex={-1}` 1.
- Tracer gate: verificação automática rodada de novo de ponta a ponta e aprovada antes da Task 2.

### Pendente (humano, banco real)

Nada abaixo foi executado aqui, porque este ambiente não acessa o banco e só tem a anon key:
- Com duas contas: dar nota, mudar, apagar com "Não sei" e conferir o guard sem POST.
- `?colega=` com o próprio id e `?time=` desconhecido.
- Anonimato visto pela conta avaliada.
- Colunas em 360×740 e 1280px, seletor com 2 times, "Avaliar {próximo}", foco no nome.
- TopBar com "Avaliar" e "Sair".

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `.desktop-only` e `.mobile-only` perdiam para o `display` de `.workspace > .main` e de `.btn`**
- **Found during:** Task 2
- **Issue:** `.workspace > .main { display: flex }` tem especificidade (0,2,0) e vence `.desktop-only` (0,1,0). Assim, no mobile com um colega aberto, a lista continuaria visível. Já `.btn` é declarado depois do `.mobile-only` com a mesma especificidade, então "Voltar aos colegas" (`a.btn.btn-sm.mobile-only`) continuaria aparecendo no desktop.
- **Fix:** `globals.css` ganhou `.workspace > .desktop-only` no mesmo `@media (max-width: 1023px)` e `@media (min-width: 1024px) { .btn.mobile-only { display: none; } }`. Nenhuma classe nova foi criada; só as do UI-SPEC passaram a funcionar nesses elementos.
- **Files modified:** src/app/globals.css (fora do `files_modified` do plano; não é arquivo do 03-04)
- **Commit:** dd9be1c

**2. [Rule 2 - Correctness] Notas, dicas e médias filtradas às habilidades do esporte do time**
- **Found during:** Task 1
- **Issue:** `self_ratings`, as notas dadas pelo usuário e `team_skill_averages` poderiam trazer habilidades de outro esporte quando houver mais de um.
- **Fix:** esses dados passam pelo filtro `keys.includes(skill)` antes de calcular "Nota NN", "Auto dele", "Média time" e as dicas.
- **Commit:** 5003f49

### Nota de ambiente (não é mudança de código)

A worktree não tem `node_modules`, então foi criada uma junction para o `node_modules` do checkout principal; ela está no gitignore e não foi commitada. O `npm run build` só rodou com `turbopack.root` temporário no `next.config.ts`, que voltou ao original com `git checkout -- next.config.ts` logo depois de cada build e nunca foi commitado.

## Known Stubs

Nenhum.

## Threat Flags

Nenhuma superfície nova além do que o threat model cobre (T-03-16..21). `savePeerRatings` é o endpoint POST previsto, e as mitigações foram aplicadas como no plano. T-03-21 (inferência com 1-2 votos) continua aceito e "Média time" não é escondida.

## Self-Check: PASSED

- FOUND: src/app/avaliar/actions.ts, src/app/avaliar/PeerRatingForm.tsx, src/app/avaliar/page.tsx
- FOUND commits: 5003f49, dd9be1c
