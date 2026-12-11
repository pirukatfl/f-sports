---
phase: 02-escalacao
verified: 2026-12-10T00:00:00Z
status: human_needed
score: 5/11 must-haves verified
covered_files:
  - ".planning/phases/02-escalacao/02-01-PLAN.md"
  - ".planning/phases/02-escalacao/02-01-SUMMARY.md"
  - ".planning/phases/02-escalacao/02-02-PLAN.md"
  - ".planning/phases/02-escalacao/02-02-SUMMARY.md"
  - ".planning/phases/02-escalacao/02-03-PLAN.md"
  - ".planning/phases/02-escalacao/02-03-SUMMARY.md"
  - ".planning/phases/02-escalacao/02-04-PLAN.md"
  - ".planning/phases/02-escalacao/02-04-SUMMARY.md"
  - ".planning/phases/02-escalacao/02-05-PLAN.md"
  - ".planning/phases/02-escalacao/02-05-SUMMARY.md"
  - ".planning/phases/02-escalacao/02-verify.sql"
  - "src/app/globals.css"
  - "src/app/layout.tsx"
  - "src/app/times/[id]/LeaveTeam.tsx"
  - "src/app/times/[id]/LineupBoard.tsx"
  - "src/app/times/[id]/actions.ts"
  - "src/app/times/[id]/page.tsx"
  - "src/app/times/actions.ts"
  - "src/app/times/page.tsx"
  - "src/components/ConfirmInline.tsx"
  - "src/components/Pitch.tsx"
  - "src/components/RosterPanel.tsx"
  - "src/lib/lineup.ts"
  - "supabase/migrations/20261211000000_escalacao.sql"
  - "tests/lineup.test.mjs"
covered_digest: "v4:sha256:d8a65454c17525aae650d088274db3b6274df4d759947fa82269ef09df0e3a1a"
behavior_unverified: 4
overrides_applied: 0
re_verification:
  previous_status: human_needed
  previous_score: 4/10
  gaps_closed: []
  gaps_remaining: []
  regressions: []
behavior_unverified_items:
  - truth: "SC1 (ESC-01, ESC-02): o dono escolhe um jogador, define posicao e numero, e o elenco mostra os novos valores"
    test: "Como dono, em /times/[id], selecionar um jogador, tocar em ALA e depois PIV; digitar 10 para o jogador A, depois 10 para o jogador B, depois 0, abc e vazio"
    expected: "'Posicao salva: ALA.'; 'Numero salvo: 10.'; B com 10 recebe 'Numero ja usado por <nome de A>. Escolha outro.' e o campo mantem 10; 0 e abc dao 'O numero vai de 1 a 99.'; vazio da 'Numero removido.' e o elenco mostra '--'; o elenco e o painel atualizam sem recarregar"
    why_human: "Depende do banco real com a unique (team_id, number) e do error.code 23505 chegando pelo supabase-js (premissa A4 da pesquisa); nenhum teste liga a action ao banco (so os helpers puros sao testados)"
  - truth: "SC2 (ESC-03): o dono coloca 5 jogadores como titulares nos slots 1-5, o campinho mostra cada um no seu lugar e os outros ficam no banco; mandar para slot ocupado troca os dois de forma atomica"
    test: "Como dono, mandar um reserva para o slot 1, um titular para o Banco, um reserva para um slot ocupado; depois dois dispositivos mandando jogadores para o mesmo slot vago ao mesmo tempo"
    expected: "Campinho, elenco e '5v5 // N escalados' atualizam; slot ocupado troca os dois ('Troca feita: ...'); jogador sem posicao que entra no slot 1 passa a GOL; nunca fica dois jogadores no mesmo slot"
    why_human: "A invariante de troca atomica vive em set_lineup_slot (SQL) e nenhum teste a exercita. A funcao existe no banco (migration aplicada, prosecdef=false), mas o swap em si nao foi exercitado"
  - truth: "SC3 (ESC-04): a escalacao funciona por toque e por teclado no fluxo 'selecionar jogador -> escolher destino'"
    test: "Como dono, so com teclado: Tab ate um slot ocupado, Enter; Tab ate outro slot, Enter; Esc; Tab ate um nome no elenco, Enter; Esc. Repetir no celular por toque. Se possivel com NVDA ou VoiceOver"
    expected: "Enter no slot ocupado seleciona e leva o foco ao nome no painel; slots vagos ficam focaveis e nomeados 'Mandar ... para o slot N, ... (vago).'; depois de uma troca pelo campinho o foco fica no slot tocado; Esc fecha e devolve o foco a quem abriu; o painel nao e modal (campinho segue clicavel)"
    why_human: "Ordem de foco, retorno de foco, anuncios aria-live e toque real exigem navegador e tecnologia assistiva; so a presenca do codigo foi verificada"
  - truth: "SC5 (ESC-06): o dono remove um jogador e um jogador sai do time; o elenco atualiza"
    test: "Como dono, selecionar um membro e 'Remover do time' (Esc, 'Manter no time', depois confirmar); como membro (segunda conta), 'Sair do time' e confirmar; como dono, conferir que nao ha 'Sair do time' nem 'Remover do time' para si"
    expected: "'<Nome> saiu do elenco.' no dono e o jogador some do campinho e do elenco; o membro cai em /times com 'Voce saiu do <time>.' e sem o time na lista; as notas dele naquele time somem (cascade); o dono nunca sai nem e removido"
    why_human: "Exige segunda conta, sessao ao vivo e navegador; policy de delete e FKs em cascade estao na migration aplicada, mas o fluxo nao foi exercitado"
