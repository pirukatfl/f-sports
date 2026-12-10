---
phase: 02-escalacao
verified: 2026-12-10T00:00:00Z
status: human_needed
score: 4/10 must-haves verified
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
covered_digest: "v4:sha256:4fe671a4a9d5aed2ffa384b3eb51dd171bae3acc871e0098153ec4de5b57feb8"
behavior_unverified: 4
overrides_applied: 0
behavior_unverified_items:
  - truth: "SC1 (ESC-01, ESC-02): o dono escolhe um jogador, define posicao e numero, e o elenco mostra os novos valores"
    test: "Como dono, em /times/[id], selecionar um jogador, tocar em ALA e depois PIV; digitar 10 para o jogador A, depois 10 para o jogador B, depois 0, abc e vazio"
    expected: "'Posicao salva: ALA.'; 'Numero salvo: 10.'; B com 10 recebe 'Numero ja usado por <nome de A>. Escolha outro.' e o campo mantem 10; 0 e abc dao 'O numero vai de 1 a 99.'; vazio da 'Numero removido.' e o elenco mostra '--'; o elenco e o painel atualizam sem recarregar"
    why_human: "Depende do banco real com a unique (team_id, number) e do error.code 23505 chegando pelo supabase-js (premissa A4 da pesquisa); nenhum teste liga a action ao banco (so os helpers puros sao testados)"
  - truth: "SC2 (ESC-03): o dono coloca 5 jogadores como titulares nos slots 1-5, o campinho mostra cada um no seu lugar e os outros ficam no banco; mandar para slot ocupado troca os dois de forma atomica"
    test: "Como dono, mandar um reserva para o slot 1, um titular para o Banco, um reserva para um slot ocupado; depois dois dispositivos mandando jogadores para o mesmo slot vago ao mesmo tempo"
    expected: "Campinho, elenco e '5v5 // N escalados' atualizam; slot ocupado troca os dois ('Troca feita: ...'); jogador sem posicao que entra no slot 1 passa a GOL; nunca fica dois jogadores no mesmo slot"
    why_human: "A invariante de troca atomica vive em set_lineup_slot (SQL) e nenhum teste a exercita; a funcao so existe depois da migration aplicada"
  - truth: "SC3 (ESC-04): a escalacao funciona por toque e por teclado no fluxo 'selecionar jogador -> escolher destino'"
    test: "Como dono, so com teclado: Tab ate um slot ocupado, Enter; Tab ate outro slot, Enter; Esc; Tab ate um nome no elenco, Enter; Esc. Repetir no celular por toque. Se possivel com NVDA ou VoiceOver"
    expected: "Enter no slot ocupado seleciona e leva o foco ao nome no painel; slots vagos ficam focaveis e nomeados 'Mandar ... para o slot N, ... (vago).'; depois de uma troca pelo campinho o foco fica no slot tocado; Esc fecha e devolve o foco a quem abriu; o painel nao e modal (campinho segue clicavel)"
    why_human: "Ordem de foco, retorno de foco, anuncios aria-live e toque real exigem navegador e tecnologia assistiva; so a presenca do codigo foi verificada"
  - truth: "SC5 (ESC-06): o dono remove um jogador e um jogador sai do time; o elenco atualiza"
    test: "Como dono, selecionar um membro e 'Remover do time' (Esc, 'Manter no time', depois confirmar); como membro (segunda conta), 'Sair do time' e confirmar; como dono, conferir que nao ha 'Sair do time' nem 'Remover do time' para si"
    expected: "'<Nome> saiu do elenco.' no dono e o jogador some do campinho e do elenco; o membro cai em /times com 'Voce saiu do <time>.' e sem o time na lista; as notas dele naquele time somem (cascade); o dono nunca sai nem e removido"
    why_human: "Exige banco real, segunda conta, sessao ao vivo e a migration (policy de delete e FKs em cascade); foco e anuncios exigem navegador"
