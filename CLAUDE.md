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
- Schema só muda via nova migration em `supabase/migrations/` (nunca editar uma já aplicada).
- Rotas privadas são protegidas em `src/lib/supabase/proxy.ts` (lista `PUBLIC`).
- Visual: siga `docs/DESIGN.md` e os protótipos em `docs/design/prototipos/`; use as classes e variáveis existentes antes de criar novas. Arte própria; não copiar sprites, logos ou telas de jogos existentes.
- Textos da UI em português (pt-BR).
- Admin com controle total: toda funcionalidade nova ou alterada no app também precisa aparecer no painel `/admin` (ver, criar, editar, desativar/remover quando fizer sentido), na mesma fase. Permissão de admin vem do banco (`is_admin()` + RLS), nunca de service role.

## Comandos
- `npm run dev` · `npm run build` · `npm run typecheck`

## Domínio (resumo)
- `profiles` (nome, foto) · `admins` (quem é admin; só o SQL Editor grava) · `is_admin()` (usada nas policies e no `/admin`)
- `sports` (`formation` = só as linhas de linha, ex. `1-2-1`; `has_goalkeeper`; `starters` gerado = soma das linhas + goleiro; `shape` = um dos 8 desenhos de quadra de `src/lib/courts.ts`: quadra (futsal), campo, society, volei, areia, basquete, handebol, futebol_areia; `active`) · `positions` (sigla por esporte, chave imutável) · `sport_slots` (só a posição sugerida de cada vaga; vale enquanto o time segue a formação do esporte; um gatilho acompanha a formação)
- `teams` (dono, `sport` escolhido na criação, nunca muda; `formation` própria, null = segue o esporte, só muda por `set_team_formation`, dono ou admin; o elenco não tem limite) · `team_members` (`sport` copiado do time; `position` = sigla do esporte, número, `slot` 1..titulares do time = titular, aponta para `team_slots`, null = banco)
- `team_slots` (uma linha por titular do time; só gatilhos gravam; vaga que some manda o jogador para o banco)
- `team_invites` (token com validade; `accept_invite(token)` faz o usuário entrar; `invite_team_name(token)` dá o nome do time)
- `team_draws` + `team_draw_players` (último sorteio do time; só `save_team_draw` / `clear_team_draw` gravam, dono ou admin; `save_team_draw` recusa com `PT409` sorteio feito com outra formação; o time e o admin leem; não muda a escalação)
- `team_games` (um jogo aberto por time; data, local e reservas do jogo inteiro; `game_phase` é o único lugar com a regra das 12 horas; só `open_team_game`, `update_team_game`, `cancel_team_game` e `close_team_game` gravam, dono ou admin)
- `team_game_players` (resposta `line`, `goal` ou `out`; sem linha = não respondeu; vagas e lista de espera são calculadas por `game_queue`, nunca gravadas; só `set_game_presence` grava: o jogador até a hora do jogo, dono e admin até 12 horas depois; leituras por `team_game_summary` e `team_game_list`)
- `skills` (por esporte, `active`; chave nunca muda) · `self_ratings` (autoavaliação) · `peer_ratings` (nota dos colegas, por time, só em habilidade ativa) · view `team_skill_averages`
- Painel `/admin`: só admin (`requireAdmin()` → 404); escrita em esportes, posições, vagas e habilidades só pela RLS de admin
- `/admin/times/[id]` usa `admin_team(id)`, `admin_team_skill_stats(id)` e `teams_by_sport()`; também cuida do jogo e das presenças de qualquer time, com as funções de `src/lib/game-write.ts`, as mesmas do dono. Nunca criar policy de admin em `teams`: "Seus times" lê `teams` sem filtro e confia na RLS