coincidental_reliance_items: []
human_verification:
  - test: "[DEFERRED BY USER] Blocos 3 a 8 de .planning/phases/02-escalacao/02-verify.sql (swap, rejeicao a nao-dono, update de colunas protegidas, unique do numero, policy de delete) e teste de convite apos a migration"
    expected: "3: PLAYER_A no slot 1, swap feito, posicao vazia preenchida; 4a: ERROR 42501 forbidden; 4b: 0 linhas; 5: ERROR 42501; 6: 0 linhas; 7: ERROR 23505 em team_members_team_number_key; 8: 1 linha; convite continua funcionando"
    why_human: "A migration foi aplicada pelo usuario em 2026-12-10 e a existencia de set_lineup_slot com prosecdef=false foi confirmada, mas os blocos 3-8 nao foram reportados. Adiado pelo usuario (2026-12-11, informado pelo orquestrador): nao consegue validar agora"
  - test: "[DEFERRED BY USER] Dono: posicao e numero da camisa (SC1) no navegador"
    expected: "Ver behavior_unverified_items, item 1"
    why_human: "Banco real e sessao de dono. Adiado pelo usuario (2026-12-11)"
  - test: "[DEFERRED BY USER] Dono: titulares, banco e troca atomica (SC2) no navegador"
    expected: "Ver behavior_unverified_items, item 2"
    why_human: "Banco real e sessao de dono. Adiado pelo usuario (2026-12-11)"
  - test: "[DEFERRED BY USER] Teclado, toque e leitor de tela no fluxo selecionar -> destino (SC3)"
    expected: "Ver behavior_unverified_items, item 3"
    why_human: "Navegador e tecnologia assistiva reais. Adiado pelo usuario (2026-12-11)"
  - test: "[DEFERRED BY USER] Membro nao dono (segunda conta): abrir o time e olhar o HTML/Elements; tentar alterar pelo console (supabase.from('team_members').update(...) e rpc('set_lineup_slot', ...))"
    expected: "Campinho e elenco como antes, sem button.spot, sem button.pick, sem painel 'Escalando' e sem 'Remover do time'; campinho com role='img'; membro sem titulares ve 'O dono ainda nao escalou os titulares.'; update retorna 0 linhas e o rpc retorna 42501; update de role/user_id/team_id e recusado mesmo para o dono"
    why_human: "Precisa de segunda conta real e sessao ao vivo (SC4, ESC-05). Adiado pelo usuario (2026-12-11)"
  - test: "[DEFERRED BY USER] Remover e sair (SC5): fluxo de confirmacao inline, foco e mensagens"
    expected: "Ver behavior_unverified_items, item 4"
    why_human: "Segunda conta, banco real e navegador. Adiado pelo usuario (2026-12-11)"
  - test: "[DEFERRED BY USER] Visual do painel no 360x740 e num iPhone, e em 1280x800"
    expected: "Mobile: bottom sheet branca sobre a barra inferior, respeitando a area segura do iOS, ultima linha do elenco visivel acima; desktop: faixa fixa no fim da coluna principal sem cobrir o rail; triangulo acima do selecionado, slots vagos com borda tracejada e GOL/FIX/ALA/PIV, linha selecionada escura"
    why_human: "Aparencia e area segura nao sao verificaveis por grep. Adiado pelo usuario (2026-12-11)"
  - test: "[OPEN] Decisao do dono (WR-04 da revisao): jogador removido pode voltar na hora com o link de convite antigo (token vale 7 dias e e reutilizavel)"
    expected: "Decidir se isso e aceitavel ou se a remocao deve invalidar convites/usar lista de removidos. Decisao atual: manter o comportamento (sem mudanca de codigo); a pergunta segue aberta"
    why_human: "Regra de produto; o comportamento atual nao contradiz o criterio 5 do ROADMAP, mas enfraquece a remocao"
  - test: "Proibicoes sem evidencia deterministica (sinalizadas, nao aprovadas): (1) nenhuma unique de team_members pode ser deferrable [tier test, sem teste ligado: fail-closed]; (2) set_lineup_slot nao pode burlar RLS [tier test, sem teste ligado: fail-closed]; (3) o painel nunca e modal [tier test, sem teste ligado: fail-closed]; (4) nao-dono nao recebe controles de edicao, decidido no servidor [tier judgment]; (5) leaveTeam nunca pega o id do cliente [tier judgment]"
    expected: "Revisao humana. Parecer do verificador (LLM, nao autoritativo): (1) conforme, sem 'deferrable' na migration e as duas unique seguem imediatas; (2) conforme, 'security invoker' (prosecdef=false confirmado no banco), search_path vazio e checagem is_team_owner dentro da funcao; (3) conforme, sem aria-modal/dialog/inert em LineupBoard e ConfirmInline; (4) conforme, page.tsx escolhe <LineupBoard> so se team.owner_id === user.id, senao Pitch/RosterPanel sem handlers e <LeaveTeam> so fora do dono; (5) conforme, leaveTeam usa user.id da sessao e nao aceita userId"
    why_human: "unverified-prohibition: revisao humana recomendada"
