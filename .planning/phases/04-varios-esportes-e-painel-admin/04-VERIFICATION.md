---
phase: 04-varios-esportes-e-painel-admin
verified: 2026-12-11T20:00:00Z
status: human_needed
score: 0/4 must-haves verified end-to-end (4/4 present and wired in code; 4 behavior-unverified)
covered_files:
  - ".planning/phases/04-varios-esportes-e-painel-admin/04-01-PLAN.md"
  - ".planning/phases/04-varios-esportes-e-painel-admin/04-01-SUMMARY.md"
  - ".planning/phases/04-varios-esportes-e-painel-admin/04-02-PLAN.md"
  - ".planning/phases/04-varios-esportes-e-painel-admin/04-02-SUMMARY.md"
  - ".planning/phases/04-varios-esportes-e-painel-admin/04-03-PLAN.md"
  - ".planning/phases/04-varios-esportes-e-painel-admin/04-03-SUMMARY.md"
  - ".planning/phases/04-varios-esportes-e-painel-admin/04-04-PLAN.md"
  - ".planning/phases/04-varios-esportes-e-painel-admin/04-04-SUMMARY.md"
  - ".planning/phases/04-varios-esportes-e-painel-admin/04-05-PLAN.md"
  - ".planning/phases/04-varios-esportes-e-painel-admin/04-05-SUMMARY.md"
  - "src/app/admin/NewSportForm.tsx"
  - "src/app/admin/actions.ts"
  - "src/app/admin/esportes/[key]/EntryList.tsx"
  - "src/app/admin/esportes/[key]/FormationEditor.tsx"
  - "src/app/admin/esportes/[key]/page.tsx"
  - "src/app/admin/page.tsx"
  - "src/app/avaliar/page.tsx"
  - "src/app/perfil/page.tsx"
  - "src/app/times/[id]/actions.ts"
  - "src/app/times/[id]/page.tsx"
  - "src/app/times/actions.ts"
  - "src/app/times/page.tsx"
  - "src/components/Pitch.tsx"
  - "src/lib/admin.ts"
  - "src/lib/formation.ts"
  - "src/lib/lineup.ts"
  - "src/lib/sports.ts"
  - "supabase/migrations/20261213000000_esportes.sql"
covered_digest: "v4:sha256:a5573c8b0c6173f2cc1e5bf29ed9483109a65fce123954f404a5a20b76d03050"
behavior_unverified: 4
overrides_applied: 0
behavior_unverified_items:
  - truth: "SC1 - admin abre /admin e cria, edita e desativa esportes; quem não é admin não acessa e o banco rejeita a escrita dele"
    test: "Rodar os blocos 3 e 4 de 04-verify.sql e abrir /admin e /admin/esportes/futsal com uma conta não-admin"
    expected: "3d false/0/0; 3e e 3f ERRO 42501; 3g nenhuma linha; 3h ERRO 42501; 4d, 4e, 4i, 4j ERRO 42501; não-admin recebe 404"
    why_human: "O usuário aplicou a migration e rodou as consultas, mas não informou a saída dos blocos; o 404 e a RLS só aparecem com banco e sessão reais"
  - truth: "SC2 - o admin define habilidades, posições, titulares e formação de cada esporte"
    test: "No navegador como admin: criar Vôlei 3-3 sem goleiro, adicionar posições e habilidades, editar, desativar, reordenar, diminuir titulares com times e confirmar"
    expected: "Contador e prévia ao vivo; confirmação só quando algum time perde titulares; quem estava na vaga que some vai para o banco; goleiro travado quando o esporte tem times"
    why_human: "Interação cliente + gatilho sync_sport_slots em times reais; nenhum teste exercita essa transição"
  - truth: "SC3 - ao criar um time o dono escolhe o esporte; times antigos são futsal"
    test: "Blocos 5a, 5b, 5c e 2d de 04-verify.sql; criar um time de Vôlei em /times; desativar o esporte entre abrir a página e enviar"
    expected: "5a e 5b ERRO 42501; 5c futsal | futsal; 2d só futsal; time novo mostra o esporte na lista; esporte desativado recusado com texto fixo"
    why_human: "Depende da saída do banco (não informada) e de duas abas com um admin alternando o status"
  - truth: "SC4 - campinho, escalação e avaliação usam posições, titulares e habilidades do esporte do time"
    test: "Blocos 6a-6f de 04-verify.sql; no navegador, time de futsal (regressão) e time de Vôlei 3-3; habilidade desativada some de /perfil e /avaliar; mobile 360x740"
    expected: "Futsal igual ao anterior (5 vagas, quadra, 1-2-1); vôlei desenha 6 vagas sem goleiro; 6a ERRO 22023, 6b/6c ERRO 23503, 6e ERRO 42501; sem sobreposição no celular"
    why_human: "Layout visual, regressão do futsal e invariantes de RLS/FK só se provam com o app e o banco reais"
