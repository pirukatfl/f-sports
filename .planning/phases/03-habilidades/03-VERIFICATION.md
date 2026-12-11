---
phase: 03-habilidades
verified: 2026-12-11T18:00:00Z
status: human_needed
score: 5/8 must-haves verified
covered_files:
  - ".planning/phases/03-habilidades/03-01-PLAN.md"
  - ".planning/phases/03-habilidades/03-01-SUMMARY.md"
  - ".planning/phases/03-habilidades/03-02-PLAN.md"
  - ".planning/phases/03-habilidades/03-02-SUMMARY.md"
  - ".planning/phases/03-habilidades/03-03-PLAN.md"
  - ".planning/phases/03-habilidades/03-03-SUMMARY.md"
  - ".planning/phases/03-habilidades/03-04-PLAN.md"
  - ".planning/phases/03-habilidades/03-04-SUMMARY.md"
  - "src/app/avaliar/PeerRatingForm.tsx"
  - "src/app/avaliar/actions.ts"
  - "src/app/avaliar/page.tsx"
  - "src/app/error.tsx"
  - "src/app/globals.css"
  - "src/app/perfil/SelfRatingForm.tsx"
  - "src/app/perfil/actions.ts"
  - "src/app/perfil/page.tsx"
  - "src/app/times/[id]/LineupBoard.tsx"
  - "src/app/times/[id]/TeamRoster.tsx"
  - "src/app/times/[id]/page.tsx"
  - "src/components/BottomNav.tsx"
  - "src/components/PlayerSheet.tsx"
  - "src/components/RosterPanel.tsx"
  - "src/components/SkillRatings.tsx"
  - "src/components/TopBar.tsx"
  - "src/lib/ratings.ts"
  - "src/lib/types.ts"
  - "supabase/migrations/20261212000000_habilidades.sql"
  - "tests/ratings.test.mjs"
covered_digest: "v4:sha256:2a987ddfb9a07427bf092d000a31f14c49c14ea21657e28cdd5f526b9b9b018c"
behavior_unverified: 3
overrides_applied: 1
overrides:
  - must_have: "SC5 - A nota geral no elenco reflete a média dos colegas naquele time, como número inteiro (escala 40-99)"
    reason: "D-10/D-11 (03-CONTEXT.md, pedido do usuário em 2026-12-11, commit 461ff94): a nota exibida é a média dos colegas só das habilidades com 2+ votos; sem isso cai na autoavaliação com tag Auto (Time quando é a média). Segue inteira e '-' sem nenhuma nota. O texto do ROADMAP ainda não foi atualizado."
    accepted_by: "usuário (via pedido de ajuste pós-execução)"
    accepted_at: "2026-12-11T00:00:00Z"
re_verification:
  previous_status: human_needed
  previous_score: 2/7
  gaps_closed: []
  gaps_remaining: []
  regressions: []
