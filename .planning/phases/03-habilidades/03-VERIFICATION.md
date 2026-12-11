---
phase: 03-habilidades
verified: 2026-12-11T12:00:00Z
status: human_needed
score: 2/7 must-haves verified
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
  - "supabase/migrations/20261212000000_habilidades.sql"
  - "tests/ratings.test.mjs"
covered_digest: "v4:sha256:86a7d490666c3f44df91668bc83ee15455f7595b88a7cf8531d278494a5d778d"
behavior_unverified: 5
behavior_unverified_items:
  - truth: "SC1 - Usuário define a autoavaliação das 7 habilidades e a vê no perfil"
    test: "Em /perfil, mexer nos 7 sliders (e marcar 'Não sei' em alguns), clicar em 'Salvar autoavaliação' e recarregar a página."
    expected: "As notas salvas voltam nos sliders; as marcadas 'Não sei' voltam sem nota; 'Sua nota geral' é a média inteira; apagar uma nota antes salva a remove de verdade."
    why_human: "Persistência e apagamento passam por Server Action + RLS do banco real; só os helpers puros têm teste."
  - truth: "SC2 - Usuário abre 'Avaliar', escolhe um colega, envia notas e consegue alterá-las depois"
    test: "Em /avaliar escolher time e colega, enviar notas, reabrir o colega, mudar uma nota, apagar outra ('Não sei') e enviar de novo."
    expected: "Lista mostra Pendente e depois 'Nota NN'; a nota mudada aparece; a apagada some; botão passa a 'Atualizar avaliação'; link 'Avaliar {próximo}' leva ao próximo pendente."
    why_human: "Upsert/delete e revalidação só se observam contra o Supabase real; nenhum teste automático cobre o fluxo."
  - truth: "SC3 - Ninguém avalia a si mesmo nem alguém de fora dos seus times (RLS)"
    test: "Rodar no SQL Editor os blocos 1 a 4 de 03-verify.sql (os blocos 4a/4d esperam erro 23514/42501) e reportar os resultados; o pré-voo 1a/1b e os blocos 2a-2h da migration já aplicada também."
    expected: "Conforme as linhas 'esperado' de cada bloco de 03-verify.sql."
    why_human: "O usuário aplicou a migration em 2026-12-11 ('pronto'), mas nem o pré-voo nem os resultados de 03-verify.sql foram reportados; o texto da migration está correto, a aplicação não está provada."
  - truth: "D-01 - Anonimato: nenhuma consulta de um membro devolve rater_id + score de outra pessoa"
    test: "Com duas contas no mesmo time: A avalia B; logada como B, consultar peer_ratings (cliente/REST) e team_skill_averages; logada como alguém de fora, consultar team_skill_averages do time."
    expected: "B vê 0 linhas de peer_ratings de A, vê só médias/votos; de fora vê 0 médias; anon recebe 42501. (Blocos 3a/3b/3c de 03-verify.sql.)"
    why_human: "Depende do estado real das policies/função no banco e de duas contas; não se prova só pelo SQL do arquivo."
  - truth: "CR-01 - Nota salva nunca é apagada sem 'Não sei' explícito (formulário de leitura falha/antiga)"
    test: "Casos manuais: (a) abrir /avaliar?colega=X em duas abas, salvar 2 notas numa e enviar a outra tocando só 1 habilidade; (b) conferir que só habilidades tocadas/que tinham nota ao abrir mudam; (c) forçar falha da leitura (rede off) e ver a tela de erro em pt-BR em vez do formulário vazio."
    expected: "Nenhuma nota fora do que o usuário tocou é apagada; leitura falha mostra 'Não foi possível carregar esta página'."
    why_human: "O lado servidor (parseRatings: ausente = inalterada, c.* = apaga) tem teste; a emissão de c.* no SkillRatings e a falha de leitura em tela só se veem no navegador."
overrides_applied: 0
---

# Phase 3: Habilidades Verification Report

