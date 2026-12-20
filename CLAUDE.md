# F-sports

PWA para times de pelada (futsal e outros esportes cadastrados no `/admin`): elenco, escalação, convite por link e avaliação de habilidades.
Produto completo em `docs/BRIEFING.md`.

## Stack
- Next.js 16 (App Router, `src/`), React 19, TypeScript strict
- Supabase: Auth (Google + email/senha), Postgres com RLS, Storage (`avatars`)
- PWA manual: `src/app/manifest.ts`, `public/sw.js`, `src/components/RegisterSW.tsx`
- CSS puro em `src/app/globals.css` seguindo o design system em `docs/DESIGN.md` (fontes Archivo + Geist Mono via `next/font`)

## Regras
- Economia: código enxuto, sem dependências novas sem necessidade clara. Sem Tailwind, UI kit, ORM ou lib de estado.
- Server Components e Server Actions por padrão; `'use client'` só quando houver interação no navegador.
- Supabase: `@/lib/supabase/server` no servidor, `@/lib/supabase/client` no navegador. Nunca usar service role no app.
- Autorização vive no banco (RLS). Toda tabela nova precisa de RLS e policies na mesma migration.
- Conta bloqueada vale em tudo. Toda tabela nova ganha, na mesma migration, a policy restritiva "conta bloqueada" (`as restrictive for all to authenticated using ((select not public.is_blocked()))`). Toda função `security definer` nova decide acesso com `active_uid()`, `is_team_member()`, `is_team_manager()`, `is_team_owner()` ou `is_admin()`, nunca só com `auth.uid()`, e tira o execute de `public` e `anon`. Dia a dia do time (escalação, formação, sorteio, jogo, presenças) usa `is_team_manager()`; nome, apagar, dono e administradores do time usam `is_team_owner()`. O bloco 1 de `.planning/phases/FS-07-mvp-da-partida/07-verify.sql` aponta o que faltou (é o mesmo da 04.3, de novo verde, mais as conferências do MVP).
- Schema só muda via nova migration em `supabase/migrations/` (nunca editar uma já aplicada).
- Rotas privadas são protegidas em `src/lib/supabase/proxy.ts` (lista `PUBLIC`).
- Visual: siga `docs/DESIGN.md` e os protótipos em `docs/design/prototipos/`; use as classes e variáveis existentes antes de criar novas. Arte própria; não copiar sprites, logos ou telas de jogos existentes.
- Textos da UI em português (pt-BR).
- Admin com controle total: toda funcionalidade nova ou alterada no app também precisa aparecer no painel `/admin` (ver, criar, editar, desativar/remover quando fizer sentido), na mesma fase. Permissão de admin vem do banco (`is_admin()` + RLS), nunca de service role.

## Regra obrigatória: movimento em toda tela (fase 6)
Toda tela nova ou alteração visual usa a skill **impeccable** (`.claude/skills/impeccable`: contexto → referência do
subcomando, como `animate` ou `polish` → `reference/craft-floor.md`) junto das skills de movimento do Emil Kowalski em
`.claude/skills/` (`animate` para decidir e construir, `choreograph` para várias peças juntas, `gestures` para arrastar,
`review-animations` antes do commit). Se faltarem, reinstale com `npx skills add emilkowalski/skills` (registro em
`skills-lock.json`) e a impeccable de https://github.com/pbakaus/impeccable.
- Brief da superfície em `.impeccable/surfaces/` (modo, tese, o que não anima); o do app é `app.md`.
- Só os tokens e classes do bloco "Movimento" de `src/app/globals.css` (`--ease-out`, `--ease-drawer`, `--ease-snap`,
  `--d-press`, `--d-state`, `--d-overlay`, `--d-moment`, `--d-confetti`, `--d-stagger`). Nenhuma curva ou duração solta, nenhuma biblioteca de animação.
- Invioláveis: conteúdo nasce visível; toda animação dentro de `prefers-reduced-motion: no-preference`; só
  `transform`/`translate`/`scale`/`opacity`/`clip-path`; 100–150 ms retorno, 150–300 ms estado, 300–500 ms painel,
  500–800 ms por peça só nos dois momentos autorais: o sorteio (onda de até ~1 s) e a revelação do MVP (coroa com `--d-moment`; confetes caem uma vez por ~2 s com `--d-confetti` e param; com movimento reduzido só os confetes parados); saída mais rápida que entrada; listas e
  campinho entram em onda (`--d-stagger`, teto de 10 passos), nunca vaga do campinho editável (remonta a cada toque);
  nada anima em ação de teclado repetida. Plano: sem sombra, brilho ou blur no movimento.
