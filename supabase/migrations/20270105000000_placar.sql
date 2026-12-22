-- Placar do jogo: vermelho (Time A) x azul (Time B). Aplicar colando no SQL Editor do Supabase, depois de 20270104000000_pix_do_time.sql. Não cole duas vezes.
-- Vazio (os dois nulos) = sem placar. Só set_game_score grava; vale com o jogo em andamento (começou, até 12 horas depois).

alter table public.team_games
  add column score_a smallint,
  add column score_b smallint,
  add constraint team_games_score_ck check (
    (score_a is null and score_b is null)
    or (score_a between 0 and 99 and score_b between 0 and 99)
  );

-- Ordem das travas: time, depois jogo. Os dois nulos limpam o placar.
create function public.set_game_score(p_game uuid, p_a int, p_b int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid;
  g public.team_games;
begin
  if (p_a is null) <> (p_b is null) or p_a < 0 or p_b < 0 or p_a > 99 or p_b > 99 then
    raise exception 'invalid' using errcode = '22023';
  end if;
  select team_id into v_team from public.team_games where id = p_game;
  if v_team is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not (public.is_team_manager(v_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.teams where id = v_team for update;
  select * into g from public.team_games where id = p_game for update;
  if g.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if public.game_phase(g.status, g.starts_at) <> 'started' then
    raise exception 'game_not_started' using errcode = 'PT409';
  end if;
  update public.team_games set score_a = p_a, score_b = p_b where id = p_game;
end $$;
revoke execute on function public.set_game_score(uuid, int, int) from public, anon;
grant execute on function public.set_game_score(uuid, int, int) to authenticated;

-- Leitura para o elenco e para o admin (o admin não lê `team_games`). Sem placar: nenhuma linha.
create function public.game_score(p_game uuid) returns table (score_a int, score_b int)
language sql stable security definer set search_path = '' as $$
  select g.score_a::int, g.score_b::int from public.team_games g
   where g.id = p_game and g.score_a is not null and (public.is_team_member(g.team_id) or public.is_admin());
$$;
revoke execute on function public.game_score(uuid) from public, anon;
grant execute on function public.game_score(uuid) to authenticated;

notify pgrst, 'reload schema';
