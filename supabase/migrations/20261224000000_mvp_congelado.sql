-- F-sports: o MVP usa a lista de quando a votação fechou, mesmo que ninguém abra a página logo depois da meia-noite.
-- Aplicar colando no SQL Editor do Supabase, depois de 20261223000000_mvp_da_partida.sql. Não precisa colar duas vezes.
--
-- A apuração (settle_game_mvp) lê game_queue na hora em que roda, e até aqui só rodava quando alguém lia o MVP ou
-- corrigia uma presença. Se antes disso alguém saísse do time, o dono mudasse as reservas ou a formação mudasse, a lista
-- de quem tinha vaga mudava e o MVP podia virar. Agora cada uma dessas mudanças apura antes, com a lista antiga:
--   1. alguém sai do time (qualquer caminho, menos apagar o time inteiro, que leva o jogo junto);
--   2. as reservas do jogo mudam (update_team_game, até 12 horas depois do horário);
--   3. a formação do time muda (set_team_formation);
--   4. a formação ou o goleiro do esporte mudam (painel /admin).
-- Ordem das travas: esporte, time, jogo, elenco. Na saída do time o elenco já está preso, então o jogo é pego sem
-- esperar (skip locked): quem prende o jogo nessa hora é a presença, que já apura antes de mexer.

begin;

do $$
begin
  if to_regprocedure('public.settle_game_mvp(uuid)') is null then
    raise exception 'Aplique primeiro 20261223000000_mvp_da_partida.sql e cole este arquivo de novo.';
  end if;
end $$;

-- Jogos do time com votação fechada, com voto e ainda sem apuração (do mais antigo ao mais novo).
create function public.mvp_pending_games(p_team uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select g.id from public.team_games g
   where g.team_id = p_team and g.status <> 'cancelled' and now() >= public.mvp_vote_end(g.starts_at)
     and exists (select 1 from public.game_mvp_votes v where v.game_id = g.id)
     and not exists (select 1 from public.game_mvp_results r where r.game_id = g.id)
   order by g.starts_at, g.id;
$$;
revoke execute on function public.mvp_pending_games(uuid) from public, anon, authenticated;

-- ───────── 1. Saída do time ─────────
-- Só os jogos em que a pessoa respondeu (sem presença, a saída não muda a lista).
create function public.settle_mvp_before_leave() returns trigger
language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  -- Apagar o time inteiro (cascata): o jogo vai junto, não há o que apurar.
  if not exists (select 1 from public.teams t where t.id = old.team_id) then return old; end if;
  for gid in
    select x.id from public.mvp_pending_games(old.team_id) x(id)
     where exists (select 1 from public.team_game_players p where p.game_id = x.id and p.user_id = old.user_id)
  loop
    perform 1 from public.team_games g where g.id = gid for update skip locked;
    if found then perform public.settle_game_mvp(gid); end if;
  end loop;
  return old;
end $$;
revoke execute on function public.settle_mvp_before_leave() from public, anon, authenticated;
create trigger settle_mvp_before_leave before delete on public.team_members
  for each row execute function public.settle_mvp_before_leave();

-- ───────── 2. Reservas do jogo ─────────
-- Mudar o horário ou cancelar já apaga votos e resultado (team_games_reset_mvp); aqui só a troca de reservas.
create function public.settle_mvp_before_reserves() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.reserves is distinct from old.reserves and new.starts_at = old.starts_at and new.status <> 'cancelled' then
    perform public.settle_game_mvp(new.id);
  end if;
  return new;
end $$;
revoke execute on function public.settle_mvp_before_reserves() from public, anon, authenticated;
create trigger settle_mvp_before_reserves before update of reserves on public.team_games
  for each row execute function public.settle_mvp_before_reserves();

-- ───────── 3. Formação do time ─────────
create function public.settle_mvp_before_team_formation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  if new.formation is not distinct from old.formation then return new; end if;
  for gid in select x.id from public.mvp_pending_games(new.id) x(id) loop
    perform public.settle_game_mvp(gid);
  end loop;
  return new;
end $$;
revoke execute on function public.settle_mvp_before_team_formation() from public, anon, authenticated;
create trigger settle_mvp_before_team_formation before update of formation on public.teams
  for each row execute function public.settle_mvp_before_team_formation();

-- ───────── 4. Formação ou goleiro do esporte ─────────
-- A formação do esporte só vale para os times que a seguem (teams.formation nula); o goleiro vale para todos.
create function public.settle_mvp_before_sport() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t uuid;
  gid uuid;
begin
  if new.formation is not distinct from old.formation and new.has_goalkeeper is not distinct from old.has_goalkeeper then
    return new;
  end if;
  for t in
    select tm.id from public.teams tm
     where tm.sport = new.key
       and (new.has_goalkeeper is distinct from old.has_goalkeeper or tm.formation is null)
     order by tm.id
  loop
    for gid in select x.id from public.mvp_pending_games(t) x(id) loop
      perform public.settle_game_mvp(gid);
    end loop;
  end loop;
  return new;
end $$;
revoke execute on function public.settle_mvp_before_sport() from public, anon, authenticated;
create trigger settle_mvp_before_sport before update of formation, has_goalkeeper on public.sports
  for each row execute function public.settle_mvp_before_sport();

commit;