**Phase Goal:** Cada jogador tem duas notas por habilidade: a própria e a média dos colegas em cada time
**Verified:** 2026-12-11T12:00:00Z
**Status:** human_needed
**Re-verification:** No - initial verification

Resumo: o código existe, é substantivo e está ligado de ponta a ponta (migration, contrato puro `ratings.ts`, `/perfil`, `/avaliar`, ficha, nota geral inteira). `npm test` 56/56 e `npm run typecheck` limpos. Nenhum gap de código encontrado. O que falta é evidência de comportamento que só o navegador e o banco real dão: o usuário aplicou a migration ("pronto"), mas não reportou o pré-voo nem os resultados de `03-verify.sql`, e os fluxos de salvar/alterar/apagar, anonimato com duas contas e os casos manuais de CR-01 nunca foram exercitados.

## Goal Achievement

### Observable Truths

| #   | Truth | Status | Evidence |
| --- | ----- | ------ | -------- |
| 1 | SC1: define a autoavaliação das 7 habilidades e a vê no perfil | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `src/app/perfil/page.tsx` lê `self_ratings` (erro lança), monta `SelfRatingForm` por esporte; `saveSelfRatings` faz upsert + delete com RLS "autoavaliação própria". Habilidades vêm de `skills` (7 no futsal pela migration). Persistência/apagamento sem teste. |
| 2 | SC2: abre Avaliar, escolhe colega, envia notas e altera depois | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `/avaliar` (time via URL/cookie -> colega -> `PeerRatingForm`), `savePeerRatings` upsert (`onConflict team_id,rater_id,rated_id,skill`) + delete dos "Não sei", UPDATE policy com `with check`; TopBar/BottomNav levam a `/avaliar`. Fluxo real não exercitado. |
| 3 | SC3: ninguém avalia a si mesmo nem quem é de fora (RLS) | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | Migration: `check (rater_id <> rated_id)` (init), INSERT/UPDATE exigem `rater_id = auth.uid()`, `is_team_member`, rated é membro do time e habilidade é do esporte do time; a action ainda recusa self-rate e não-membro antes de gravar. Resultados de `03-verify.sql` não reportados. |
| 4 | SC4: ficha mostra, por habilidade, autoavaliação e média do time com votos | ✓ VERIFIED | `PlayerSheet` (tabela Habilidade/Auto/Time/Votos) alimentada por `buildSheet` (testado), `team_skill_averages` e `self_ratings`; renderizada em `TeamRoster` (membro) e `LineupBoard` (dono). Embed com FK nomeada (D-09). Depende da migration aplicada (ver itens humanos). |
| 5 | SC5: nota geral no elenco = média dos colegas no time, inteira (40-99) | ✓ VERIFIED | `page.tsx` do time: médias por habilidade -> `mean` -> `Player.overall`; `RosterPanel` exibe `fmt()` (arredonda, '-' sem votos); `overall()`/`fmt` testados em `tests/ratings.test.mjs`; sem `toFixed` no `src`. |
| 6 | D-01: anonimato (nenhum membro lê rater_id + score de outro) | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | Migration: SELECT de `peer_ratings` só `rater_id = auth.uid()`; `team_skill_stats()` `security definer`, `search_path = ''`, EXECUTE revogado de `public, anon`; view `security_invoker`; telas só leem a view (agregados) e as próprias notas. Falta prova no banco aplicado e com duas contas. |
| 7 | CR-01: nota salva não é apagada sem "Não sei" explícito | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `parseRatings` (ausente = inalterada, só `c.{key}` apaga) tem testes (linhas 79-100); `SkillRatings` emite `c.*` só se havia nota ou foi tocada; `/avaliar` e `/perfil` lançam em leitura falha, `src/app/error.tsx` captura. Lado cliente/tela sem teste. |

**Score:** 2/7 truths verified (5 present, behavior-unverified)

### Deferred Items

Nenhum.

### Required Artifacts