coincidental_reliance_items: []
human_verification:
  - test: "[BLOQUEANTE] Rodar o pre-voo (bloco 1) e aplicar supabase/migrations/20261211000000_escalacao.sql no SQL Editor do Supabase; depois rodar os blocos de .planning/phases/02-escalacao/02-verify.sql e registrar o resultado em 02-01-SUMMARY.md"
    expected: "Migration 'Success. No rows returned'; unique team_members_team_number_key existe; UPDATE so em position/number/slot para authenticated; set_lineup_slot existe com EXECUTE so para authenticated; policy de delete com role <> 'owner'; FKs peer_ratings_*_member_fkey em cascade; o convite continua funcionando (accept_invite com on conflict do nothing)"
    why_human: "A migration esta escrita e commitada, mas nao foi aplicada; o verificador nao roda nada contra o Supabase remoto e 02-01-SUMMARY.md diz 'awaiting human migration apply'"
  - test: "Dono: posicao e numero da camisa (SC1) no navegador, com a migration aplicada"
    expected: "Ver behavior_unverified_items, item 1"
    why_human: "Banco real e sessao de dono"
  - test: "Dono: titulares, banco e troca atomica (SC2) no navegador, com a migration aplicada"
    expected: "Ver behavior_unverified_items, item 2"
    why_human: "Banco real e sessao de dono"
  - test: "Teclado, toque e leitor de tela no fluxo selecionar -> destino (SC3)"
    expected: "Ver behavior_unverified_items, item 3"
    why_human: "Navegador e tecnologia assistiva reais"
  - test: "Membro nao dono (segunda conta): abrir o time e olhar o HTML/Elements; tentar alterar pelo console (supabase.from('team_members').update(...) e rpc('set_lineup_slot', ...))"
    expected: "Campinho e elenco como antes, sem button.spot, sem button.pick, sem painel 'Escalando' e sem 'Remover do time'; campinho com role='img'; membro sem titulares ve 'O dono ainda nao escalou os titulares.'; update retorna 0 linhas e o rpc retorna 42501; update de role/user_id/team_id e recusado mesmo para o dono"
    why_human: "Precisa de segunda conta real, sessao ao vivo e do banco com a migration (SC4, ESC-05); a rejeicao no banco so vale depois da migration"
  - test: "Remover e sair (SC5): fluxo de confirmacao inline, foco e mensagens"
    expected: "Ver behavior_unverified_items, item 4"
    why_human: "Segunda conta, banco real e navegador"
  - test: "Visual do painel no 360x740 e num iPhone, e em 1280x800"
    expected: "Mobile: bottom sheet branca sobre a barra inferior, respeitando a area segura do iOS, ultima linha do elenco visivel acima; desktop: faixa fixa no fim da coluna principal sem cobrir o rail; triangulo acima do selecionado, slots vagos com borda tracejada e GOL/FIX/ALA/PIV, linha selecionada escura"
    why_human: "Aparencia e area segura nao sao verificaveis por grep"
  - test: "Decisao do dono (WR-04 da revisao): jogador removido pode voltar na hora com o link de convite antigo (token vale 7 dias e e reutilizavel)"
    expected: "Decidir se isso e aceitavel agora ou se a remocao deve invalidar convites/usar lista de removidos; hoje o texto de 'Sair do time' ja nao promete que nao da para voltar"
    why_human: "Regra de produto; o comportamento atual nao contradiz o criterio 5 do ROADMAP, mas enfraquece a remocao"
  - test: "Proibicoes sem evidencia deterministica (sinalizadas, nao aprovadas): (1) nenhuma unique de team_members pode ser deferrable [tier test, sem teste ligado: fail-closed]; (2) set_lineup_slot nao pode burlar RLS [tier test, sem teste ligado: fail-closed]; (3) o painel nunca e modal [tier test, sem teste ligado: fail-closed]; (4) nao-dono nao recebe controles de edicao, decidido no servidor [tier judgment]; (5) leaveTeam nunca pega o id do cliente [tier judgment]"
    expected: "Revisao humana. Parecer do verificador (LLM, nao autoritativo): (1) conforme, sem 'deferrable' na migration e as duas unique seguem imediatas; (2) conforme, 'security invoker', search_path vazio e checagem is_team_owner dentro da funcao; (3) conforme, sem aria-modal/dialog/inert em LineupBoard e ConfirmInline; (4) conforme, page.tsx escolhe <LineupBoard> so se team.owner_id === user.id, senao Pitch/RosterPanel sem handlers e <LeaveTeam> so fora do dono; (5) conforme, leaveTeam usa user.id da sessao e nao aceita userId"
    why_human: "unverified-prohibition: revisao humana recomendada"