human_verification:
  - test: "04-verify.sql, bloco 1 (pré-voo) e blocos 2a-2i (estrutura)"
    expected: "1a true; 2a futsal | Futsal | true | 1-2-1 | true | quadra | 5; 2b GOL/FIX/ALA/ALA/PIV; 2c quatro posições ativas; 2d só futsal; 2f prosecdef true exceto formation_sum; 2g false,true,false,false,false,false; 2h/2i colunas e policies listadas"
    why_human: "Saída dos blocos não informada pelo usuário"
  - test: "04-verify.sql, blocos 3a-3h (admin e quem não é admin)"
    expected: "3b o seu email; 3c true, total de times, 1; 3d false, 0, 0; 3e e 3f ERRO 42501; 3g nenhuma linha; 3h ERRO 42501"
    why_human: "O insert do admin foi rodado, mas o resultado não foi relatado"
  - test: "04-verify.sql, blocos 4a-4j, 5a-5c, 6a-6f (escrita do admin, times, escalação e notas)"
    expected: "4a false | 11 | 11; 4b e 4c ERRO 23514; 4d/4e/4i/4j ERRO 42501; 4f ZAG; 4g ERRO 23503; 4h ERRO 23505; 5a/5b ERRO 42501; 5c futsal | futsal; 6a ERRO 22023; 6b/6c ERRO 23503; 6d 2 + posição; 6e ERRO 42501; 6f ERRO 42501"
    why_human: "Cada bloco precisa ser lido contra o banco real"
  - test: "Regressão do futsal no navegador (dono e membro)"
    expected: "Campinho com 5 vagas em 1-2-1 + goleiro, tag 5v5, Formação 1-2-1, botões de posição na ordem GOL/FIX/ALA/PIV, fluxo selecionar jogador e destino por toque e teclado, membro sem controles"
    why_human: "Comparação visual com o comportamento anterior"
  - test: "Criar o esporte Vôlei 3-3 (sem goleiro) em /admin, ativar pelo checklist, criar um time de Vôlei"
    expected: "Checklist exige posição e habilidade ativas; campinho de 6 vagas; escalação e /avaliar usam as habilidades do vôlei"
    why_human: "Fluxo completo com admin e banco reais"
  - test: "Diminuir titulares (shrink) e banco"
    expected: "Confirmação inline só quando algum time tem jogador nas vagas que somem; depois de confirmar, esses jogadores vão para o banco em todos os times do esporte"
    why_human: "Efeito do gatilho sync_sport_slots em times reais; correções WR-01/WR-02/WR-03/WR-06 da revisão pedem conferência manual"
  - test: "Edição de posições e habilidades (adicionar, renomear, desativar, reativar, reordenar, duplicado, limite de 12)"
    expected: "Mensagens fixas em pt-BR, foco e anúncios corretos, desativado some de /perfil, /avaliar, ficha e botões de posição, e as notas voltam ao reativar"
    why_human: "Teclado, leitor de tela e dados reais"
  - test: "Não-admin recebe 404"
    expected: "/admin e /admin/esportes/futsal retornam 404 para a conta comum; /perfil não mostra a seção Admin; admin vê a seção e o link"
    why_human: "Precisa de uma segunda conta"
  - test: "Mobile (360x740) e teclado"
    expected: "Campo/formação densa e 12+ destinos sem sobreposição; alvos de toque e foco visíveis; barra inferior intacta"
    why_human: "Layout visual em viewport de celular"
---

# Phase 4: Vários esportes e painel admin - Verification Report

**Phase Goal:** O app aceita vários esportes: um admin cadastra esportes, habilidades, posições e número de titulares num painel próprio em /admin (sem Payload), e cada time joga um esporte.
**Verified:** 2026-12-11T20:00:00Z
**Status:** human_needed
**Re-verification:** No - initial verification

## Resumo