| Artifact | Expected | Status | Details |
| -------- | -------- | ------ | ------- |
| `supabase/migrations/20261212000000_habilidades.sql` | esportes, escala 40-99, notas anônimas, policies, `team_skill_stats()` | ✓ VERIFIED (arquivo) | `verify.artifacts` 2/2 no plano 03-01; conteúdo lido e coerente com D-00/D-01/D-08. Aplicação: ver humano. |
| `src/lib/ratings.ts` + `tests/ratings.test.mjs` | contrato puro testado | ✓ VERIFIED | 56/56 testes passam. |
| `src/components/SkillRatings.tsx`, `src/app/perfil/{page,actions,SelfRatingForm}` | autoavaliação | ✓ VERIFIED | `verify.artifacts` 7/7 (plano 03-02); wired em `/perfil`. |
| `src/app/avaliar/{page,actions,PeerRatingForm}`, TopBar, BottomNav | fluxo Avaliar | ✓ VERIFIED | `verify.artifacts` 5/5 (plano 03-03); `/avaliar` é rota privada (fora da lista `PUBLIC` do proxy). |
| `src/components/PlayerSheet.tsx`, `TeamRoster.tsx`, `LineupBoard.tsx`, `times/[id]/page.tsx` | ficha e nota geral | ✓ VERIFIED | `verify.artifacts` 5/5 (plano 03-04). |
| `src/app/error.tsx` | tela de erro pt-BR (CR-01) | ✓ VERIFIED | Existe, sem texto do erro. |

### Key Link Verification

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| planos 03-01..03-04 | key_links declarados | `verify.key-links` | WIRED | 3/3, 5/5, 5/5, 5/5 verificados ("Pattern found in source"). |
| `/avaliar` e ficha | `team_skill_averages` | view `security_invoker` -> `team_skill_stats()` | WIRED | Nenhuma tela lê `peer_ratings` de outros; só `rater_id = user.id`. |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
| -------- | ------------- | ------ | ------------------ | ------ |
| `PlayerSheet` / `RosterPanel` | `sheets`, `overall` | `team_skill_averages` + `self_ratings` (consultas reais) | Sim, se a migration estiver aplicada | ✓ FLOWING (código) |
| `SkillRatings` | `value` | `initialValues(keys, rows)` de `self_ratings`/`peer_ratings` | Sim; leitura que falha lança | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| Suíte de testes | `npm test` | 56 pass, 0 fail | ✓ PASS |
| Tipos | `npm run typecheck` | sem erros | ✓ PASS |
| Servidor/banco/duas contas | n/a | exige Supabase real e navegador | ? SKIP (humano) |

### Probe Execution

Nenhum probe declarado. `03-verify.sql` é roteiro manual do SQL Editor (não executado aqui: escreveria no banco do usuário).

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| ----------- | ----------- | ----------- | ------ | -------- |
| HAB-01 | 03-01, 03-02 | autoavaliação 40-99 por habilidade | ? NEEDS HUMAN | Código + check 40-99 no texto da migration; salvar/recarregar não exercitado. |
| HAB-02 | 03-01, 03-03 | nota por habilidade a colegas do time, alterável | ? NEEDS HUMAN | Fluxo implementado; não exercitado. |
| HAB-03 | 03-01, 03-03 | não avaliar a si mesmo nem quem não é do time | ? NEEDS HUMAN | RLS no texto da migration + action; resultados de `03-verify.sql` não reportados. |
| HAB-04 | 03-04 | ficha com autoavaliação e média com votos | ✓ SATISFIED (código) | `PlayerSheet` + `buildSheet`. |
| HAB-05 | 03-04 | nota geral inteira, '-' sem votos | ✓ SATISFIED | `overall`/`fmt` testados, usados no elenco. |

Sem requisitos órfãos: HAB-01..05 são os únicos mapeados à fase 3 e todos aparecem nos planos.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| `src/app/times/[id]/page.tsx` | ~18-30 | leituras de `team_skill_averages`/`self_ratings` sem checar `error` | ⚠️ Warning | Falha transitória mostra "-" no elenco/ficha; não destrutivo (a página não grava nada). |
| `src/app/avaliar/actions.ts`, `perfil/actions.ts` | n/a | upsert + delete não atômicos | ℹ️ Info | Mitigado: `PARTIAL_SAVE` + revalidate (WR-02, aceito sem RPC). |
| Marcadores `TBD/FIXME/XXX/TODO/HACK` | n/a | nenhum nos arquivos da fase | - | Sem bloqueio de dívida. |

