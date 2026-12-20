-- F-sports: MVP da partida. Quem jogou vota (em segredo) em quem foi o melhor; a votação abre na hora do jogo e fecha à
-- meia-noite de Brasília do dia do jogo; o resultado é apurado uma vez e guardado. Aplicar colando no SQL Editor do
-- Supabase, depois de 20261222000000_sorteio_do_jogo.sql. Não precisa colar duas vezes.
--
-- Ordem (tudo em uma transação):
--   1. janela da votação (começa em starts_at, termina à meia-noite de Brasília; nunca usa game_phase);
--   2. tabelas: votos (secretos), apuração e contagem congeladas;
--   3. votar;
--   4. apurar (sem agendador: o app chama ao ler, como roll_team_games);
--   5. leituras do time: o jogo do MVP, o histórico, o MVP do mês e o perfil;
--   6. leituras e exclusão do admin;
--   7. jogo cancelado ou remarcado perde votos e resultado;
--   8. presença corrigida depois da meia-noite apura antes.

begin;

do $$ begin
  if to_regclass('public.game_mvp_votes') is not null then
    raise exception 'Esta migration já foi aplicada. Não precisa colar de novo.';
  end if;
  if to_regprocedure('public.draw_game_day(uuid)') is null then
    raise exception 'Falta aplicar antes o arquivo 20261222000000_sorteio_do_jogo.sql. Nada foi alterado.';
  end if;
end $$;

-- ───────── 1. Janela da votação ─────────
-- A votação abre em starts_at e fecha à meia-noite de Brasília do dia do jogo. Não usa game_phase: encerrar o jogo ou
-- a virada da semana (que fecha o jogo 12 horas depois do horário) não fecham a votação.
create function public.mvp_vote_end(p_starts_at timestamptz) returns timestamptz
language sql immutable set search_path = '' as $$
  select ((p_starts_at at time zone 'America/Sao_Paulo')::date + 1)::timestamp at time zone 'America/Sao_Paulo';
$$;
revoke execute on function public.mvp_vote_end(timestamptz) from public, anon, authenticated;

-- 'none' = jogo cancelado (sem votação nem MVP), 'before' = ainda não começou, 'open' = votando, 'closed' = fechada.
create function public.mvp_phase(p_status text, p_starts_at timestamptz) returns text
language sql stable set search_path = '' as $$
  select case when p_status = 'cancelled' then 'none'
              when now() < p_starts_at then 'before'
              when now() < public.mvp_vote_end(p_starts_at) then 'open'
              else 'closed' end;
$$;
revoke execute on function public.mvp_phase(text, timestamptz) from public, anon, authenticated;

-- ───────── 2. Tabelas ─────────
-- Votos ao vivo; a apuração é congelada quando a votação fecha. O voto e a pessoa votada apontam para profiles, nunca
-- para team_members (quem sai do time não apaga voto). O time só chega por (game_id, team_id) -> team_games: uma chave
-- direta para teams pegaria trava na linha do time com o jogo já preso e travaria com admin_delete_team.
create table public.game_mvp_votes (
  game_id    uuid not null,
  team_id    uuid not null,
  voter_id   uuid not null references public.profiles on delete cascade,
  voted_id   uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (game_id, voter_id),
  foreign key (game_id, team_id) references public.team_games (id, team_id) on delete cascade,
  check (voter_id <> voted_id)
);
create index game_mvp_votes_voted on public.game_mvp_votes (game_id, voted_id);

-- Uma linha por jogo apurado (só jogos com pelo menos um voto). Sem linha = ainda não apurado ou sem MVP.
create table public.game_mvp_results (
  game_id    uuid primary key,
  team_id    uuid not null,
  game_day   date not null,
  eligible   int not null,
  voters     int not null,
  settled_at timestamptz not null default now(),
  foreign key (game_id, team_id) references public.team_games (id, team_id) on delete cascade
);
create index game_mvp_results_team on public.game_mvp_results (team_id, game_day desc);

-- Quem tinha vaga quando a votação fechou, com os votos recebidos (zero também): é a lista congelada.
create table public.game_mvp_tally (
  game_id uuid not null references public.game_mvp_results on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  votes   int not null check (votes >= 0),
  primary key (game_id, user_id)
);

alter table public.game_mvp_votes enable row level security;
alter table public.game_mvp_results enable row level security;
alter table public.game_mvp_tally enable row level security;

-- Voto secreto: cada um lê só o próprio voto; o admin lê todos. Ninguém do time, nem o dono, lê o de outra pessoa.
create policy "vejo meu voto" on public.game_mvp_votes for select to authenticated
  using (voter_id = (select auth.uid()) or public.is_admin());
create policy "time e admin veem a apuração" on public.game_mvp_results for select to authenticated
  using (public.is_team_member(team_id) or public.is_admin());