behavior_unverified_items:
  - truth: "SC3 - Ninguém avalia a si mesmo nem alguém de fora dos seus times (RLS)"
    test: "Rodar no SQL Editor os blocos 1 a 4 de 03-verify.sql (os blocos 4a/4d esperam erro 23514/42501) e reportar os resultados; o pré-voo 1a/1b e os blocos 2a-2h da migration já aplicada também."
    expected: "Conforme as linhas 'esperado' de cada bloco de 03-verify.sql."
    why_human: "O usuário aplicou a migration em 2026-12-11 ('pronto'), mas nem o pré-voo nem os resultados de 03-verify.sql foram reportados; o texto da migration está correto, a aplicação das policies não está provada. A sessão com a segunda conta no navegador não exercita a RLS (a interface nem oferece avaliar a si mesmo ou alguém de fora)."
  - truth: "D-01 - Anonimato: nenhuma consulta de um membro devolve rater_id + score de outra pessoa"
    test: "Com duas contas no mesmo time: A avalia B; logada como B, consultar peer_ratings (cliente/REST) e team_skill_averages; logada como alguém de fora, consultar team_skill_averages do time."
    expected: "B vê 0 linhas de peer_ratings de A, vê só médias/votos; de fora vê 0 médias; anon recebe 42501. (Blocos 3a/3b/3c de 03-verify.sql.)"
    why_human: "O usuário usou duas contas pela interface, mas a interface nunca consulta peer_ratings de outros; só uma consulta direta (SQL Editor/REST) prova que o banco bloqueia."
  - truth: "CR-01 - Nota salva nunca é apagada sem 'Não sei' explícito (formulário de leitura falha/antiga)"
    test: "(a) abrir /avaliar?colega=X em duas abas, salvar 2 notas numa e enviar a outra tocando só 1 habilidade; (b) forçar falha da leitura (rede off) e ver a tela de erro em pt-BR em vez do formulário vazio."
    expected: "Nenhuma nota fora do que o usuário tocou é apagada; leitura falha mostra 'Não foi possível carregar esta página'."
    why_human: "O lado servidor (parseRatings: ausente = inalterada, c.* = apaga) tem teste; o caso de duas abas e a falha de leitura em tela só se veem no navegador, e o usuário não os mencionou."
human_verification:
  - test: "Resultados do banco (SC3/D-01): blocos 2a-2h, 3a-3c, 4a-4d de 03-verify.sql no SQL Editor (trocar TEAM_ID/OWNER_ID/MEMBER_ID/OUTSIDER_ID); pré-voo 1a/1b se ainda tiver."
    expected: "Linhas 'esperado' de cada bloco: check 40-99, view security_invoker, função security definer, grants, policies, 7 habilidades futsal, erros 23514/42501 onde indicado; B não lê peer_ratings de A; de fora não vê médias."
    why_human: "Resultados nunca foram reportados; o agente não escreve no banco do usuário."
  - test: "CR-01: duas abas no mesmo colega (salvar em uma, enviar na outra tocando uma habilidade); leitura falha (rede off) em /avaliar e /perfil."
    expected: "Só o tocado muda; falha mostra a tela de erro pt-BR, nunca formulário vazio."
    why_human: "Comportamento de navegador."
  - test: "Mobile e teclado: barra inferior (Avaliar ativo), lista -> colega -> 'Voltar aos colegas', ficha do membro (abre/fecha com Esc, foco volta ao botão), ficha dentro do LineupBoard do dono; teclado nos sliders (setas, Espaço em 'Não sei')."
    expected: "Layout de uma coluna por vez, alvos de 44px, ficha com 7 linhas Auto/Time/Votos."
    why_human: "Visual e acessibilidade; o usuário não mencionou."
---

# Phase 3: Habilidades Verification Report

**Phase Goal:** Cada jogador tem duas notas por habilidade: a própria e a média dos colegas em cada time
**Verified:** 2026-12-11T18:00:00Z
**Status:** human_needed
**Re-verification:** Sim - após o commit 461ff94 (média só com 2+ votos, fallback para autoavaliação com tag Time/Auto, D-10/D-11) e após a evidência humana do usuário (2026-12-11)

Resumo: o código da fase continua presente, substantivo e ligado de ponta a ponta, agora incluindo a regra D-10/D-11. `npm test` 57/57 e `npm run typecheck` limpos, sem mudança de árvore (git status limpo, nenhum commit feito aqui). Nenhum gap de código. Evidência humana nova: o usuário entrou com uma segunda conta Google, avaliou e viu a exibição Auto/Time, e disse "ok, funcionando"; isso fecha autoavaliação, avaliar colega e exibição da média. Seguem pendentes só provas que o navegador com a interface não dá: resultados de `03-verify.sql` (RLS e anonimato no banco), o caso CR-01 de duas abas/leitura falha e mobile/teclado. Por isso o status permanece `human_needed`, não `passed`.

## Goal Achievement

### Observable Truths