---

# Fase 2: Escalacao - Relatorio de Verificacao

**Objetivo da fase:** O dono monta a escalacao do time (posicao, numero, titulares) e todos os membros veem o resultado no campinho
**Verificado em:** 2026-12-10
**Status:** human_needed
**Re-verificacao:** Sim, regeneracao apos mudancas (relatorio anterior ficou desatualizado); sem gaps anteriores

## Resumo

O codigo esta presente, substantivo e ligado de ponta a ponta para os cinco criterios do ROADMAP e para ESC-01..ESC-06. `npm test` (34 passam, 0 falham) e `npm run typecheck` (sem erros) passam. Nenhum gap de codigo, marcador de debito, service role ou stub nos arquivos da fase.

Mudancas desde o relatorio anterior, todas conferidas no codigo:

1. **Migration aplicada.** `02-01-SUMMARY.md` registra que o usuario aplicou `20261211000000_escalacao.sql` em 2026-12-10 e que `set_lineup_slot` existe com `prosecdef = false` (security invoker). O bloqueio "migration nao aplicada" caiu. Os blocos 3-8 de `02-verify.sql` nao foram reportados.
2. **Fix PGRST201.** As FKs compostas de `peer_ratings` para `team_members` tornaram ambigua a relacao embutida `profiles(...)`. `src/app/times/[id]/page.tsx:28` e `actions.ts:105` agora usam `profiles!team_members_user_id_fkey`. O nome e o gerado pelo Postgres para o `references public.profiles` inline em `team_members.user_id` (init.sql linha 39). Nao ha outro embed de `profiles` em `src` (`perfil/page.tsx` e `TopBar.tsx` consultam `profiles` direto).
3. **`suppressHydrationWarning` em `<body>`** (`src/app/layout.tsx:21`): so silencia aviso de hidratacao, sem efeito funcional na fase.

