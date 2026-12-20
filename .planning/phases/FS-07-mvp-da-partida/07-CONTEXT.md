# Phase 7: MVP da partida - Context

**Gathered:** 2026-12-19
**Status:** Ready for planning

<domain>
## Phase Boundary

Depois de cada jogo (`team_games`), quem jogou vota no MVP da partida no próprio dia. O resultado é revelado quando a
votação fecha, e os MVPs das partidas ficam sempre visíveis (aba Jogo e perfil), com a foto de perfil, uma coroa pixel
16-bit dourada caída para a direita e confetes. Também há o MVP do mês, calculado a partir das coroas de partida.
O `/admin` vê e controla tudo isso (regra "Admin com controle total" do CLAUDE.md).

</domain>

<decisions>
## Implementation Decisions

### Janela da votação
- **D-01:** A votação abre sozinha no horário do jogo (`starts_at`, quando o jogo entra na fase "começou"), sem depender
  de ninguém encerrar.
- **D-02:** Fecha no fim do dia do jogo, 23:59 no horário de Brasília (`America/Sao_Paulo`), como o sorteio
  (`team_draws.game_day`). Depois disso, nada é gravado e o resultado é revelado.
- **D-03:** Jogo cancelado não tem votação nem MVP.
- **D-04:** O jogo semanal (`roll_team_games`) fecha o jogo e abre o da semana seguinte, mas a votação e o MVP continuam
  presos ao jogo da data em que ele aconteceu. A virada do jogo semanal não pode apagar votos nem esconder o resultado.
  — **Reversibility:** one-way — os votos ficam numa tabela nova ligada a `team_games`, e mudar a chave depois pede uma
  migration com cópia de dados.

### Quem vota e em quem
- **D-05:** Vota e recebe voto só quem estava confirmado com vaga (linha ou gol) no jogo: quem está em `game_queue` com
  vaga, fora da lista de espera e de quem não respondeu. Vale a lista no momento do voto. O dono e os administradores do
  time podem corrigir a presença até 12 horas depois (regra que já existe em `set_game_presence`), e o MVP usa a lista
  quando a votação fecha.
- **D-06:** Ninguém vota em si mesmo. Cada um tem um voto por partida e pode trocar enquanto a votação está aberta.
- **D-07:** Empate: todos os empatados são MVP. Sem nenhum voto, a partida fica sem MVP.
- **D-08:** Durante a votação, cada um vê só o próprio voto e quantos já votaram ("5 de 10 votaram"). O MVP é revelado
  quando fecha, com confetes.
- **D-09:** Voto secreto para o time: ninguém do time vê em quem cada um votou, nem o dono nem os administradores do time.
  Só o admin do app vê quem votou em quem e pode apagar um voto (mesmo padrão de `admin_player_ratings` e
  `admin_delete_ratings`).
- **D-10:** Tudo segue o CLAUDE.md: RLS e a policy restritiva "conta bloqueada" na mesma migration, funções
  `security definer` com `active_uid()`, `is_team_member()` e `is_admin()`, sem execute para `public` e `anon`. A ordem
  das travas é esporte, time, jogo, elenco. As Server Actions perguntam `is_blocked` antes (`src/lib/blocked.ts`).

### Onde o MVP aparece
- **D-11:** Na aba Jogo do time:
  - Enquanto a votação está aberta, o card de voto: escolher um dos confirmados (foto e nome), mais a contagem de quem já
    votou.
  - Depois de fechar, o card "MVP da partida" com foto, coroa e confetes.
  - Abaixo, a lista "MVPs das partidas" (histórico com data e foto, mais recentes primeiro).
- **D-12:** No topo da página do time, enquanto a votação está aberta e a pessoa (confirmada com vaga) ainda não votou,
  aparece o aviso "Vote no MVP", que leva à aba Jogo. Nada aparece em `/times` ("Seus times").
- **D-13:** No perfil do jogador aparece a contagem ("3× MVP", "1× MVP do mês") e as partidas em que ele foi MVP.
- **D-14:** O MVP da última partida usa uma coroa pequena no campinho e no elenco até o próximo jogo acontecer (até o
  `starts_at` do jogo seguinte do time).

### MVP do mês (pedido no meio da discussão)
- **D-15:** O MVP do mês é quem teve mais coroas de partida no mês (mês de Brasília, pela data do jogo).
  - Empate: desempata a soma dos votos recebidos no mês.
  - Se ainda empatar, todos são MVP do mês.
  - Mês sem nenhuma coroa: sem MVP do mês.
  - É automático, sem votação própria.
- **D-16:** É revelado no dia 1º do mês seguinte, com confetes, no topo do histórico de MVPs da aba Jogo durante o mês, e
  conta no perfil ("2× MVP do mês"). A coroa do MVP do mês é maior que a da partida. Não há placar parcial durante o mês.