| #   | Truth | Status | Evidência |
| --- | ----- | ------ | --------- |
| 1 | SC1: define a autoavaliação das 7 habilidades e a vê no perfil | ✓ VERIFIED | Código: `perfil/page.tsx` lê `self_ratings` (erro lança), `saveSelfRatings` faz upsert + delete. Humano: o usuário testou a autoavaliação no navegador em 2026-12-11 ("ok, funcionando"). |
| 2 | SC2: abre Avaliar, escolhe colega, envia notas e altera depois | ✓ VERIFIED (humano) | Código: `/avaliar` + `savePeerRatings` (upsert `onConflict team_id,rater_id,rated_id,skill` + delete). Humano: o usuário, logado numa segunda conta, avaliou um colega e viu o resultado. Ressalva: a fala do usuário não detalha alterar/apagar nota; o efeito de reabrir/alterar é o mesmo upsert e o caso destrutivo está em CR-01. |
| 3 | SC3: ninguém avalia a si mesmo nem quem é de fora (RLS) | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | Migration: `check (rater_id <> rated_id)`, INSERT/UPDATE exigem `rater_id = auth.uid()`, `is_team_member`, rated é membro e habilidade é do esporte do time; a action recusa self-rate e não-membro. Resultados de `03-verify.sql` não reportados; a interface não tenta esses casos. |
| 4 | SC4: ficha mostra, por habilidade, autoavaliação e média do time com votos | ✓ VERIFIED | `PlayerSheet` (Habilidade/Auto/Time/Votos) alimentada por `buildSheet` (testado: `avg` só com `votes >= MIN_VOTES`, `votes` sempre presente); renderizada em `TeamRoster` e `LineupBoard`. Embed com FK nomeada (D-09). Exibição observada pelo usuário. |
| 5 | SC5: nota geral no elenco, inteira (40-99) | ✓ PASSED (override) | Override D-10/D-11: média só de habilidades com 2+ votos, senão autoavaliação com tag Auto/Time. `fmt()` arredonda, '-' sem nota; sem `toFixed` no `src`. O texto do ROADMAP (SC5) ainda diz "reflete a média dos colegas": atualizar na conclusão da fase. |
| 6 | D-01: anonimato (nenhum membro lê rater_id + score de outro) | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | Migration: SELECT de `peer_ratings` só `rater_id = auth.uid()`; `team_skill_stats()` `security definer`, `search_path = ''`, EXECUTE revogado de `public, anon`; view `security_invoker`. Telas só leem a view e as próprias notas. Falta consulta direta no banco com duas contas. |
| 7 | CR-01: nota salva não é apagada sem "Não sei" explícito | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `parseRatings` (ausente = inalterada, só `c.{key}` apaga) tem testes; `SkillRatings` emite `c.*` só se havia nota ou foi tocada; leitura falha lança e `src/app/error.tsx` captura. Duas abas/leitura falha não exercitados. |
| 8 | D-10/D-11: nota exibida = média (habilidades 2+ votos) ou autoavaliação, com tag Time/Auto | ✓ VERIFIED | `MIN_VOTES = 2`, `shownScore`, `countedAverages`, `buildSheet` em `src/lib/ratings.ts`; testes `buildSheet` (1 voto -> `avg: null`, `source: 'auto'`) e `shownScore e countedAverages` passam. Ligado em `times/[id]/page.tsx` (`players[].overall/source`, "Sua nota"), `RosterPanel` (tag via `SOURCE_LABEL`), `avaliar/page.tsx` e `perfil/page.tsx` (`countedAverages`). Humano: usuário viu a exibição Auto/Time. Ressalva: com duas contas cada pessoa recebe no máximo 1 voto, então o ramo "Time" (2+ votos) só tem prova de teste unitário, a menos que o usuário tenha usado uma terceira conta. |

**Score:** 5/8 verdades verificadas (inclui 1 override); 3 presentes e ligadas, comportamento não exercitado (SC3, D-01, CR-01).

### Deferred Items

Nenhum. Os itens pendentes não são cobertos por fase posterior (a fase 4 trata esportes/admin, a 5 PWA/produção).

### Required Artifacts