O status continua `human_needed`: quatro truths dependem de comportamento nao exercitado (troca atomica, unique do numero, foco por teclado, remover/sair), a rejeicao no banco ao nao-dono nao foi testada com segunda conta, e os blocos 3-8 de `02-verify.sql` nao foram reportados. Em 2026-12-11 (informado pelo orquestrador) o usuario disse que nao consegue validar agora e pediu para seguir: todos esses itens estao registrados como "deferred by user", nao como aprovados. A pergunta do link de convite (WR-04) segue aberta, com o comportamento atual mantido.

## Goal Achievement

### Observable Truths

| #  | Truth | Status | Evidencia |
| -- | ----- | ------ | --------- |
| 1  | SC1 (ESC-01, ESC-02): dono escolhe um jogador, define posicao e numero, e o elenco mostra os novos valores | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `LineupBoard.tsx`: `changePosition` -> `setPosition` e `submitNumber` -> `setNumber` (`actions.ts`: valida uuid/posicao/numero, update sob RLS com `.select()` para tratar 0 linhas como falha, 23505 vira "Numero ja usado por <nome>", `revalidatePath`); `RosterPanel` mostra `position` e `number`. `parseNumber`/`parsePosition`/`numberTaken` testados. O 23505 vindo do supabase-js (premissa A4) nunca foi exercitado. Deferred by user |
| 2  | SC2 (ESC-03): 5 titulares nos slots 1-5, campinho mostra cada um no lugar, demais no banco; slot ocupado troca atomicamente | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `moveToSlot` -> `supabase.rpc('set_lineup_slot', ...)`; a funcao estaciona o selecionado no banco (null nao colide), troca o ocupante e aplica a posicao do slot se vazia (D-04/D-08), com `for update`. `Pitch` posiciona pelos 5 `SPOTS` e `RosterPanel` separa titulares/reservas. A funcao existe no banco (prosecdef=false), mas a atomicidade nao foi exercitada. Deferred by user |
| 3  | SC3 (ESC-04): funciona por toque e teclado, no fluxo selecionar jogador -> escolher destino | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `Pitch` (botoes `data-slot`, `aria-label` de `spotLabel`, `aria-pressed` so no selecionado) e `RosterPanel` (`button.pick`) chamam `select/toggle/pick`; painel com 5 destinos + Banco, Esc fecha (`closeRef`), foco vai ao titulo e volta a quem abriu, controles do painel usam `aria-disabled` e nao `disabled` (WR-02). Painel nao e modal. Nenhum teste de componente ou navegador. Deferred by user |
| 4  | SC4 (ESC-05), parte UI: membro nao dono ve elenco e campinho, sem controles de edicao | ✓ VERIFIED | `times/[id]/page.tsx`: `isOwner = team.owner_id === user.id`; so o dono recebe `<LineupBoard>`; os demais recebem `<Pitch players>` (sem `onPick`, `role="img"`) e `<RosterPanel>` (sem `onSelect`) em Server Components, e `<LeaveTeam>` so se `!isOwner`. Decisao no servidor, nao em CSS |
| 5  | SC4, parte banco: o banco rejeita alteracoes do nao dono | ? UNCERTAIN | A policy "dono escala" (`using` + `with check` com `is_team_owner`), o `revoke update` + `grant update (position, number, slot)` e o `raise 'forbidden'` de `set_lineup_slot` estao na migration, que agora esta aplicada. Mas nenhum resultado dos blocos 4-6 de `02-verify.sql` nem teste com segunda conta foi reportado. Deferred by user |
| 6  | SC5 (ESC-06): dono remove um jogador e um jogador sai do time; o elenco atualiza | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `removeMember` (delete com `.neq('role','owner')`, `.select()`, `revalidatePath` em qualquer desfecho) via `ConfirmInline` em `LineupBoard`; `leaveTeam` em `times/actions.ts` apaga so a linha de `user.id` da sessao, limpa o cookie do ultimo time e redireciona para `/times?ok=saiu`. Policy de delete com `role <> 'owner'` e FKs em cascade estao na migration aplicada, mas nada foi exercitado. Deferred by user |
| 7  | Conteudo da migration 02-01: dedupe de numeros antes do unique, UPDATE restrito a position/number/slot com `with check`, delete sem dono, `set_lineup_slot` invoker com `search_path ''` e EXECUTE so a `authenticated`, FKs compostas em cascade, `notify pgrst`, tudo em `begin/commit`, sem `deferrable` | ✓ VERIFIED | `supabase/migrations/20261211000000_escalacao.sql` lido por inteiro; ordem coerente (dedupe -> unique -> policies/grants -> funcao -> delete de notas orfas -> FKs). `20261209000000_init.sql` nao foi editada. Confirmado no banco apenas que `set_lineup_slot` existe com `prosecdef = false` |
| 8  | `[BLOQUEANTE]` Um humano aplicou a migration no Supabase e rodou `02-verify.sql` antes da verificacao da fase | ? UNCERTAIN | Parcial. A aplicacao esta registrada em `02-01-SUMMARY.md` (usuario, 2026-12-10, "Success"; `prosecdef=false`). Os blocos 3-8 nao foram reportados e o teste de convite pos-migration nao foi registrado. O bloqueio de "nao aplicada" caiu; a parte de resultados esta deferred by user |
| 9  | Toda Server Action autentica e valida no servidor, sem service role: `getUser()`, uuid, slot/posicao/numero, escrita sob RLS, 0 linhas = falha | ✓ VERIFIED | `times/[id]/actions.ts` (`moveToSlot`, `setPosition`, `removeMember`, `setNumber`) e `leaveTeam`; mapas de erro por `Map`; texto de erro fixo em pt-BR, nunca do banco; grep por `service_role` em `src`: nenhum |
| 10 | Regras puras testadas e verde: `npm test` e `npm run typecheck` | ✓ VERIFIED | Reexecutado: 34 testes passam, 0 falham (inclui `tests/lineup.test.mjs`); `tsc --noEmit` sem erros |
| 11 | O embed de `profiles` em `team_members` nao e ambiguo apos as FKs compostas (fix PGRST201) | ✓ VERIFIED | `page.tsx:28` e `actions.ts:105` usam `profiles!team_members_user_id_fkey(...)`; o nome bate com a FK inline de `team_members.user_id -> profiles` (init.sql:39, nome padrao do Postgres); unico outro acesso a `profiles` e direto, sem embed. A consulta em si nao foi executada pelo verificador (limite: nome verificado por leitura do schema, nao por query ao banco) |