---

# Fase 2: Escalacao - Relatorio de Verificacao

**Objetivo da fase:** O dono monta a escalacao do time (posicao, numero, titulares) e todos os membros veem o resultado no campinho
**Verificado em:** 2026-12-10
**Status:** human_needed
**Re-verificacao:** Nao, verificacao inicial

## Resumo

O codigo esta presente, substantivo e ligado de ponta a ponta para os cinco criterios do ROADMAP e para ESC-01..ESC-06. `npm test` (34 passam) e `npm run typecheck` passam. Nenhum gap de codigo foi encontrado, e nenhum marcador de debito, service role ou stub nos arquivos da fase. O status e `human_needed` e nao `passed` porque: (1) a migration `20261211000000_escalacao.sql` nao foi aplicada ao Supabase (o plano 02-01 a declara bloqueante e o SUMMARY esta em "awaiting human migration apply"); sem ela `set_lineup_slot` nao existe e a unique do numero, o endurecimento do UPDATE e o cascade das notas nao estao no banco; (2) quatro truths dependem de comportamento (troca atomica, unique do numero, foco por teclado, fluxo de remover/sair) que nenhum teste exercita contra banco ou navegador; (3) a rejeicao no banco ao nao-dono so e verificavel com segunda conta e a migration. Nada foi rodado contra banco remoto ou navegador, conforme combinado.

## Goal Achievement

### Observable Truths