### Coroa e confetes
- **D-17:** Arte própria, sem copiar sprites de jogos (regra do CLAUDE.md):
  - A coroa é um SVG em blocos de pixel 16-bit, dourada com contorno escuro, inclinada cerca de 15° para a direita e
    encaixada no topo da foto de perfil (`Avatar`).
  - Sem sombra, brilho ou blur (DESIGN.md).
- **D-18:** Os confetes caem por cerca de 2 s quando o card do MVP aparece. Depois param, e alguns ficam parados ao redor
  da foto.
  - Só CSS, sem biblioteca, com os tokens do bloco "Movimento" de `globals.css`.
  - Ficam dentro de `prefers-reduced-motion: no-preference`; com "reduzir movimento", aparecem só os confetes parados.
  - Isso vira um segundo momento autoral do app (além do sorteio). O brief `.impeccable/surfaces/app.md` e a regra de
    movimento do CLAUDE.md precisam registrar isso, e `tests/motion-css.test.mjs` tem de continuar passando.

### Admin
- **D-19:** No `/admin/times/[id]`:
  - Uma aba (ou seção da aba Jogo) mostra a votação de cada partida: os votos com quem votou em quem, o MVP e o MVP do
    mês.
  - O admin pode apagar um voto.
  - O MVP não é definido à mão (a regra é só por voto).

### Claude's Discretion
- O modelo de dados é de quem planeja:
  - tabela de votos por jogo;
  - MVP calculado por função ou guardado ao fechar (não há agendador: o app calcula ao ler, como `rollGames`);
  - função de leitura do resultado e do histórico.
- Textos exatos da UI, sempre em pt-BR.
- Quantos itens o histórico mostra e se pagina.
- Desenho exato dos pixels da coroa e das cores dos confetes: cores do time, acento e dourado, dentro dos tokens.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Regras do projeto
- `CLAUDE.md`: RLS, conta bloqueada, `security definer`, ordem das travas, admin com controle total, movimento (fase 6).
- `docs/DESIGN.md`: tokens, mundo "f-sport Tactical Spec", seção Movimento.
- `.impeccable/surfaces/app.md`: brief de movimento do app (registrar o momento do MVP).
- `.planning/phases/06-movimento/06-CONTEXT.md`: decisões de movimento, D-12 (mais forte) e D-13 (campinho em pé).

### Jogo e presença (base desta fase)
- `.planning/phases/FS-04.2-jogo-e-presenca/`: contexto e planos do jogo e da presença.
- `supabase/migrations/20261215000000_jogo.sql`: `team_games`, `team_game_players`, `game_phase`, `game_queue`,
  `team_game_summary`, `team_game_list`.
- `supabase/migrations/20261220000000_jogo_semanal.sql`: `roll_team_games` (jogo semanal).
- `supabase/migrations/20261222000000_sorteio_do_jogo.sql`: `game_day` e esconder depois do dia (modelo para "fim do dia").
- `.planning/phases/FS-04.3-admin-completo/04.3-verify.sql`: o bloco 1 aponta o que falta de RLS e de bloqueio.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/components/GameBoard.tsx`: a aba Jogo, onde entram o card de voto, o card do MVP e o histórico.
- `src/components/Avatar.tsx`: a foto de perfil onde a coroa encaixa.
- `src/lib/game.ts` e `src/lib/game-write.ts`: regras e escrita do jogo (`rollGames` é o padrão "calcular ao ler").
- `src/components/Pitch.tsx` e a tabela do elenco: onde entra a coroa pequena (D-14).
- O padrão de `admin_player_ratings` e `admin_delete_ratings` (só o admin vê o autor e só ele apaga) serve de modelo
  para os votos.
- `src/components/Toaster.tsx`: resultado do voto como toast.

### Established Patterns
- Server Components e Server Actions por padrão; `'use client'` só no card de voto.
- Nada de agendador: o que depende do tempo é calculado ao ler.
- Textos em pt-BR; textos do painel em `src/lib/admin-text.ts`.
- Movimento só com os tokens do bloco "Movimento" (`--ease-*`, `--d-*`, `--d-stagger`).

### Integration Points
- A página do time, `src/app/times/[id]/page.tsx` (aba Jogo e aviso do topo).
- O perfil, em `src/app/perfil`.
- O admin, em `src/app/admin/times/[id]`.
- Uma migration nova em `supabase/migrations/`, que o usuário aplica no Supabase (bloqueante, como nas fases 04.x).

</code_context>

<specifics>
## Specific Ideas

- "Uma coroa na sua cabeça caída um pouco para a direita e confetes": a coroa fica torta para a direita, como um troféu
  de pelada, e não centralizada.
- O MVP do mês veio de um pedido do usuário no meio da discussão: "pode ter o mvp do mes tambem".

</specifics>

<deferred>
## Deferred Ideas

- Mini coroa do último MVP em "Seus times" (`/times`): oferecida e não escolhida.
- O dono escolher o MVP em caso de empate ou sem votos: não escolhido (ficou empate = todos e sem voto = sem MVP).

</deferred>

---

*Phase: 07-MVP da partida*
*Context gathered: 2026-12-19*