**Score:** 5/11 truths verificados (4 presentes com comportamento nao verificado; 2 incertos)

### Deferred Items

Nenhum item de fase posterior. Transferir a posse, apagar o time, formacoes alternativas e arrastar-e-soltar estao fora do escopo (CONTEXT) e a Fase 3 (habilidades) nao cobre nenhum criterio desta fase. Os itens de verificacao humana adiados pelo usuario estao em `human_verification` como "DEFERRED BY USER"; isso e adiamento de validacao, nao cobertura por outra fase.

### Advisory (New Scope, Unevidenced)

Nenhum. Nenhum achado novo sem evidencia.

### Required Artifacts

| Artifact | Esperado | Status | Detalhes |
| -------- | -------- | ------ | -------- |
| `supabase/migrations/20261211000000_escalacao.sql` | Regras da escalacao no banco | ✓ VERIFIED | Arquivo correto e aplicado (registro do usuario); efeito verificado so em parte (`set_lineup_slot` existe, invoker) |
| `.planning/phases/02-escalacao/02-verify.sql` | SQL de pre-voo e pos-migration | ✓ VERIFIED | Existe; resultados dos blocos 3-8 nao registrados |
| `src/lib/lineup.ts` | Helpers puros (`parse*`, `lineupError`, `describeMove`, labels) | ✓ VERIFIED | Usado por actions, `LineupBoard`, `Pitch`; testado |
| `src/app/times/[id]/actions.ts` | `moveToSlot`, `setPosition`, `setNumber`, `removeMember` | ✓ VERIFIED | Os quatro importados por `LineupBoard`; embed de `profiles` com FK nomeada |
| `src/app/times/[id]/page.tsx` | Leitura do elenco e escolha por papel | ✓ VERIFIED | Embed com FK nomeada; `isOwner` decidido no servidor |
| `src/app/times/[id]/LineupBoard.tsx` | Editor so do dono | ✓ VERIFIED | Montado por `page.tsx` so quando `isOwner` |
| `src/app/times/[id]/LeaveTeam.tsx` | "Sair do time" do membro | ✓ VERIFIED | Montado por `page.tsx` so quando `!isOwner`; chama `leaveTeam` |
| `src/components/ConfirmInline.tsx` | Confirmacao destrutiva inline | ✓ VERIFIED | Usado por `LeaveTeam` e `LineupBoard` |
| `src/components/Pitch.tsx`, `RosterPanel.tsx` | Leitura (Server) e modo editavel | ✓ VERIFIED | `onPick`/`onSelect` opcionais; sem eles sao so leitura |
| `src/app/times/actions.ts` (`leaveTeam`), `times/page.tsx` (alerta `ok=saiu`) | Saida do time e mensagem | ✓ VERIFIED | Cookie do ultimo time limpo; `ok` so aceita o codigo exato |
| `src/app/layout.tsx` | Layout raiz | ✓ VERIFIED | `suppressHydrationWarning` no `<body>`; sem impacto na fase |
| `tests/lineup.test.mjs` | Casos dos helpers | ✓ VERIFIED | Passa |

