# Phase 3: Habilidades - Context

**Gathered:** 2026-12-11
**Status:** Ready for planning

<domain>
## Phase Boundary

Cada jogador tem duas notas por habilidade: a autoavaliação (global, no perfil) e a média das notas dos colegas em cada time. O usuário define a própria autoavaliação em "Meu perfil", avalia colegas em "Avaliar" (escolhe time → colega → notas) e pode alterar depois. A ficha do jogador no time mostra, por habilidade, autoavaliação e média do time com número de votos; a nota geral no elenco é a média dos colegas naquele time.

Requisitos: HAB-01, HAB-02, HAB-03, HAB-04, HAB-05.
Fora desta fase: ocultar média até mínimo de votos (HAB-06, v2), histórico de notas, PWA/produção (fase 4).

</domain>

<decisions>
## Implementation Decisions

> D-01 a D-05 foram confirmadas pelo usuário em 2026-12-11 ("vamos seguir com as recomendações").

### Escala (herdada da fase 1, D-11)
- **D-00:** Notas são inteiros de **40 a 99**. Migration nova troca os `check` de `self_ratings.score` e `peer_ratings.score` para `between 40 and 99`; antes, converte dados antigos 1–10 se existirem (ex.: `40 + round((score-1) * 59 / 9)`) ou apaga-os — o planejador escolhe e registra. Atualizar HAB-01/HAB-02 (REQUIREMENTS.md), a Key Decision "Notas de 1 a 10" (PROJECT.md) e o DESIGN.md (nota inteira). — **Reversibility:** one-way — migration aplicada pelo usuário no SQL Editor.

### Anonimato
- **D-01:** As notas dos colegas são **anônimas**. Cada usuário vê só as notas que ele mesmo deu (para poder editar) e as **médias** (`team_skill_averages`). A policy "notas visíveis ao time" (select para qualquer membro) é trocada por "vejo as notas que dei" (`rater_id = auth.uid()`), e a view de médias passa a ser lida de forma que membros do time vejam médias e votos sem ver linhas individuais (ex.: view `security definer`/função que filtra por `is_team_member(team_id)`, ou `security_invoker` sobre uma função agregadora). O planejador escolhe o mecanismo; o requisito é: nenhuma consulta de um membro devolve `rater_id` + `score` de outra pessoa. — **Reversibility:** costly — policy/view em migration.

### Nota geral
- **D-02:** A nota geral no elenco é **inteira** (ex.: `84`), média das médias por habilidade dos colegas naquele time, arredondada. Sem votos: `-`. Isso substitui o "uma casa decimal" de HAB-05 (atualizar REQUIREMENTS.md).

### Habilidade em branco
- **D-03:** Na avaliação de um colega (e na autoavaliação), cada habilidade pode ficar **sem nota** ("Não sei"). Sem nota = nenhuma linha gravada (ou a linha é apagada se existia). Média e votos contam só quem deu nota naquela habilidade.

### Controle de nota
- **D-04:** Cada habilidade usa um **slider nativo** (`<input type="range" min=40 max=99>`) com o número ao lado, mais a opção "Não sei". Envio por botão "Enviar avaliação"/"Salvar" (não salva a cada arraste). Acessível por teclado (setas) — sem dependências novas.

### Ficha do jogador
- **D-05:** Tocar num jogador no elenco abre a **ficha** com as 7 habilidades: autoavaliação e média do time (com votos). Para membro comum, a ficha abre num painel/seção na página do time (o elenco passa a ser selecionável também para membros, só para ver a ficha). Para o dono, a ficha aparece dentro do painel de escalação já existente (`LineupBoard`), abaixo dos controles. Isso revoga D-10 da fase 1 ("tocar num jogador continua sem ação").

### Avaliar
- **D-06:** Nova rota privada `/avaliar` (habilita o item "Avaliar" da barra inferior, hoje "em breve"): escolhe o time (padrão: último time aberto, cookie `fs_last_team`), lista os colegas (sem o próprio usuário) com estado "Pendente" ou "Nota NN", e ao escolher um colega mostra as 7 habilidades com "Autoavaliação dele: NN" como referência (protótipo 05). Texto: "Sua avaliação entra na média de {nome} apenas dentro do {time}." O usuário pode alterar a nota depois (upsert).
- **D-07:** Autoavaliação em "Meu perfil" (`/perfil`), seção nova abaixo da identidade (protótipo 03), com os mesmos controles de D-04 e "Média por time" (lista dos times com a nota geral do usuário em cada um).