O código entrega o objetivo: a migration, as ações e páginas do painel, a criação de time por esporte e o campinho/escalação/avaliação por esporte existem, são substantivos e estão ligados entre si. `npm test` passa (94/94) e `npm run typecheck` passa. Nenhuma lacuna de código foi encontrada.

O que falta é prova de comportamento. O usuário aplicou a migration `20261213000000_esportes.sql` em 2026-12-11 e rodou o insert do admin e "as outras consultas", mas não relatou a saída dos blocos de `04-verify.sql`. Por isso as checagens em nível de banco (RLS, FKs, gatilho, constraints) ficam como UNCERTAIN e vão para verificação humana, junto com as checagens de navegador. Pelo ordenamento do Step 9 a fase é `human_needed`, não `passed`.

## Goal Achievement

### Observable Truths (ROADMAP Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Admin abre /admin e cria, edita e desativa esportes; quem não é admin não acessa e o banco rejeita escrita dele | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | Código: `requireAdmin()` (`src/lib/admin.ts`) chama `rpc('is_admin')` e dá `notFound()`; é a primeira instrução das 2 páginas e das 6 Server Actions exportadas de `src/app/admin/actions.ts` (`grep` mostra 7 chamadas: createSport, saveSportStatus, saveFormation, addEntry, saveEntry, setEntryActive, moveEntry). Migration: `admins` sem grant de escrita, `is_admin()` definer com `search_path=''`, policies de insert/update só com `is_admin()`, grants de coluna restritos, sem delete. Sem service role. Falta: saída do `04-verify.sql` 3x/4x e o 404 real. |
| 2 | O admin define habilidades, posições e número de titulares (e formação) de cada esporte | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `FormationEditor.tsx` (contagem ao vivo, prévia com `Pitch`, quadra/campo, sugestão por vaga, confirmação de redução) → `saveFormation`; `EntryList.tsx` → `addEntry/saveEntry/setEntryActive/moveEntry`. `starters` é coluna gerada (soma das linhas + goleiro); `sync_sport_slots` mantém as vagas. 94 testes de lógica pura (`tests/sports.test.mjs`, `tests/formation.test.mjs`) passam. Falta: o fluxo no navegador (Vôlei 3-3, shrink e banco, edição) e o efeito do gatilho em times reais. |
| 3 | Ao criar um time, o dono escolhe o esporte; times antigos são futsal | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `/times` tem o select de esportes ativos (futsal pré-selecionado); `createTeam(form)` lê `sport`, valida o formato e insere `{ name, sport }`; 42501 vira `?erro=esporte`. Migration: policy "cria time próprio" exige esporte ativo; `team_members.sport` é preenchido a partir dos times existentes (futsal). Falta: blocos 5a-5c e 2d do `04-verify.sql` e a criação real de um time de Vôlei. |
| 4 | Campinho, escalação e avaliação usam as posições, o número de titulares e as habilidades do esporte do time | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `times/[id]/page.tsx` lê `sports`, `positions`, `sport_slots` do esporte do time e monta `sportConfig`; lança erro em vez de cair para futsal. `Pitch.tsx` usa `formationSpots`; `lineup.ts` sem constantes do futsal (nenhum `SLOT_POSITION`/`STARTERS` em `src`). `/avaliar` e `/perfil` filtram `.eq('active', true)` (3 de 4 pontos de leitura e 2 actions). `set_lineup_slot` lê `sport_slots`; `peer_ratings` exige habilidade ativa. Falta: regressão visual do futsal, vôlei e mobile. |