- A guarda é `tests/motion-css.test.mjs` (`npm test`). Decisões em `.planning/phases/06-movimento/06-CONTEXT.md`.

## Comandos
- `npm run dev` · `npm run build` · `npm run typecheck`

## Domínio (resumo)
- `profiles` (nome, foto) · `admins` (quem é admin; só o SQL Editor grava) · `is_admin()` (usada nas policies e no `/admin`)
- `blocked_users` (conta bloqueada; só funções leem e gravam; `set_user_blocked` bloqueia e desbloqueia, nunca um admin; quem está bloqueado não lê nem grava nada no banco e só o admin sabe) · `is_blocked()` (quem chama) · `active_uid()` (quem chama, ou null se bloqueado)
- `admin_users()` é a única leitura de e-mail do app, só para admin. Nome e foto de qualquer pessoa: policies de admin em `profiles` (só `name` e `avatar_url`) e no bucket `avatars`
- Um dono por time (índice): `teams.owner_id` decide, `team_members.role` acompanha, e só `admin_set_team_owner` troca os dois juntos · `admin_rename_team` · `admin_delete_team`
- `admin_team_invites` mostra só o final do link · `admin_revoke_invites(team, ref, before)` ("revogar todos" passa `before` = o `created_at` do link mais novo que a tela mostrava, e sem a 20261219 o app revoga link por link) · `admin_player_ratings` é a única leitura que diz quem deu a nota, só para admin · `admin_delete_ratings`
- Ordem das travas em função nova: esporte, time, jogo, elenco. Tirar um jogador do time (`team_members`, qualquer caminho, inclusive a cascata de apagar o time) passa antes pelo gatilho `lock_member_ratings`, que trava as notas dele em `peer_ratings` na ordem `(team_id, rater_id, rated_id, skill)`: dois jogadores que se avaliaram e saem juntos não se travam mais (40P01)
- `set_user_blocked` recusa valor nulo (`22023`). Server Actions do app (times, avaliar, perfil) perguntam `is_blocked` antes (`src/lib/blocked.ts`) e mandam a conta bloqueada para `/bloqueado`, porque o proxy só olha GET
- Notas abertas no time (D-15, mudada em 2026-12-16): `teams.ratings_visible` (padrão desligado; o time lê, só `set_team_ratings_visible` grava, chamada pelo dono ou pelo admin, nunca por administrador do time). Ligado, o dono e os administradores do time veem quem deu cada nota, por `team_player_ratings(team, rated)`; o jogador comum não vê quem o avaliou (`my_team_ratings` ficou vazia). Desligado, só médias. As policies de `peer_ratings` continuam "só as notas que dei"
- Telas da D-15: cartão "Notas abertas no time" (`src/components/RatingsOpen.tsx`) do dono em `/times/[id]` e do admin na aba Time; só o dono vê o cartão. A página `/times/[id]/notas` ("Notas do time") é do dono e dos administradores do time, lê só `team_player_ratings`, nunca `peer_ratings`. `raterNotice` (`src/lib/ratings.ts`) diz em `/avaliar` quem vê o nome de quem deu a nota
- Modo 1 time / 2 times: `teams.lineup_two`, só `set_lineup_two` grava (dono, administrador do time ou admin; recusa voltar a 1 time com titular no Time B) · `invite_preview(token)` é a prévia do convite antes do login (aberta a `anon`, nada para conta bloqueada)
- Administradores do time (D-14): `team_members.role` é `owner`, `manager` ou `member`; `is_team_manager()` = o dono ou um administrador do time (conta bloqueada não conta); só `set_team_manager` muda o papel, chamada pelo dono ou pelo admin. O administrador do time faz o dia a dia e remove só jogador comum; só o dono renomeia, apaga, escolhe administradores e remove administrador; passar o time é do admin
- `sports` (`formation` = só as linhas de linha, ex. `1-2-1`; `has_goalkeeper`; `starters` gerado = soma das linhas + goleiro; `shape` = um dos 8 desenhos de quadra de `src/lib/courts.ts`: quadra (futsal), campo, society, volei, areia, basquete, handebol, futebol_areia; `active`) · `positions` (sigla por esporte, chave imutável) · `sport_slots` (só a posição sugerida de cada vaga; vale enquanto o time segue a formação do esporte; um gatilho acompanha a formação)
- `teams` (dono, `sport` escolhido na criação, nunca muda; `formation` própria, null = segue o esporte, só muda por `set_team_formation`, dono, administrador do time ou admin; o elenco não tem limite) · `team_members` (`sport` copiado do time; `position` = sigla do esporte, número, `slot` 1..titulares do time = titular, aponta para `team_slots`, null = banco; `set_lineup_slot` é para dono, administrador do time ou admin)
- `team_slots` (uma linha por titular do time; só gatilhos gravam; vaga que some manda o jogador para o banco)
- `team_invites` (token com validade; `accept_invite(token)` faz o usuário entrar; `invite_team_name(token)` dá o nome do time)
- `team_draws` + `team_draw_players` (último sorteio do time; só `save_team_draw` / `clear_team_draw` gravam, dono, administrador do time ou admin; `save_team_draw` recusa com `PT409` sorteio feito com outra formação e, com jogo aberto, também recebe a lista de presença da prévia e recusa com `PT412` se ela mudou; o time e o admin leem; não muda a escalação)
- `team_games` (um jogo aberto por time; data, local e reservas do jogo inteiro; `game_phase` é o único lugar com a regra das 12 horas; só `open_team_game`, `update_team_game`, `cancel_team_game` e `close_team_game` gravam, dono, administrador do time ou admin)
- Vaga do gol (vaga 1 de cada lado): só goleiro (`goalBlock` em `src/lib/lineup.ts`, usada pelo `LineupBoard`; o sorteio já a respeita). Sem goleiro disponível (com jogo aberto, confirmado), qualquer um. Regra só no app, o banco não a confere
- Sorteio na aba Jogo de `/times/[id]` (não há aba própria; `?ver=sorteio` cai nela). Com menos de 2 confirmados o elenco todo começa marcado. No `/admin` o sorteio segue em aba própria
- O sorteio na tela (salvo ou prévia) aceita ajuste por arraste ou toque (`movePick` em `src/lib/draw.ts`); sortear e ajustar já salvam ("Salvar sorteio" só aparece se a gravação falhar)
- O sorteio vale até o fim do dia do jogo (`team_draws.game_day`, preenchido por gatilho; sem jogo, o dia em que foi feito): depois, as policies de leitura o escondem (20261222)
- Jogo semanal: `team_games.weekly` (vai em `open_team_game` / `update_team_game` como `p_weekly`). Passado o jogo, `roll_team_games(team)` fecha e abre o da semana seguinte com a lista vazia; não há agendador, o app chama ao ler o jogo (`rollGames` em `src/lib/game-write.ts`). Cancelar vale só para aquele jogo: no jogo semanal, `cancel_team_game` já abre o da semana seguinte, com a lista vazia (20261225; trava time, depois jogo), então dá para pular uma data; parar de repetir é desmarcar na edição. Link fixo da presença: `/times/[id]/jogo`
- `team_game_players` (resposta `line`, `goal` ou `out`; sem linha = não respondeu; vagas e lista de espera são calculadas por `game_queue`, nunca gravadas; só `set_game_presence` grava: o jogador até a hora do jogo, dono, administradores do time e admin até 12 horas depois; leituras por `team_game_summary` e `team_game_list`)
- `game_mvp_votes` (voto secreto do MVP da partida, um por pessoa e jogo, preso a `team_games` e a `profiles`, nunca a `team_members`; cada um lê só o próprio voto, o admin lê todos; só `vote_mvp` grava) · `game_mvp_results` + `game_mvp_tally` (apuração congelada quando a votação fecha, com a lista de quem tinha vaga; o time lê o resultado, só o admin lê a contagem por pessoa)
- Janela do voto: abre no `starts_at` e fecha à meia-noite de Brasília do dia do jogo (`mvp_vote_end`/`mvp_phase`, nunca `game_phase`: encerrar o jogo ou a virada da semana não fecham a votação). Vota e recebe voto só quem está em `game_queue` com vaga (`wait = 0`); ninguém vota em si; voto trocável enquanto aberta. Sem agendador: `settle_team_mvps(team)` apura ao ler, como `roll_team_games`, e `set_game_presence` apura antes de corrigir a presença depois da meia-noite. Tudo que muda a lista de quem tinha vaga apura antes (20261224, gatilhos `settle_mvp_before_*`): sair do time (o jogo é pego sem esperar, `skip locked`, porque o elenco já está preso), trocar reservas do jogo, formação do time e formação ou goleiro do esporte. Mudança nova em `game_queue` ou `game_spots` ganha o mesmo gatilho Jogo cancelado ou remarcado perde votos e resultado pelo gatilho `team_games_reset_mvp`; a virada do jogo semanal não mexe neles
- Leituras do MVP: `team_mvp(team)` (o jogo do MVP é o último não cancelado que já começou; aberta: só contagem de votantes e o próprio voto; fechada: os MVPs), `team_mvp_history`, `team_month_mvps` (mais coroas no mês de Brasília, desempate por votos recebidos, depois todos; mês sem coroa não tem MVP; só meses já encerrados) e `player_mvps(user)` (próprio ou admin). Empate = todos são MVP, sem voto = sem MVP, ninguém define MVP à mão
- Admin do MVP: `admin_team_mvp_votes` é a única leitura de quem votou em quem, só para admin; `admin_delete_mvp_vote(game, voter)` apaga um voto e, se o jogo já foi apurado, refaz a contagem a partir da lista congelada
- `skills` (por esporte, `active`; chave nunca muda) · `self_ratings` (autoavaliação) · `peer_ratings` (nota dos colegas, por time, só em habilidade ativa) · view `team_skill_averages`
- Painel `/admin`: só admin (`requireAdmin()` → 404); escrita em esportes, posições, vagas e habilidades só pela RLS de admin
- `/admin` tem três listas: esportes (`/admin`), times (`/admin/times`) e usuários (`/admin/usuarios`). Busca só pelo `SearchBox` (POST): o texto digitado nunca vai para o endereço
- `/admin/times/[id]` tem as abas Elenco, Jogo, Sorteio, Convites, Notas e Time e reaproveita os componentes do dono, com as actions por props: `src/components/lineup/` + `src/lib/lineup-write.ts`, `src/lib/team-write.ts`, `src/lib/game-write.ts`
- Textos do painel em `src/lib/admin-text.ts`; `/bloqueado` é para onde `src/lib/supabase/proxy.ts` leva a conta bloqueada, e quem recusa de verdade é o banco
- Aba Notas (D-07): `admin_player_ratings` só é chamada em `src/app/admin` e `admin_delete_ratings` só pela action `deleteRatings`; `/avaliar` avisa que o administrador do app vê quem deu a nota; nenhuma nota é destacada como abusiva, quem julga é o admin
- Administradores do time (D-14): na página do time, o dono marca "Administrador do time" no painel do jogador e o elenco mostra a etiqueta "Admin do time"; o administrador do time vê os controles do dono, menos os que são só do dono; no `/admin`, a aba Elenco tem o mesmo controle. A action `manager` de `LineupActions` só chega para quem pode escolher (o dono ou o admin)
- `/admin/times/[id]` usa `admin_team(id)`, `admin_team_skill_stats(id)` e `teams_by_sport()`; também cuida do jogo e das presenças de qualquer time, com as funções de `src/lib/game-write.ts`, as mesmas do dono. Nunca criar policy de admin em `teams`: "Seus times" lê `teams` sem filtro e confia na RLS
- Telas do MVP (fase 7): votação, card do MVP com coroa e confetes, MVP do mês e histórico no topo da aba Jogo de `/times/[id]` (`#mvp`: `MvpVote`, `MvpCard`, `MvpHistory`); aviso "Vote no MVP" no topo da página do time, nunca em `/times`; coroa no campinho, banco, elenco e painel do jogador até o próximo jogo (`Player.crown`, `crownedIds`); contagem em `/perfil` e em `/admin/usuarios/[id]` (`readPlayerMvps`); no `/admin`, seção "MVP das partidas" na aba Jogo de `/admin/times/[id]` (`MvpSection`, `deleteMvpVote`), sem escolher MVP à mão; quem votou em quem só por `admin_team_mvp_votes`, só no `/admin`
