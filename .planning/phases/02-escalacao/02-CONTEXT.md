# Phase 2: Escalação - Context

**Gathered:** 2026-12-10
**Status:** Ready for planning

<domain>
## Phase Boundary

O dono do time define posição, número da camisa e titulares (slots 1 a 5) de cada jogador, com uma interação estilo menu de jogo ("selecionar jogador → escolher destino") que funciona por toque e por teclado. Todos os membros veem o resultado no elenco e no campinho; quem não é dono não vê controles de edição e o banco rejeita alterações dele. O dono remove jogadores e um jogador pode sair do time.

Requisitos: ESC-01, ESC-02, ESC-03, ESC-04, ESC-05, ESC-06.
Fora desta fase: notas de habilidade (fase 3), transferir a posse do time, apagar o time, formações diferentes de 1-2-1.

</domain>

<decisions>
## Implementation Decisions

> As decisões D-01 a D-05 foram confirmadas pelo usuário em 2026-12-10 ("vá nas recomendadas").

### Onde se edita
- **D-01:** A edição acontece **direto na página do time** (`/times/[id]`), sem modo separado. O dono toca (ou foca e aperta Enter) num jogador no elenco ou num slot do campinho; isso seleciona o jogador e abre um painel/menu com: posição (GOL/FIX/ALA/PIV), número da camisa e destino ("Slot 1…5" ou "Banco"), mais "Remover do time". Para membro comum, nada disso é renderizado (ESC-05).
- **D-02:** O fluxo de menu de jogo vale também no campinho: com um jogador selecionado, tocar num slot do campinho (ocupado ou vago) é o "destino". Esc ou "Cancelar" desfaz a seleção. Tudo navegável por teclado (Tab/Enter/Esc, foco visível, `aria-pressed`/`aria-selected` adequados).

### Slot ocupado
- **D-03:** Mandar um jogador para um slot ocupado **troca os dois de lugar**: o que estava no slot vai para onde o selecionado estava (outro slot ou o banco). A troca é atômica no banco — a `unique (team_id, slot)` atual impede dois updates simples em sequência, então o planejador escolhe entre uma função SQL (ex.: `set_lineup_slot(team, user, slot)` que confere `is_team_owner`) ou tornar a constraint `deferrable`. — **Reversibility:** costly — exige migration nova.

### Slot e posição
- **D-04:** O campinho continua 1-2-1 com papéis fixos por slot: 1 = GOL, 2 = FIX, 3 e 4 = ALA, 5 = PIV. Ao colocar um jogador num slot, a posição do slot é **sugerida e aplicada se o jogador ainda não tiver posição**; o dono pode mudar a posição livremente depois (posição e slot não são travados entre si). Mandar para o banco não apaga a posição.

### Número da camisa
- **D-05:** Número de 1 a 99, **único por time**. Migration nova adiciona `unique (team_id, number)` (nulos permitidos). Erro de conflito aparece em pt-BR: "Número já usado por <nome>". O dono pode limpar o número (null). — **Reversibility:** one-way — migration aplicada pelo usuário no SQL Editor do Supabase; antes do unique, a migration resolve duplicatas existentes (ex.: zera o número dos repetidos, mantendo o mais antigo).

### Salvar
- **D-06:** Cada mudança **salva na hora** (Server Action por ação, ou chamada RPC), e a página revalida. Sem botão "Salvar escalação". Feedback curto de sucesso/erro em pt-BR; erros de RLS viram mensagem amigável.

### Remover e sair
- **D-07:** "Remover do time" (dono, em outro jogador) e "Sair do time" (membro, para si) pedem **confirmação** antes. O dono **não pode sair** do próprio time — a policy atual já impede (`role <> 'owner'`); o botão "Sair" não aparece para o dono. Quem sai é levado para `/times`.
- **D-08:** Ao remover/sair, as notas daquele jogador no time somem junto. Hoje não há cascade (`peer_ratings` aponta para `teams` e `profiles`), então a migration da fase adiciona FKs compostas `(team_id, rated_id)` e `(team_id, rater_id)` para `team_members on delete cascade` (decisão do orquestrador, recomendada pela pesquisa; também impede que ex-membro edite notas antigas). Na troca de slot, o jogador deslocado para um slot também recebe a posição do slot se não tiver posição.