**Score:** 0/4 verificadas de ponta a ponta; 4/4 presentes e ligadas no código (4 sem prova de comportamento).

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `supabase/migrations/20261213000000_esportes.sql` | Esquema, RLS e funções | ✓ VERIFIED (código) | 276 linhas, transação única, `notify pgrst` no fim. Aplicada pelo usuário; saída do conferir não relatada. |
| `.planning/.../04-verify.sql` | Pré-voo e conferência | ✓ VERIFIED | 360 linhas, blocos 0-6. |
| `CLAUDE.md` | Domínio multi-esporte | ✓ VERIFIED | Descreve `admins`, `is_admin()`, `sports`, `positions`, `sport_slots`, `/admin`. |
| `src/lib/formation.ts`, `tests/formation.test.mjs` | Contrato de formação | ✓ VERIFIED | Testes passam. O verificador automático acusou "Missing export: formationError" (ver Info). |
| `src/lib/sports.ts`, `tests/sports.test.mjs` | Contrato do admin | ✓ VERIFIED | Testes passam. Acusou `renumberSuggestions` ausente (substituída na revisão, ver Info). |
| `src/lib/admin.ts` | Portão admin | ✓ VERIFIED | `requireAdmin()`; `isAdmin` planejado foi removido (sem uso). |
| `src/components/Pitch.tsx`, `src/lib/lineup.ts` | Campinho e escalação por esporte | ✓ VERIFIED | Ligados em `LineupBoard`, `times/[id]/page.tsx`, `login/page.tsx`. |
| `src/app/admin/page.tsx`, `NewSportForm.tsx`, `actions.ts` | Lista, criação, ações | ✓ VERIFIED | Wired; ver Key Links. |
| `src/app/admin/esportes/[key]/{page,FormationEditor,EntryList}.tsx` | Editor do esporte | ✓ VERIFIED | Wired; ver Key Links. |
| `src/app/times/{page,actions}.ts(x)`, `avaliar`, `perfil` | Time por esporte, habilidades ativas | ✓ VERIFIED | Wired. |

`verify.artifacts`: planos 04-01, 04-04 e 04-05 passam 100%; 04-02 e 04-03 reportam 3 itens "Missing export/pattern" que são nomes planejados e depois substituídos (não são stubs).

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `times/[id]/page.tsx` | `formation.ts` | `sportConfig(...)` | WIRED | `verify.key-links` 04-02: 4/4 |
| `Pitch.tsx` | `formation.ts` | `formationSpots`, `isDense`, `depthOf` | WIRED | idem |
| `admin/page.tsx` | migration | `rpc('sport_team_counts')`, `rpc('teams_by_sport')` | WIRED | 04-03: 4/4 |
| `admin/actions.ts` | `admin.ts` | `requireAdmin()` em toda action | WIRED | 7 chamadas |
| `times/page.tsx` | `times/actions.ts` | `form action={createTeam}` com `name` e `sport` | WIRED | 04-04: 3/3 |
| `times/actions.ts` | migration | policy "cria time próprio" → 42501 → `?erro=esporte` | WIRED | idem |
| `FormationEditor.tsx` | `admin/actions.ts` | `saveFormation(sportKey, FormData)` | WIRED | 04-05: 4/4 |
| `admin/actions.ts` | migration | `sport_teams_over`, `sync_sport_slots` | WIRED | idem |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `times/[id]/page.tsx` | `sport` (SportConfig) | `sports`/`positions`/`sport_slots` por `team.sport` | Sim; erro lança, sem fallback | ✓ FLOWING |
| `times/[id]/page.tsx` | `skills` | `skills` ativas do esporte do time | Sim | ✓ FLOWING |
| `admin/page.tsx` | lista de esportes, contagens | `sports` + RPCs definer | Sim | ✓ FLOWING |
| `FormationEditor.tsx` | formação, sugestões | `sports` + `sport_slots` (todas, inclusive posições inativas) | Sim | ✓ FLOWING |
| `times/page.tsx` | opções do select | `sports` (`active`, `sort`) | Sim | ✓ FLOWING |
| `/perfil`, `/avaliar` | habilidades | `skills` com `.eq('active', true)` | Sim | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Suite de testes | `npm test` | 94 pass, 0 fail | ✓ PASS |
| Tipos | `npm run typecheck` | `tsc --noEmit` sem erros | ✓ PASS |
| Todas as ações do admin têm o portão | `grep requireAdmin src/app/admin/actions.ts` | 7 chamadas | ✓ PASS |
| Sem constantes do futsal em `src` | `grep SLOT_POSITION\|STARTERS` | nenhuma | ✓ PASS |
| Fluxos que dependem de banco ou navegador | n/a | não executados | ? SKIP (humano) |

`npm run build` não foi rodado nesta verificação; a revisão registrou build OK depois das correções.

### Probe Execution

