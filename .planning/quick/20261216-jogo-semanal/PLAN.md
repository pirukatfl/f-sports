# Quick: jogo toda semana e link direto da presença

**User (2026-12-16):** "agora temos que poder marcar a recorrencia do jogo, por exemplo, jogamos todas terças, então todo mundo vai confirmando para o jogo, passou do dia do jogo, zera os confirmados novamente, e devemos ter um link que seja direto para a cofirmação do jogo"

## Decisões

- **Recorrência = semanal**, no mesmo dia da semana e hora do jogo. Um campo `team_games.weekly boolean` (padrão false). Só "toda semana": quinzenal/mensal fica para depois se pedirem.
- **Virada lazy, sem cron.** Cada jogo continua sendo uma linha de `team_games` com a própria lista de presença. Quando o jogo semanal fica `past` (pela regra única de `game_phase`: 12 horas depois do horário, ou encerrado à mão), a função `roll_team_games(p_team default null)` fecha o antigo e abre o próximo (mesmo local, reservas e hora, `starts_at + 7 dias * n`, o primeiro no futuro, conta feita no relógio de São Paulo). A lista nova começa vazia: é o "zera os confirmados". Ninguém precisa estar no app no momento: a primeira leitura depois disso vira o jogo.
  - Quem chama: `readGame` (página do time, aba Jogo do admin) e `/times` antes do `team_game_summary`. Erro da chamada é ignorado (app novo com banco velho continua funcionando).
  - Acesso: membro do time (`is_team_member`, já ignora conta bloqueada) ou `is_admin()`; sem acesso = não faz nada (é chamada em leitura). Trava o time `for update` e confere de novo (duas abas ao mesmo tempo não criam dois jogos). Ordem: time, jogo.
- **Cancelar um jogo semanal cancela só aquele.** O aviso de cancelado fica até 12 h depois do horário; depois disso abre o da semana seguinte. Para parar de repetir: editar o jogo e desmarcar "Repetir toda semana".
- **Encerrar um jogo semanal** abre o próximo na hora (na próxima leitura).
- **Link da presença fixo por time:** `/times/[id]/jogo`. Não muda de semana para semana, dá para fixar no grupo do WhatsApp. Sem login, o proxy já manda para `/login?next=/times/[id]/jogo` e volta. Membro: redirect para `/times/[id]?ver=jogo` (aba com os botões de presença). Quem não é do time: tela curta "Você não está neste time" com orientação para pedir o convite e link para "Meus times".
- **Compartilhar:** botão "Compartilhar link da presença" na aba Jogo para qualquer pessoa do time (não só quem administra), e o "Chamar a galera" do NextStep passa a usar o link fixo.
- **Admin:** o formulário do jogo é o mesmo componente (`GameForm` via `GameBoard`), então o admin marca/desmarca a recorrência; a tag "Toda terça" aparece no quadro do admin também.

## Task 1: migration `supabase/migrations/20261220000000_jogo_semanal.sql`

Em uma transação, com pré-voo (exige a 20261219 aplicada: gatilho `lock_member_ratings` existe; e recusa colar de novo: coluna `weekly` já existe).

1. `alter table team_games add column weekly boolean not null default false`.
2. `open_team_game` e `update_team_game`: drop + create com `p_weekly boolean default false` no fim (chamada antiga de 4 argumentos continua valendo; com duas versões o PostgREST ficaria ambíguo). Corpo igual ao da 20261217100000 (is_team_manager), gravando `weekly`. Grants de novo.
3. `team_game_summary`: drop + create com a coluna nova `weekly boolean` no fim (corpo igual ao da 20261217100000). Grants de novo.
4. `roll_team_games(p_team uuid default null) returns int` (quantos virou), security definer, `search_path = ''`, revoke de public/anon, grant a authenticated. Times: os do `active_uid()` (ou só `p_team`, se membro ou admin). Para cada time cujo jogo mais recente (`order by created_at desc limit 1`) é `weekly` e `game_phase = 'past'`: trava o time, relê, `update status='closed'` se estava open, insere o próximo com `created_by` do antigo.
5. `notify pgrst, 'reload schema'` fora da transação.

## Task 2: app

- `src/lib/game.ts`: `GameSummary.weekly`, `GameForm.weekly: boolean`, `checkGame` devolve `weekly` (só `true` estrito conta); textos puros: `weeklyLabel(when)` → "Toda terça", `weeklyField(day)` → "Repetir toda terça" (ou "Repetir toda semana" sem dia), `presenceLinkText(when, place, url)`, `cancelQuestion`/`closeQuestion` com o aviso do jogo semanal. Testes em `tests/game.test.mjs`.
- `src/lib/game-write.ts`: `rollGames(db, teamId?)` (ignora erro); `readGame` chama antes; `writeGame` manda `p_weekly`; se o banco ainda não tem a função nova (`PGRST202`) e não é semanal, tenta de novo sem `p_weekly`.
- `src/components/GameForm.tsx`: checkbox "Repetir toda <dia>", começa com o `weekly` do último jogo (abrir) ou do atual (editar).
- `src/components/GameBoard.tsx` e `GameStrip.tsx`: tag "Toda terça" quando semanal; GameBoard recebe `shareUrl?` e mostra o botão de compartilhar o link da presença.
- `src/app/times/[id]/jogo/page.tsx`: o link fixo (acima). `src/app/times/page.tsx`: chama `rollGames` antes do resumo. `src/app/times/[id]/page.tsx`: `callText` e o botão usam `/times/[id]/jogo`.
- Docs: CLAUDE.md (domínio: `weekly`, `roll_team_games`, link fixo).

## Verificação

`npm test`, `npm run typecheck`, `npm run build`. Commit na main e push. O usuário cola a migration no SQL Editor (logo depois do deploy; até lá, o jogo funciona como antes e só "Repetir toda semana" não salva).