Achados do `03-REVIEW.md`: 13 corrigidos (commits 722b29a..8494717 presentes no histórico), 2 pulados: IN-01 (inferência por amostra pequena e contagem de votos por habilidade; risco aceito, HAB-06 v2, não bloqueia) e IN-08 (necessidade, fora de escopo).

### Human Verification Required

### 1. Resultados do banco (migration aplicada em 2026-12-11)

**Test:** No SQL Editor, rodar os blocos 2a-2h e 3a-3c, 4a-4d de `.planning/phases/03-habilidades/03-verify.sql` (trocar TEAM_ID/OWNER_ID/MEMBER_ID/OUTSIDER_ID) e informar o resultado; se ainda tiver o pré-voo 1a/1b, informar também.
**Expected:** Linhas "esperado" de cada bloco (check 40-99, view `security_invoker`, função `security definer`, grants, policies, 7 habilidades futsal, erros 23514/42501 onde indicado).
**Why human:** Resultados nunca foram reportados; o agente não escreve no banco do usuário.

### 2. Autoavaliação (HAB-01, SC1)

**Test:** Em `/perfil`, dar notas às 7 habilidades, marcar "Não sei" em algumas, salvar, recarregar; depois apagar uma nota salva e salvar.
**Expected:** Valores persistem; "Sua nota geral" inteira; a nota apagada some; mensagem "Autoavaliação salva." / "Notas da autoavaliação apagadas."
**Why human:** Persistência via Server Action + RLS.

### 3. Avaliar, alterar e limpar (HAB-02, SC2)

**Test:** Em `/avaliar`, avaliar um colega, reabrir, alterar e limpar notas, usar "Avaliar {próximo}", trocar de time.
**Expected:** "Pendente" -> "Nota NN"; botão "Atualizar avaliação"; nada vaza entre colegas; foco vai ao nome do colega.
**Why human:** Fluxo de navegador.

### 4. Anonimato com duas contas (D-01)

**Test:** Conta A avalia conta B; conta B consulta suas telas e a API (`peer_ratings`, `team_skill_averages`); conta C de fora tenta ver o time.
**Expected:** B vê só médias e votos; nunca a nota de A; C não vê médias do time.
**Why human:** Duas contas reais.

### 5. CR-01 (casos manuais)

**Test:** Duas abas no mesmo colega (salvar em uma, enviar na outra tocando uma habilidade); leitura falha (rede off) em `/avaliar` e `/perfil`.
**Expected:** Só o tocado muda; falha mostra a tela de erro em pt-BR, nunca formulário vazio.
**Why human:** Comportamento de navegador.

### 6. Mobile e ficha

**Test:** Em tela estreita: barra inferior (Avaliar ativo), lista -> colega -> "Voltar aos colegas", ficha do membro (abre/fecha com Esc, foco volta ao botão), ficha dentro do `LineupBoard` do dono; teclado nos sliders (setas, Espaço em "Não sei").
**Expected:** Layout de uma coluna por vez, alvos de 44px, ficha com 7 linhas Auto/Time/Votos.
**Why human:** Visual e acessibilidade.

### Gaps Summary

Nenhum gap de código: nada ausente, stub ou desligado; os 4 planos passam em `verify.artifacts`/`verify.key-links`, os 13 achados corrigidos do review estão no código. Status `human_needed` porque (a) a aplicação da migration não tem evidência de resultado e (b) cinco verdades dependem de comportamento de runtime sem teste (listadas em `behavior_unverified_items`). Risco aceito e fora do escopo: inferência por amostra pequena (IN-01, HAB-06 v2).

---

_Verified: 2026-12-11T12:00:00Z_
_Verifier: Claude (gsd-verifier)_