| #  | Truth | Status | Evidencia |
| -- | ----- | ------ | --------- |
| 1  | SC1 (ESC-01, ESC-02): dono escolhe um jogador, define posicao e numero, e o elenco mostra os novos valores | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `LineupBoard.tsx`: `changePosition` -> `setPosition` e `submitNumber` -> `setNumber` (`actions.ts`: valida uuid/posicao/numero, update sob RLS com `.select()` para tratar 0 linhas como falha, 23505 vira "Numero ja usado por <nome>", `revalidatePath`); `RosterPanel` mostra `position` e `number`. `parseNumber`/`parsePosition`/`numberTaken` testados. A unique `team_members_team_number_key` e o 23505 vindo do supabase-js (premissa A4) nunca rodaram |
| 2  | SC2 (ESC-03): 5 titulares nos slots 1-5, campinho mostra cada um no lugar, demais no banco; slot ocupado troca atomicamente | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `moveToSlot` -> `supabase.rpc('set_lineup_slot', ...)`; a funcao estaciona o selecionado no banco (null nao colide), troca o ocupante e aplica a posicao do slot se vazia (D-04/D-08), com `for update`. `Pitch` posiciona pelos 5 `SPOTS` e `RosterPanel` separa titulares/reservas. Leitura do SQL confere, mas a invariante de atomicidade nao tem teste e a funcao nao existe no banco ate aplicar a migration |
| 3  | SC3 (ESC-04): funciona por toque e teclado, no fluxo selecionar jogador -> escolher destino | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `Pitch` (botoes `data-slot`, `aria-label` de `spotLabel`, `aria-pressed` so no selecionado) e `RosterPanel` (`button.pick`) chamam `select/toggle/pick`; painel com 5 destinos + Banco, Esc fecha (`closeRef`), foco vai ao titulo e volta a quem abriu, controles do painel usam `aria-disabled` e nao `disabled` (WR-02). Painel nao e modal. Nenhum teste de componente ou navegador |
| 4  | SC4 (ESC-05), parte UI: membro nao dono ve elenco e campinho, sem controles de edicao | ✓ VERIFIED | `times/[id]/page.tsx`: `isOwner = team.owner_id === user.id`; so o dono recebe `<LineupBoard>`; os demais recebem `<Pitch players>` (sem `onPick`, `role="img"`) e `<RosterPanel>` (sem `onSelect`) em Server Components, e `<LeaveTeam>` so se `!isOwner`. Decisao no servidor, nao em CSS |
| 5  | SC4, parte banco: o banco rejeita alteracoes do nao dono | ? UNCERTAIN | A policy "dono escala" (`using` + `with check` com `is_team_owner`), o `revoke update` + `grant update (position, number, slot)` e o `raise 'forbidden'` de `set_lineup_slot` estao na migration (lida inteira). A policy original ja filtrava por `is_team_owner`, mas o endurecimento (D-09) so existe depois de aplicar e nao foi testado com uma segunda conta |
| 6  | SC5 (ESC-06): dono remove um jogador e um jogador sai do time; o elenco atualiza | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `removeMember` (delete com `.neq('role','owner')`, `.select()`, `revalidatePath` em qualquer desfecho) via `ConfirmInline` em `LineupBoard`; `leaveTeam` em `times/actions.ts` apaga so a linha de `user.id` da sessao, limpa o cookie do ultimo time e redireciona para `/times?ok=saiu`. Policy de delete com `role <> 'owner'` e FKs em cascade estao so na migration. Nada rodou contra banco |
| 7  | Conteudo da migration 02-01: dedupe de numeros antes do unique, UPDATE restrito a position/number/slot com `with check`, delete sem dono, `set_lineup_slot` invoker com `search_path ''` e EXECUTE so a `authenticated`, FKs compostas em cascade, `notify pgrst`, tudo em `begin/commit`, sem `deferrable` | ✓ VERIFIED | `supabase/migrations/20261211000000_escalacao.sql` lido por inteiro; ordem coerente (dedupe -> unique -> policies/grants -> funcao -> delete de notas orfas -> FKs). `20261209000000_init.sql` nao foi editada. Verificado como arquivo, nao como estado do banco |
| 8  | `[BLOQUEANTE]` Um humano aplicou a migration no Supabase e rodou `02-verify.sql` antes da verificacao da fase | ? UNCERTAIN | `02-01-SUMMARY.md`: "status: awaiting human migration apply". Estado informado: nao aplicada. O verificador nao consulta o Supabase remoto. Bloqueia o fechamento da fase |
| 9  | Toda Server Action autentica e valida no servidor, sem service role: `getUser()`, uuid, slot/posicao/numero, escrita sob RLS, 0 linhas = falha | ✓ VERIFIED | `times/[id]/actions.ts` (`moveToSlot`, `setPosition`, `removeMember`, `setNumber`) e `leaveTeam`; mapas de erro por `Map`; texto de erro fixo em pt-BR, nunca do banco; grep por `service_role` em `src`: nenhum |
| 10 | Regras puras testadas e verde: `npm test` e `npm run typecheck` | ✓ VERIFIED | 34 testes passam, 0 falham (inclui `tests/lineup.test.mjs`: `parseSlot`, `parsePosition`, `parseNumber`, `describeMove`, `spotLabel`, `destLabel`, `ownerHint`...); `tsc --noEmit` sem erros |

**Score:** 4/10 truths verificados (4 presentes com comportamento nao verificado; 2 incertos)

### Deferred Items

Nenhum. Transferir a posse, apagar o time, formacoes alternativas e arrastar-e-soltar estao fora do escopo (CONTEXT) e a Fase 3 (habilidades) nao cobre nenhum criterio desta fase.

### Advisory (New Scope, Unevidenced)

Nao se aplica (verificacao inicial).

### Required Artifacts

