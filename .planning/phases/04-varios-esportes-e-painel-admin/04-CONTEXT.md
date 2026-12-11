# Phase 4: Vários esportes e painel admin - Context

**Gathered:** 2026-12-11
**Status:** Ready for planning

<domain>
## Phase Boundary

O app deixa de ser só futsal. Um admin cadastra esportes num painel próprio em `/admin` (dentro do app, mesmo login Google/email): nome, número de titulares, formação, posições e habilidades. Ao criar um time, o dono escolhe o esporte. Campinho, escalação e avaliação passam a usar as posições, os titulares e as habilidades do esporte do time. Futsal continua funcionando igual, como o primeiro esporte cadastrado.

Requisitos: ESP-01, ESP-02, ESP-03, ESP-04, ESP-05.
Fora desta fase: desenho de campo próprio por esporte, PWA/produção (fase 5), SMTP (fase 5), Payload CMS (descartado pelo usuário).

</domain>

<decisions>
## Implementation Decisions

> D-01 a D-06 foram propostas com recomendação e confirmadas pelo usuário em 2026-12-11 ("vamos pelas recomendações").

### Admin
- **D-01:** Admin é um usuário marcado no banco. O usuário se marca uma vez com um comando no SQL Editor (o plano entrega o SQL, ex.: `insert into public.admins(user_id) select id from auth.users where email = '...'` ou coluna `profiles.is_admin` que o próprio usuário não consegue alterar). Função `public.is_admin()` (security definer, search_path vazio) usada nas policies. Quem não é admin não vê `/admin` (redireciona ou 404) e o banco rejeita escrita nas tabelas de esportes/posições/habilidades. Nunca service role.

### Formação
- **D-02:** O admin escreve a formação como linhas separadas por hífen (ex.: `1-2-1` futsal, `1-4-4-2` futebol). O primeiro número é o goleiro/linha de trás. A soma é o número de titulares (validação: soma = titulares, cada linha ≥ 1, total entre 1 e 15 — o planejador ajusta o teto). O campinho calcula as posições (x%, y%) dos slots a partir das linhas, sem coordenadas manuais. `team_members.slot` passa a ir de 1 até o número de titulares do esporte do time (hoje o banco limita 1–5: nova migration troca o check por validação contra o esporte).

### Posições
- **D-03:** Cada esporte tem sua lista de posições (sigla curta + nome, ordem). Cada vaga (slot) da formação sugere uma posição (equivalente ao `SLOT_POSITION` de hoje), configurável pelo admin. `team_members.position` deixa de ser enum fixo GOL/FIX/ALA/PIV e passa a referenciar a posição do esporte do time (validação no banco). Futsal semeado com GOL/FIX/ALA/PIV e sugestões 1 GOL, 2 FIX, 3 ALA, 4 ALA, 5 PIV.

### Esporte do time
- **D-04:** O dono escolhe o esporte ao criar o time (lista de esportes ativos; padrão futsal). O esporte **não muda** depois (já garantido: dono só pode atualizar `name` desde a fase 3).

### Desativar esporte
- **D-05:** Esporte tem flag `active`. Desativado: times existentes continuam funcionando normalmente; ninguém cria time novo com ele (validação no insert de `teams`). Sem exclusão física de esporte com times.

### Campinho
- **D-06:** Um desenho genérico para todos os esportes, mudando só o formato (proporção/marcações simples: quadra ou campo). Desenho próprio por esporte fica para depois.

### Herdado das fases anteriores
- `sports`, `skills.sport`, `skills.short`, `teams.sport` já existem (fase 3, migration `20261212000000_habilidades.sql`), com chaves de texto estáveis. Habilidades: admin cria/edita/desativa; habilidade com notas não pode ser apagada fisicamente (FK) — usar desativar/ocultar.
- Média do time só conta habilidades com 2+ votos (`MIN_VOTES`), e sem média vale a autoavaliação com tag "Auto"/"Time" (fase 3, D-10/D-11).
- Embeds `team_members → profiles` nomeiam a FK `profiles!team_members_user_id_fkey`.
- Migrations são aplicadas pelo usuário no SQL Editor; nunca editar migrations aplicadas.

### Claude's Discretion
- Layout do `/admin` (lista de esportes → formulário do esporte com seções Formação, Posições, Habilidades), seguindo `docs/DESIGN.md` e as classes existentes.
- Tabela `admins` vs coluna em `profiles` (o requisito é que o usuário comum não consiga se promover).
- Como renomear chaves: chaves são imutáveis; o admin edita só rótulos.

</decisions>

<canonical_refs>
## Canonical References

- `.planning/ROADMAP.md` (Phase 4), `.planning/REQUIREMENTS.md` (ESP-01..05), `.planning/PROJECT.md`
- `CLAUDE.md`, `AGENTS.md`, `docs/DESIGN.md`, `docs/design/prototipos/`
- `supabase/migrations/20261209000000_init.sql`, `20261211000000_escalacao.sql` (slot 1–5, `set_lineup_slot`, posições), `20261212000000_habilidades.sql` (sports, skills.sport, teams.sport)
- `.planning/phases/02-escalacao/02-CONTEXT.md` (escalação: troca de slot, posição sugerida pelo slot)
- `.planning/phases/03-habilidades/03-CONTEXT.md` (D-10/D-11)

</canonical_refs>

<code_context>
## Existing Code Insights

Pontos fixos de futsal que precisam virar dados do esporte:
- `src/lib/types.ts`: `type Position = 'GOL' | 'FIX' | 'ALA' | 'PIV'`
- `src/lib/lineup.ts`: `SLOT_POSITION`, `POSITIONS`, `parsePosition`, `parseSlot` (1–5), `describeMove`
- `src/components/Pitch.tsx`: coordenadas fixas dos 5 slots (1-2-1)
- `src/app/times/[id]/page.tsx`: texto "Formação 1-2-1"
- `src/app/times/[id]/LineupBoard.tsx`: usa `POSITIONS` e `SLOT_POSITION`
- `src/app/times/actions.ts` `createTeam`: insere só `name` (precisa do esporte)
- Banco: check de `slot` 1–5 e de `position` no `init.sql`/`escalacao.sql`; `set_lineup_slot` valida slot.

</code_context>

<deferred>
## Deferred Ideas

- Desenho de campo próprio por esporte.
- Endurecer no banco o mínimo de 2 votos (hoje só na interface).
- SMTP próprio para e-mail de confirmação (fase 5).
- Bloquear link de convite antigo para jogador removido (pergunta aberta da fase 2).

</deferred>

---

*Phase: 04-varios-esportes-e-painel-admin*
*Context gathered: 2026-12-11*

## Ajuste de decisão (2026-12-11, orquestrador)

- **D-02 (revisado):** A formação lista só as **linhas de linha (sem goleiro)**, como se fala no esporte (futsal `1-2-1`, futebol `4-4-2`, vôlei `3-3`). Cada esporte tem `has_goalkeeper` (padrão true). Titulares = soma das linhas + 1 se tiver goleiro. Slot 1 = goleiro quando houver; os demais seguem linha a linha de trás para frente. Futsal continua `1-2-1` + goleiro = 5 slots, com a numeração de hoje.
- **D-06 (complemento):** `sports.pitch` = `'quadra' | 'campo'`, escolhido pelo admin.