| Artifact | Expected | Status | Details |
| -------- | -------- | ------ | ------- |
| `supabase/migrations/20261212000000_habilidades.sql` | esportes, escala 40-99, notas anônimas, policies, `team_skill_stats()` | ✓ VERIFIED (arquivo) | Presente, sem mudança desde a verificação anterior; aplicação das policies sem resultado reportado. |
| `src/lib/ratings.ts` + `tests/ratings.test.mjs` | contrato puro testado, com D-10/D-11 | ✓ VERIFIED | 57/57 testes passam (inclui `shownScore e countedAverages`). |
| `src/components/SkillRatings.tsx`, `src/app/perfil/*` | autoavaliação | ✓ VERIFIED | Ligados em `/perfil`; usados pelo usuário. |
| `src/app/avaliar/*`, `TopBar`, `BottomNav` | fluxo Avaliar | ✓ VERIFIED | Rota privada; usada pelo usuário com segunda conta. |
| `PlayerSheet`, `RosterPanel`, `TeamRoster`, `LineupBoard`, `times/[id]/page.tsx`, `lib/types.ts` | ficha e nota exibida | ✓ VERIFIED | `Player.source` flui de `buildSheet` até `RosterPanel`; `PlayerSheet` mostra Média do time e Autoavaliação lado a lado (sem tag, ambos rotulados). |
| `src/app/error.tsx` | tela de erro pt-BR (CR-01) | ✓ VERIFIED | Existe, sem texto do erro. |

### Key Link Verification

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| `buildSheet` | `Player.overall/source` -> `RosterPanel` | `sheets[m.user_id].shown/source` em `times/[id]/page.tsx` | WIRED | Linhas 55-61 da página. |
| `/avaliar`, `/perfil` | `countedAverages` | média só de habilidades com 2+ votos | WIRED | Importado e usado nas duas páginas. |
| `/avaliar` e ficha | `team_skill_averages` | view `security_invoker` -> `team_skill_stats()` | WIRED | Nenhuma tela lê `peer_ratings` de outros; só `rater_id = user.id`. |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
| -------- | ------------- | ------ | ------------------ | ------ |
| `RosterPanel` | `p.overall`, `p.source` | `buildSheet(skills, self_ratings, team_skill_averages)` | Sim (consultas reais; observado pelo usuário) | ✓ FLOWING |
| `PlayerSheet` | `sheets` | idem | Sim | ✓ FLOWING |
| `SkillRatings` | `value` | `initialValues` de `self_ratings`/`peer_ratings`; leitura falha lança | Sim | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| Suíte de testes | `npm test` | 57 pass, 0 fail | ✓ PASS |
| Tipos | `npm run typecheck` | sem erros | ✓ PASS |
| Servidor/banco/duas contas | n/a | exige Supabase real; feito parcialmente pelo usuário | ? SKIP (humano) |

### Probe Execution

Nenhum probe declarado. `03-verify.sql` é roteiro manual do SQL Editor (não executado aqui: escreveria no banco do usuário).

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| ----------- | ----------- | ----------- | ------ | -------- |
| HAB-01 | 03-01, 03-02 | autoavaliação 40-99 por habilidade | ✓ SATISFIED | Código + check 40-99 + teste do usuário no navegador. |
| HAB-02 | 03-01, 03-03 | nota por habilidade a colegas do time, alterável | ✓ SATISFIED | Código + avaliação testada pelo usuário com segunda conta (alteração: mesmo upsert). |
| HAB-03 | 03-01, 03-03 | não avaliar a si mesmo nem quem não é do time | ? NEEDS HUMAN | RLS no texto da migration + action; resultados de `03-verify.sql` não reportados. |
| HAB-04 | 03-04 | ficha com autoavaliação e média com votos | ✓ SATISFIED | `PlayerSheet` + `buildSheet`; exibição vista pelo usuário. |
| HAB-05 | 03-04 | nota geral inteira, '-' sem nota | ✓ SATISFIED | `overall`/`fmt`/`shownScore` testados; D-02 + D-10. |