| Artifact | Esperado | Status | Detalhes |
| -------- | -------- | ------ | -------- |
| `supabase/migrations/20261211000000_escalacao.sql` | Regras da escalacao no banco | ⚠️ ORPHANED ate ser aplicada | Arquivo correto, mas nao esta no banco |
| `.planning/phases/02-escalacao/02-verify.sql` | SQL de pre-voo e pos-migration | ✓ VERIFIED | Existe; resultados ainda nao registrados |
| `src/lib/lineup.ts` | Helpers puros (`parse*`, `lineupError`, `describeMove`, labels) | ✓ VERIFIED | Usado por actions, `LineupBoard`, `Pitch`; testado |
| `src/app/times/[id]/actions.ts` | `moveToSlot`, `setPosition`, `setNumber`, `removeMember` | ✓ VERIFIED | Os quatro importados por `LineupBoard` |
| `src/app/times/[id]/LineupBoard.tsx` | Editor so do dono | ✓ VERIFIED | Montado por `page.tsx` so quando `isOwner` |
| `src/app/times/[id]/LeaveTeam.tsx` | "Sair do time" do membro | ✓ VERIFIED | Montado por `page.tsx` so quando `!isOwner`; chama `leaveTeam` |
| `src/components/ConfirmInline.tsx` | Confirmacao destrutiva inline | ✓ VERIFIED | Usado por `LeaveTeam` e `LineupBoard` |
| `src/components/Pitch.tsx`, `RosterPanel.tsx` | Leitura (Server) e modo editavel | ✓ VERIFIED | `onPick`/`onSelect` opcionais; sem eles sao so leitura |
| `src/app/times/actions.ts` (`leaveTeam`), `times/page.tsx` (alerta `ok=saiu`) | Saida do time e mensagem | ✓ VERIFIED | Cookie do ultimo time limpo; `ok` so aceita o codigo exato |
| `tests/lineup.test.mjs` | Casos dos helpers | ✓ VERIFIED | Passa |

### Key Link Verification

| De | Para | Via | Status | Detalhes |
| -- | ---- | --- | ------ | -------- |
| `times/[id]/page.tsx` | `LineupBoard` / `Pitch`+`RosterPanel` | `isOwner ? <LineupBoard/> : <Pitch/>...` | WIRED | Decisao no servidor |
| `LineupBoard` | `actions.ts` | `moveToSlot`, `setPosition`, `setNumber`, `removeMember` | WIRED | |
| `moveToSlot` | `public.set_lineup_slot` | `supabase.rpc('set_lineup_slot', {p_team,p_user,p_slot})` | PARTIAL | Nomes batem com a funcao; so efetivo depois da migration aplicada |
| `setNumber` | unique `(team_id, number)` | 23505 -> `numberTaken` | PARTIAL | So efetivo depois da migration aplicada |
| `LeaveTeam` | `leaveTeam` | `onConfirm` -> `leaveTeam(teamId)` | WIRED | Redireciona para `/times?ok=saiu` |
| `LineupBoard` | `ConfirmInline` | "Remover do time" so se `sel.role !== 'owner'` | WIRED | |
| `Pitch`/`RosterPanel` | `LineupBoard` | `onPick`/`onSelect`/`disabled` | WIRED | |

### Data-Flow Trace (Level 4)

| Artifact | Variavel | Fonte | Dados reais | Status |
| -------- | -------- | ----- | ----------- | ------ |
| `Pitch` / `RosterPanel` / `LineupBoard` | `players` (`position`, `number`, `slot`, `name`, `avatar_url`) | `team_members` + `profiles(name, avatar_url)` em `page.tsx`, ordenado por `joined_at`, `user_id` | Sim | ✓ FLOWING |
| `page.tsx` | `isOwner` | `teams.owner_id` vs `getUser()` | Sim | ✓ FLOWING |
| Painel apos acao | props novas | `revalidatePath('/times/<id>')` nas actions | Sim (nao exercitado em navegador) | ✓ FLOWING |

### Behavioral Spot-Checks

| Comportamento | Comando | Resultado | Status |
| ------------- | ------- | --------- | ------ |
| Testes unitarios | `npm test` | 34 passam, 0 falham | ✓ PASS |
| Tipos | `npm run typecheck` | sem erros | ✓ PASS |
| Build | `npm run build` | nao reexecutado | ? SKIP |
| Troca atomica, unique do numero, foco por teclado, remover/sair | exigem Supabase com a migration e navegador | | ? SKIP (viram itens humanos) |

### Probe Execution

Nenhuma probe declarada nos planos e nenhuma `scripts/*/tests/probe-*.sh` no repositorio. Pulado.

### Requirements Coverage