Step 7c: SKIPPED (a fase não declara probes; a conferência de banco é o `04-verify.sql`, que o usuário roda no SQL Editor).

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| ESP-01 | 04-01, 04-03, 04-04 | Admin marcado no banco acessa /admin; não-admin não acessa nem escreve | ? NEEDS HUMAN | Código e RLS corretos; 404 e saída do banco não confirmados |
| ESP-02 | 04-01, 04-03, 04-05 | Admin cria, edita e desativa esportes (nome, titulares, formação) | ? NEEDS HUMAN | Código completo e testado em lógica; fluxo real não confirmado |
| ESP-03 | 04-01, 04-05 | Admin define habilidades e posições de cada esporte | ? NEEDS HUMAN | `EntryList` + 4 actions; fluxo real não confirmado |
| ESP-04 | 04-01, 04-04 | Dono escolhe o esporte ao criar o time; antigos são futsal | ? NEEDS HUMAN | Select, `createTeam`, policy e backfill presentes; blocos 5x/2d não confirmados |
| ESP-05 | 04-01, 04-02, 04-04 | Campinho, escalação e avaliação usam o esporte do time | ? NEEDS HUMAN | Leituras por esporte e filtro ativo presentes; regressão do futsal e vôlei não confirmados |

Sem requisitos órfãos: REQUIREMENTS.md mapeia só ESP-01..05 para a fase 4 e todos aparecem nos planos.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/` e a migration | - | `TBD`/`FIXME`/`XXX` | - | Nenhum encontrado |
| `supabase/migrations/20261213000000_esportes.sql`, `src/app/times/[id]/actions.ts` | 117-124 / 49-66 | WR-07: `active` não é imposto pelo banco em `team_members.position` nem em `self_ratings` | ⚠️ Warning (risco aceito pela revisão) | Só chamada direta ao PostgREST consegue gravar posição desativada; a UI e `setPosition` já checam |
| `src/app/admin/actions.ts` | 186-215 | `saveFormation` grava `sports` e depois `sport_slots` sem transação | ⚠️ Warning (decisão do orquestrador) | Janela entre as duas escritas; a mensagem diz "formação salva, sugestões não" e o cache é revalidado |
| `04-03-PLAN.md` | - | Exports planejados `isAdmin`, `renumberSuggestions`, `formationError` não existem mais | ℹ️ Info | Substituídos/removidos nas correções da revisão (`shiftSuggestions`, `visibleSuggestions`); sem uso restante |
| `.planning/ROADMAP.md`, `REQUIREMENTS.md` | - | Fase 4 ainda aparece "Not started"/"Pending", 0/TBD e planos sem `[x]` | ℹ️ Info | Só contabilidade dos artefatos; o orquestrador atualiza ao fechar a fase |

### Human Verification Required

Os 9 itens estão no frontmatter (`human_verification`) e agrupam: (1) saída dos blocos 1-6 de `04-verify.sql` (os blocos 2-6 não foram relatados); (2) regressão do futsal; (3) criar Vôlei 3-3; (4) shrink e banco; (5) edição de posições e habilidades; (6) não-admin recebe 404; (7) mobile e teclado. Os blocos `<human-check>` dos planos 04-02..04-05 (11 no total) são cobertos por esses itens.

### 1. 04-verify.sql, blocos 1-6

**Test:** Colar cada bloco no SQL Editor e comparar com o "esperado" escrito no próprio arquivo.
**Expected:** Os valores listados no frontmatter; os blocos com erro esperado terminam em ERRO com o SQLSTATE indicado.
**Why human:** O usuário aplicou a migration e rodou o insert do admin, mas não relatou a saída dos blocos.

### 2. Futsal, Vôlei 3-3, shrink e banco, edição, 404 e mobile

**Test:** Seguir os itens `human_verification` do frontmatter com uma conta admin e uma conta comum.
**Expected:** Futsal igual ao de antes; Vôlei 3-3 cria, ativa e escala 6 jogadores; shrink pede confirmação e manda para o banco; não-admin recebe 404; sem sobreposição em 360x740.
**Why human:** Interação, layout e dados reais.

### Gaps Summary

Nenhuma lacuna de código bloqueia o objetivo: todos os artefatos existem, são substantivos, estão ligados e os dados fluem de fontes reais do banco. Sem sobreposição de escopo com fases posteriores relevantes (04.1 e 04.2 tratam de sorteio e admin de usuários/times, não dos itens acima), então não há itens adiados. O status é `human_needed` porque nenhuma das quatro metas do ROADMAP tem prova de comportamento: a saída dos blocos de `04-verify.sql` não foi relatada e os fluxos de navegador não foram exercidos. Se algum bloco do SQL ou fluxo do navegador falhar, volte com o resultado e a fase passa a `gaps_found`.

---

_Verified: 2026-12-11T20:00:00Z_
_Verifier: Claude (gsd-verifier)_