Sem requisitos órfãos: HAB-01..05 são os únicos mapeados à fase 3 e aparecem nos planos. HAB-06 (v2) foi antecipado na interface (mínimo 2) e anotado em REQUIREMENTS.md; falta endurecer no banco (opcional, migration).

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| `src/app/times/[id]/page.tsx` | ~18-30 | leituras de `team_skill_averages`/`self_ratings` sem checar `error` | ⚠️ Warning | Falha transitória mostra "-" no elenco/ficha; não destrutivo. |
| `src/app/avaliar/actions.ts`, `perfil/actions.ts` | n/a | upsert + delete não atômicos | ℹ️ Info | Mitigado: `PARTIAL_SAVE` + revalidate (WR-02, aceito). |
| Banco | n/a | médias de 1 voto ainda saem do banco (mínimo 2 só na interface) | ℹ️ Info | Um membro que consulte `team_skill_averages` direto vê a média de um único colega. Ligado a D-11; endurecer com migration é opcional. |
| Marcadores `TBD/FIXME/XXX/TODO/HACK` | n/a | nenhum em `src`, `tests` ou na migration | - | Sem bloqueio de dívida. |

### Human Verification Required

Concluído pelo usuário em 2026-12-11 ("ok, funcionando", segunda conta Google): autoavaliação (HAB-01), avaliar colega (HAB-02), exibição da média com tag Auto/Time (HAB-04/HAB-05, D-10/D-11).

Pendentes:

### 1. Resultados do banco (SC3, D-01, HAB-03)

**Test:** No SQL Editor, rodar os blocos 2a-2h, 3a-3c, 4a-4d de `.planning/phases/03-habilidades/03-verify.sql` (trocar TEAM_ID/OWNER_ID/MEMBER_ID/OUTSIDER_ID) e informar o resultado; pré-voo 1a/1b também, se ainda tiver.
**Expected:** Linhas "esperado" de cada bloco (check 40-99, view `security_invoker`, função `security definer`, grants, policies, 7 habilidades futsal, erros 23514/42501 onde indicado; B não lê `peer_ratings` de A; quem é de fora não vê médias).
**Why human:** Resultados nunca foram reportados; o agente não escreve no banco do usuário.

### 2. CR-01 (casos manuais)

**Test:** Duas abas no mesmo colega (salvar em uma, enviar na outra tocando uma habilidade); leitura falha (rede off) em `/avaliar` e `/perfil`.
**Expected:** Só o tocado muda; falha mostra a tela de erro em pt-BR, nunca formulário vazio.
**Why human:** Comportamento de navegador.

### 3. Mobile e teclado

**Test:** Em tela estreita: barra inferior (Avaliar ativo), lista -> colega -> "Voltar aos colegas", ficha do membro (abre/fecha com Esc, foco volta ao botão), ficha dentro do `LineupBoard` do dono; teclado nos sliders (setas, Espaço em "Não sei").
**Expected:** Layout de uma coluna por vez, alvos de 44px, ficha com 7 linhas Auto/Time/Votos.
**Why human:** Visual e acessibilidade.

### Gaps Summary

Nenhum gap de código: nada ausente, stub ou desligado; a regra D-10/D-11 está implementada, testada e ligada nas telas. O status é `human_needed` por três verdades de runtime (SC3, D-01, CR-01) cuja prova depende do banco real ou de casos de navegador que o usuário não relatou. Se o usuário decidir aceitar esse risco, registrar overrides para elas em `overrides:` (com `accepted_by`/`accepted_at`) e reverificar; ou reportar os resultados de `03-verify.sql` para fechar SC3/D-01. Pendência de documentação: atualizar o texto de SC5/SC4 no ROADMAP para refletir D-10/D-11. Risco aceito e fora do escopo: inferência por amostra pequena (IN-01, HAB-06 v2).

---

_Verified: 2026-12-11T18:00:00Z_
_Verifier: Claude (gsd-verifier)_