| Requisito | Plano de origem | Descricao | Status | Evidencia |
| --------- | --------------- | --------- | ------ | --------- |
| ESC-01 | 02-03 | Dono define a posicao de cada jogador | ? NEEDS HUMAN | Truth 1; codigo ligado, fluxo nao exercitado |
| ESC-02 | 02-01, 02-03 | Dono define o numero da camisa | ? NEEDS HUMAN | Truths 1, 7, 8; unique so apos a migration |
| ESC-03 | 02-01, 02-02 | Dono poe titular no slot 1-5 ou manda para o banco | ? NEEDS HUMAN | Truths 2, 7, 8; `set_lineup_slot` so apos a migration |
| ESC-04 | 02-02 | Interacao estilo menu de jogo, toque e teclado | ? NEEDS HUMAN | Truth 3 |
| ESC-05 | 02-01, 02-02 | Membro nao dono ve sem controles de edicao | ✓ SATISFIED (UI); rejeicao no banco pendente da migration | Truths 4, 5 |
| ESC-06 | 02-01, 02-04, 02-05 | Dono remove jogador; jogador sai do time | ? NEEDS HUMAN | Truth 6 |

Os seis IDs dos frontmatters dos planos existem em `.planning/REQUIREMENTS.md` (ainda marcados "Pending" na tabela de rastreio) e os seis mapeados para a Fase 2 aparecem em algum plano. Nenhum requisito orfao.

### Anti-Patterns Found

| Arquivo | Linha | Padrao | Severidade | Impacto |
| ------- | ----- | ------ | ---------- | ------- |
| (varredura de `TODO/FIXME/XXX/TBD/HACK` em `src`, `tests` e na migration) | - | nenhum | - | - |
| `src/app/times/page.tsx` | 11-13 | `?ok=saiu&time=...` deixa qualquer link montar o texto do alerta (IN-04 da revisao, aberto) | ℹ️ Info | So texto escapado; spoofing de conteudo, sem XSS |
| `src/lib/lineup.ts` / `actions.ts` | - | 23505 e 40P01 em disputa por slot caem na mensagem generica "Verifique a conexao" (IN-02, aberto) | ℹ️ Info | Mensagem imprecisa em corrida rara |
| `LineupBoard.tsx` | 139-152 | `removeMember` em jogador ja removido nao da aviso (IN-03, aberto) | ℹ️ Info | A linha some sem mensagem |
| `actions.ts` / `accept_invite` | - | Jogador removido volta com o link de convite antigo (WR-04, tratado so no texto) | ⚠️ Warning | Decisao de produto, vira item humano |

Nenhum uso de service role. Os cinco warnings da revisao (WR-01..WR-05) constam como tratados no codigo atual (try/catch em `save`, `aria-disabled`, `order` no elenco, `aria-pressed` so no selecionado).

### Human Verification Required

Ver o frontmatter `human_verification`. Ordem sugerida:

1. **Aplicar a migration (bloqueante)**. Rodar o bloco 1 de `02-verify.sql`, colar `20261211000000_escalacao.sql` no SQL Editor, rodar os demais blocos e registrar o resultado em `02-01-SUMMARY.md`.
2. **Posicao e numero** (SC1) como dono.
3. **Titulares, banco e troca** (SC2) como dono, incluindo disputa pelo mesmo slot vago.
4. **Teclado, toque e leitor de tela** (SC3).
5. **Membro nao dono** com segunda conta: sem controles no HTML e banco recusando update e rpc (SC4).
6. **Remover e sair** (SC5).
7. **Visual** do painel em 360x740, iPhone e 1280x800.
8. **Decisao WR-04**: jogador removido voltar com convite antigo.
9. **Proibicoes sinalizadas** (unverified-prohibition): revisar os cinco itens do frontmatter.

### Gaps Summary

Sem gaps de codigo. As pendencias sao de verificacao em ambiente real: a migration nao aplicada (bloqueante pelo plano 02-01), quatro comportamentos sem teste (posicao/numero, troca atomica, teclado, remover/sair), a rejeicao no banco ao nao-dono, e uma decisao de produto sobre o convite apos remocao. A fase nao deve ser marcada como concluida ate a migration ser aplicada e os resultados registrados.

Nota: a fase esta marcada `Mode: mvp` no ROADMAP, mas o objetivo nao esta no formato "As a ..., I want to ..., so that ...". Como na Fase 1, a verificacao seguiu o objetivo e os cinco criterios do ROADMAP em vez da tabela de cobertura de fluxo de usuario.

---

_Verificado: 2026-12-10_
_Verificador: Claude (gsd-verifier)_
