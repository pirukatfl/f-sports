-- Ranking de presença: quantos dos últimos 10 jogos (que já começaram e não foram cancelados) cada jogador do elenco tinha
-- vaga confirmada (game_queue, wait = 0). Só leitura; sem tabela nova. Aplicar colando no SQL Editor do Supabase, depois de
-- 20270105000000_placar.sql. Não cole duas vezes.
create function public.team_attendance(p_team uuid) returns table (user_id uuid, played int, games int)
language sql stable security definer set search_path = '' as $$
  with gs as (
    select g.id from public.team_games g
     where g.team_id = p_team and g.status <> 'cancelled' and g.starts_at <= now()
     order by g.starts_at desc limit 10)
  select m.user_id,
         (select count(*) from gs x where exists (
            select 1 from public.game_queue(x.id) q where q.user_id = m.user_id and q.wait = 0))::int,
         (select count(*) from gs)::int
    from public.team_members m
   where m.team_id = p_team and (public.is_team_member(p_team) or public.is_admin());
$$;
revoke execute on function public.team_attendance(uuid) from public, anon;
grant execute on function public.team_attendance(uuid) to authenticated;

notify pgrst, 'reload schema';