create policy "admin vê a contagem" on public.game_mvp_tally for select to authenticated
  using (public.is_admin());

create policy "conta bloqueada" on public.game_mvp_votes as restrictive for all to authenticated
  using ((select not public.is_blocked()));
create policy "conta bloqueada" on public.game_mvp_results as restrictive for all to authenticated
  using ((select not public.is_blocked()));
create policy "conta bloqueada" on public.game_mvp_tally as restrictive for all to authenticated
  using ((select not public.is_blocked()));

-- Ninguém grava direto: só vote_mvp, a apuração e a exclusão do admin (funções do banco).
revoke all on public.game_mvp_votes, public.game_mvp_results, public.game_mvp_tally from anon, authenticated;
grant select on public.game_mvp_votes, public.game_mvp_results, public.game_mvp_tally to authenticated;

-- ───────── 3. Voto ─────────
-- Só quem tem vaga no jogo (game_queue, wait = 0) vota e recebe voto; ninguém vota em si; um voto por pessoa e jogo,
-- que pode ser trocado enquanto a votação está aberta. A trava do jogo é "for share": espera uma presença sendo
-- trocada agora (set_game_presence usa "for update") e deixa os votos correrem lado a lado.
-- PT423 = a votação ainda não abriu; PT410 = fechada ou jogo cancelado; 42501 = sem permissão; 22023 = voto inválido.
create function public.vote_mvp(p_game uuid, p_voted uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.active_uid();
  g public.team_games;
begin
  if me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into g from public.team_games where id = p_game for share;
  if g.id is null or not public.is_team_member(g.team_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  case public.mvp_phase(g.status, g.starts_at)
    when 'open' then null;
    when 'before' then raise exception 'vote_not_open' using errcode = 'PT423';
    else raise exception 'vote_closed' using errcode = 'PT410';
  end case;
  -- Já apurado (a apuração e o voto não correm juntos, mas o relógio da transação pode ter ficado para trás).
  if exists (select 1 from public.game_mvp_results r where r.game_id = p_game) then
    raise exception 'vote_closed' using errcode = 'PT410';
  end if;
  if not exists (select 1 from public.game_queue(p_game) q where q.user_id = me and q.wait = 0) then
    raise exception 'not_playing' using errcode = '42501';
  end if;
  if p_voted is null or p_voted = me
     or not exists (select 1 from public.game_queue(p_game) q where q.user_id = p_voted and q.wait = 0) then
    raise exception 'invalid_vote' using errcode = '22023';
  end if;
  insert into public.game_mvp_votes (game_id, team_id, voter_id, voted_id)
    values (p_game, g.team_id, me, p_voted)
  on conflict (game_id, voter_id) do update set voted_id = excluded.voted_id, updated_at = now();
end $$;
revoke execute on function public.vote_mvp(uuid, uuid) from public, anon;
grant execute on function public.vote_mvp(uuid, uuid) to authenticated;

-- ───────── 4. Apuração ─────────
-- Congela a lista de quem tinha vaga e os votos recebidos quando a votação fecha: game_queue lê a formação de agora e a
-- presença, que some quando alguém sai do time, então calcular sempre reescreveria o MVP de jogos antigos.
-- Devolve true se apurou agora. Não grava nada se a votação não fechou, se já foi apurado ou se ninguém votou
-- (jogo sem voto não tem MVP nem linha de resultado).
create function public.settle_game_mvp(p_game uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare g public.team_games;
begin
  select * into g from public.team_games where id = p_game for update;
  if g.id is null or public.mvp_phase(g.status, g.starts_at) <> 'closed'
     or exists (select 1 from public.game_mvp_results r where r.game_id = p_game)
     or not exists (select 1 from public.game_mvp_votes v where v.game_id = p_game) then
    return false;
  end if;
  -- Voto só vale se quem votou e quem recebeu tinham vaga (a lista de agora é a de quando a votação fechou).
  with q as (select x.user_id from public.game_queue(p_game) x where x.wait = 0),
       v as (select y.voter_id from public.game_mvp_votes y
              where y.game_id = p_game and y.voter_id in (select user_id from q) and y.voted_id in (select user_id from q))
  insert into public.game_mvp_results (game_id, team_id, game_day, eligible, voters)
    select g.id, g.team_id, (g.starts_at at time zone 'America/Sao_Paulo')::date,
           (select count(*) from q), (select count(*) from v);
  with q as (select x.user_id from public.game_queue(p_game) x where x.wait = 0)
  insert into public.game_mvp_tally (game_id, user_id, votes)
    select p_game, q.user_id,
           (select count(*) from public.game_mvp_votes y
             where y.game_id = p_game and y.voted_id = q.user_id and y.voter_id in (select user_id from q))
      from q;
  return true;
end $$;
revoke execute on function public.settle_game_mvp(uuid) from public, anon, authenticated;

-- Para cada time de quem chama (ou só p_team, também para o admin): apura os jogos cuja votação já fechou, que têm voto e
-- ainda não foram apurados, do mais antigo ao mais novo. Quem não tem acesso não muda nada e não recebe erro: é chamada
-- a cada leitura. Devolve quantos jogos apurou.
create function public.settle_team_mvps(p_team uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  t uuid;
  gid uuid;
  n int := 0;
begin
  for t in
    select m.team_id from public.team_members m
     where m.user_id = public.active_uid() and (p_team is null or m.team_id = p_team)
    union
    select p_team where p_team is not null and public.is_admin()
    order by 1
  loop
    for gid in
      select g.id from public.team_games g
       where g.team_id = t and g.status <> 'cancelled' and now() >= public.mvp_vote_end(g.starts_at)
         and exists (select 1 from public.game_mvp_votes v where v.game_id = g.id)
         and not exists (select 1 from public.game_mvp_results r where r.game_id = g.id)
       order by g.starts_at, g.id
    loop
      if public.settle_game_mvp(gid) then n := n + 1; end if;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.settle_team_mvps(uuid) from public, anon;
grant execute on function public.settle_team_mvps(uuid) to authenticated;

-- ───────── 5. Leituras do time ─────────
-- O jogo do MVP é o último jogo do time que não foi cancelado e já começou (nunca team_game_summary, que aponta para o
-- da semana seguinte logo depois da virada). phase = 'open' (votando) ou 'closed'. Enquanto aberta, o time vê só quantos
-- votaram e o próprio voto: o resultado (mvps) só vem depois de apurado.
create function public.team_mvp(p_team uuid)
returns table (game_id uuid, starts_at timestamptz, game_day date, phase text, settled boolean, eligible int,
               voters int, can_vote boolean, my_vote uuid, candidates jsonb, mvps jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public.active_uid();
  g public.team_games;
  r public.game_mvp_results;
  v_phase text;
  v_can boolean;
begin
  if not (public.is_team_member(p_team) or public.is_admin()) then return; end if;
  select * into g from public.team_games x
   where x.team_id = p_team and x.status <> 'cancelled' and x.starts_at <= now()
   order by x.starts_at desc, x.created_at desc limit 1;
  if g.id is null then return; end if;
  v_phase := public.mvp_phase(g.status, g.starts_at);
  select * into r from public.game_mvp_results x where x.game_id = g.id;
  v_can := v_phase = 'open' and me is not null
           and exists (select 1 from public.game_queue(g.id) q where q.user_id = me and q.wait = 0);
  return query
    select g.id, g.starts_at,
           coalesce(r.game_day, (g.starts_at at time zone 'America/Sao_Paulo')::date),
           v_phase,
           r.game_id is not null,
           coalesce(r.eligible, (select count(*)::int from public.game_queue(g.id) q where q.wait = 0)),
           coalesce(r.voters,
                    case when v_phase = 'open'
                         then (select count(*)::int from public.game_mvp_votes v
                                where v.game_id = g.id
                                  and v.voter_id in (select q.user_id from public.game_queue(g.id) q where q.wait = 0))
                         else (select count(*)::int from public.game_mvp_votes v where v.game_id = g.id) end),
           v_can,
           (select v.voted_id from public.game_mvp_votes v where v.game_id = g.id and v.voter_id = me),
           case when v_can
                then coalesce((select jsonb_agg(jsonb_build_object('user_id', p.id, 'name', p.name, 'avatar_url', p.avatar_url)
                                                order by p.name, p.id)
                                 from public.game_queue(g.id) q join public.profiles p on p.id = q.user_id
                                where q.wait = 0 and q.user_id <> me), '[]'::jsonb)
                else '[]'::jsonb end,
           case when v_phase = 'closed' and r.game_id is not null
                then coalesce((select jsonb_agg(jsonb_build_object('user_id', p.id, 'name', p.name,
                                                                   'avatar_url', p.avatar_url, 'votes', t.votes)
                                                order by p.name, p.id)
                                 from public.game_mvp_tally t join public.profiles p on p.id = t.user_id
                                where t.game_id = g.id and t.votes > 0
                                  and t.votes = (select max(t2.votes) from public.game_mvp_tally t2
                                                  where t2.game_id = g.id)), '[]'::jsonb)
                else '[]'::jsonb end;
end $$;
revoke execute on function public.team_mvp(uuid) from public, anon;
grant execute on function public.team_mvp(uuid) to authenticated;

commit;

-- Fora da transação: faz o PostgREST enxergar tabelas, colunas e funções novas na hora.
notify pgrst, 'reload schema';