### Segurança (vale para o planejador)
- **D-09:** A policy "dono escala" (`for update using is_team_owner(team_id)`) não tem `with check` nem restrição de colunas: hoje o dono poderia mudar `role`, `user_id` ou `team_id` de uma linha. A migration da fase deve fechar isso (ex.: `with check` + revogar update de colunas que não sejam `position, number, slot`, ou passar tudo por função `security definer`). O dono não pode rebaixar a si mesmo nem promover outro a dono nesta fase.

### Claude's Discretion
- Formato visual do painel do jogador (bottom sheet no mobile, card no rail ou popover no desktop), seguindo `docs/DESIGN.md` e as classes existentes.
- Entrada do número (input numérico vs seletor).
- Se a mudança usa Server Actions com `revalidatePath` ou RPC pelo cliente; preferência por Server Actions (padrão do projeto).
- Destaque visual do jogador selecionado e dos destinos válidos (estilo cursor de menu de jogo 16-bit, arte própria).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `.planning/ROADMAP.md` (Phase 2: objetivo e critérios de sucesso)
- `.planning/REQUIREMENTS.md` (ESC-01 a ESC-06)
- `CLAUDE.md` (regras: RLS em toda tabela, migration nova, Server Actions, sem dependências novas)
- `AGENTS.md` (Next.js 16 difere do conhecido: ler `node_modules/next/dist/docs/` antes de codar)
- `docs/DESIGN.md` (tokens, tabela, campinho, voz pt-BR)
- `docs/BRIEFING.md` (item 5 e "Escalação: interação estilo menu")
- `docs/design/prototipos/02._campinho_e_elenco_iss.html` e `docs/design/prototipos/02b._campinho_e_elenco_mobile.html`
- `supabase/migrations/20261209000000_init.sql` (`team_members`, `is_team_owner`, policies "dono escala" e "dono remove ou jogador sai")
- `.planning/phases/01-perfil-com-foto/01-CONTEXT.md` (decisões anteriores: perfil só nome + foto; camisa e posição por time)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/components/Pitch.tsx`: 5 slots com coordenadas fixas (`SPOTS`), mostra avatar + número. Precisa virar interativo só para o dono (provavelmente um wrapper client).
- `src/components/RosterPanel.tsx`: tabela de titulares + "Reservas". Linhas viram selecionáveis para o dono.
- `src/app/times/[id]/page.tsx`: já busca `role, position, number, slot` e monta `Player[]`; sabe o `user.id`, então dá para derivar `isOwner`.
- `src/app/times/actions.ts`: padrão de Server Actions (`createTeam`, `createInvite`) com redirect de erro por query string.
- `src/components/SubmitButton.tsx`, classes `.btn`, `.field`, `.card`, `.tag`.

### Integration Points
- Novas Server Actions em `src/app/times/actions.ts` (ou `src/app/times/[id]/actions.ts`).
- Nova migration em `supabase/migrations/` para: unique do número, troca atômica de slot e endurecer a policy de update.
- `src/lib/types.ts`: `Player` já tem os campos necessários.

</code_context>

<specifics>
## Specific Ideas

- Referência de interação: menu de escalação de jogo de futebol 16-bit (cursor no jogador, depois no destino), com arte e telas próprias.
- Campinho mostra "vago" nos slots vazios (já existe) e deve deixar claro, para o dono, que slots vagos são destinos.

</specifics>

<deferred>
## Deferred Ideas

- Transferir a posse do time / sair sendo dono — fase futura.
- Formações alternativas (2-2, 1-1-2) — fase futura.
- Arrastar e soltar (drag and drop) — pode vir depois; o fluxo de seleção cobre toque e teclado.

</deferred>

---

*Phase: 02-escalacao*
*Context gathered: 2026-12-10*