### Key Link Verification

| De | Para | Via | Status | Detalhes |
| -- | ---- | --- | ------ | -------- |
| `times/[id]/page.tsx` | `LineupBoard` / `Pitch`+`RosterPanel` | `isOwner ? <LineupBoard/> : <Pitch/>...` | WIRED | Decisao no servidor |
| `LineupBoard` | `actions.ts` | `moveToSlot`, `setPosition`, `setNumber`, `removeMember` | WIRED | |
| `moveToSlot` | `public.set_lineup_slot` | `supabase.rpc('set_lineup_slot', {p_team,p_user,p_slot})` | WIRED (existencia no banco confirmada) | Funcao existe (prosecdef=false); retorno/efeito nao exercitados |
| `setNumber` | unique `(team_id, number)` | 23505 -> `numberTaken` | PARTIAL | Migration aplicada; 23505 via supabase-js nao exercitado (bloco 7 nao reportado) |
| `page.tsx` / `actions.ts` | `profiles` via `team_members` | `profiles!team_members_user_id_fkey` | WIRED | Resolve a ambiguidade das FKs compostas |
| `LeaveTeam` | `leaveTeam` | `onConfirm` -> `leaveTeam(teamId)` | WIRED | Redireciona para `/times?ok=saiu` |
| `LineupBoard` | `ConfirmInline` | "Remover do time" so se `sel.role !== 'owner'` | WIRED | |
| `Pitch`/`RosterPanel` | `LineupBoard` | `onPick`/`onSelect`/`disabled` | WIRED | |

### Data-Flow Trace (Level 4)

| Artifact | Variavel | Fonte | Dados reais | Status |
| -------- | -------- | ----- | ----------- | ------ |
| `Pitch` / `RosterPanel` / `LineupBoard` | `players` (`position`, `number`, `slot`, `name`, `avatar_url`) | `team_members` + `profiles!team_members_user_id_fkey(name, avatar_url)` em `page.tsx`, ordenado por `joined_at`, `user_id` | Sim | ✓ FLOWING |
| `page.tsx` | `isOwner` | `teams.owner_id` vs `getUser()` | Sim | ✓ FLOWING |
| Painel apos acao | props novas | `revalidatePath('/times/<id>')` nas actions | Sim (nao exercitado em navegador) | ✓ FLOWING |

### Behavioral Spot-Checks

| Comportamento | Comando | Resultado | Status |
| ------------- | ------- | --------- | ------ |
| Testes unitarios | `npm test` | 34 passam, 0 falham | ✓ PASS |
| Tipos | `npm run typecheck` | sem erros | ✓ PASS |
| Build | `npm run build` | nao reexecutado | ? SKIP |
| Troca atomica, unique do numero, foco por teclado, remover/sair | exigem Supabase e navegador | | ? SKIP (viram itens humanos, deferred by user) |

### Probe Execution

Nenhuma probe declarada nos planos e nenhuma `scripts/*/tests/probe-*.sh` no repositorio. Pulado.

### Requirements Coverage