### Regras no banco (HAB-03)
- **D-08:** Ninguém avalia a si mesmo (já existe `check (rater_id <> rated_id)`) nem quem não é do mesmo time (policy de insert já confere; manter e acrescentar `with check` equivalente no update). Desde a fase 2, as notas têm FK composta para `team_members` com cascade.
- **D-09:** Embeds PostgREST de `team_members` para `profiles` devem nomear a FK (`profiles!team_members_user_id_fkey(...)`): desde a fase 2 há dois caminhos e o embed sem nome dá erro PGRST201.

### Claude's Discretion
- Layout exato de `/avaliar` e da ficha, seguindo `docs/DESIGN.md` e protótipos 03/05; rótulos curtos das habilidades (CHU, PAS, DRI, MAR, VEL, FIS, GOL).
- Server Actions vs cliente para salvar notas (preferência: Server Actions, padrão do projeto).
- Mecanismo exato do anonimato (D-01), desde que testável no SQL Editor.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `.planning/ROADMAP.md` (Phase 3: objetivo e critérios)
- `.planning/REQUIREMENTS.md` (HAB-01 a HAB-05; HAB-06 é v2)
- `.planning/PROJECT.md` (Key Decisions — "Notas de 1 a 10" precisa ser atualizada)
- `CLAUDE.md`, `AGENTS.md`
- `docs/DESIGN.md`
- `docs/design/prototipos/03._meu_perfil_e_autoavalia_o.html` (autoavaliação e "Média por time")
- `docs/design/prototipos/05._avaliar_colegas_do_time.html` (fluxo Avaliar; os nomes de habilidade do protótipo diferem — vale a tabela `skills` do banco)
- `supabase/migrations/20261209000000_init.sql` (`skills`, `self_ratings`, `peer_ratings`, view `team_skill_averages`, policies de notas)
- `supabase/migrations/20261211000000_escalacao.sql` (FKs compostas das notas para `team_members`)
- `.planning/phases/01-perfil-com-foto/01-CONTEXT.md` (D-11: escala 40–99)
- `.planning/phases/02-escalacao/02-CONTEXT.md`, `02-UI-SPEC.md` (painel de escalação onde a ficha entra para o dono)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/app/times/[id]/page.tsx`: já lê `team_skill_averages` e calcula `overall` (média das médias) e "Sua ficha neste time".
- `src/app/times/[id]/LineupBoard.tsx`: painel do dono; a ficha entra nele.
- `src/components/RosterPanel.tsx`: já aceita `onSelect` (modo selecionável) — pode servir ao membro para abrir a ficha.
- `src/app/perfil/`: página "Meu perfil" (fase 1) onde entra a autoavaliação.
- `src/components/BottomNav.tsx`: item "Avaliar" desabilitado com "em breve" — vira link para `/avaliar`.
- `src/lib/lineup.ts` + `tests/*.test.mjs`: padrão de lógica pura testável com `node --test`.

### Integration Points
- Nova migration `supabase/migrations/2026121X000000_habilidades.sql` (escala 40–99, anonimato, policies de update com check).
- Nova rota `src/app/avaliar/page.tsx` (+ actions).

</code_context>

<specifics>
## Specific Ideas

- Linha do colega na lista de Avaliar: "PENDENTE" quando o usuário ainda não deu nenhuma nota, "NOTA NN" (média do que ele deu) quando já deu.
- Na tela de avaliar colega: três números no topo — "Auto dele", "Média time", "Sua nota".

</specifics>

<deferred>
## Deferred Ideas

- HAB-06: ocultar média do time até mínimo de votos — v2.
- Bloquear o link de convite antigo para jogador removido — pergunta em aberto da fase 2.
- Validação no navegador da fase 2 — adiada pelo usuário em 2026-12-11.

</deferred>

---

*Phase: 03-habilidades*
*Context gathered: 2026-12-11*

## Ajuste pós-execução (2026-12-11, pedido do usuário)

- **D-10:** A nota exibida do jogador (elenco, "Sua nota", ficha) é a **média dos colegas** quando existe; senão é a **autoavaliação**. Uma tag mostra a origem: "Time" ou "Auto".
- **D-11:** A média do time só considera habilidades com **2 ou mais votos** (`MIN_VOTES = 2` em `src/lib/ratings.ts`). Com um voto só, a habilidade não entra na média (também evita revelar a nota de um único colega na tela). Aplicado na interface; o banco ainda devolve médias com 1 voto (endurecer no banco é opcional, exige migration).