| Requisito | Plano de origem | Descricao | Status | Evidencia |
| --------- | --------------- | --------- | ------ | --------- |
| ESC-01 | 02-03 | Dono define a posicao de cada jogador | ? NEEDS HUMAN (deferred by user) | Truth 1; codigo ligado, fluxo nao exercitado |
| ESC-02 | 02-01, 02-03 | Dono define o numero da camisa | ? NEEDS HUMAN (deferred by user) | Truths 1, 7, 8; unique aplicada, 23505 nao exercitado |
| ESC-03 | 02-01, 02-02 | Dono poe titular no slot 1-5 ou manda para o banco | ? NEEDS HUMAN (deferred by user) | Truths 2, 7, 8; `set_lineup_slot` existe, troca nao exercitada |
| ESC-04 | 02-02 | Interacao estilo menu de jogo, toque e teclado | ? NEEDS HUMAN (deferred by user) | Truth 3 |
| ESC-05 | 02-01, 02-02 | Membro nao dono ve sem controles de edicao | ✓ SATISFIED (UI); rejeicao no banco nao testada (deferred by user) | Truths 4, 5 |
| ESC-06 | 02-01, 02-04, 02-05 | Dono remove jogador; jogador sai do time | ? NEEDS HUMAN (deferred by user) | Truth 6 |

Os seis IDs dos frontmatters dos planos existem em `.planning/REQUIREMENTS.md` e os seis mapeados para a Fase 2 aparecem em algum plano. Nenhum requisito orfao.

### Anti-Patterns Found

| Arquivo | Linha | Padrao | Severidade | Impacto |
| ------- | ----- | ------ | ---------- | ------- |
| (varredura de `TODO/FIXME/XXX/TBD/HACK` em `src`, `tests` e na migration) | - | nenhum | - | - |
| `src/app/times/page.tsx` | 11-13 | `?ok=saiu&time=...` deixa qualquer link montar o texto do alerta (IN-04 da revisao, aberto) | ℹ️ Info | So texto escapado; spoofing de conteudo, sem XSS |
| `src/lib/lineup.ts` / `actions.ts` | - | 23505 e 40P01 em disputa por slot caem na mensagem generica "Verifique a conexao" (IN-02, aberto) | ℹ️ Info | Mensagem imprecisa em corrida rara |
| `LineupBoard.tsx` | 139-152 | `removeMember` em jogador ja removido nao da aviso (IN-03, aberto) | ℹ️ Info | A linha some sem mensagem |
| `actions.ts` / `accept_invite` | - | Jogador removido volta com o link de convite antigo (WR-04, aberto; comportamento mantido por decisao do usuario) | ⚠️ Warning | Decisao de produto aberta, vira item humano |

Nenhum uso de service role. Os cinco warnings da revisao (WR-01..WR-05) constam como tratados no codigo atual, exceto a pergunta de produto WR-04.

### Human Verification Required

Ver o frontmatter `human_verification`. Todos os itens de navegador, segunda conta e SQL restante estao **deferred by user** (2026-12-11, informado pelo orquestrador): nao validados, nao aprovados. Ordem sugerida quando o usuario puder retomar:

1. Blocos 3-8 de `02-verify.sql` e teste de convite pos-migration; registrar em `02-01-SUMMARY.md`.
2. Posicao e numero (SC1) como dono.
3. Titulares, banco e troca (SC2), incluindo disputa pelo mesmo slot vago.
4. Teclado, toque e leitor de tela (SC3).
5. Membro nao dono com segunda conta: sem controles no HTML e banco recusando update e rpc (SC4).
6. Remover e sair (SC5).
7. Visual do painel em 360x740, iPhone e 1280x800.
8. Decisao WR-04 (aberta; comportamento atual mantido).
9. Proibicoes sinalizadas (unverified-prohibition): revisar os cinco itens.

### Gaps Summary

Sem gaps de codigo. As pendencias sao de verificacao em ambiente real, todas adiadas pelo usuario: resultados dos blocos 3-8 de SQL, quatro comportamentos sem teste (posicao/numero, troca atomica, teclado, remover/sair), a rejeicao no banco ao nao-dono, o visual, e a decisao de produto sobre o convite apos remocao. O bloqueio da migration nao aplicada foi resolvido. A fase pode seguir por decisao do usuario, mas continua com validacao humana pendente registrada.

Nota: a fase esta marcada `Mode: mvp` no ROADMAP, mas o objetivo nao esta no formato "As a ..., I want to ..., so that ...". Como na Fase 1, a verificacao seguiu o objetivo e os cinco criterios do ROADMAP em vez da tabela de cobertura de fluxo de usuario.

---

_Verificado: 2026-12-10_
_Verificador: Claude (gsd-verifier)_
