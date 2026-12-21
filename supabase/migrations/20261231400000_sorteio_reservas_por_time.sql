-- Reservas do sorteio por time: quem fica no banco do Time A (1) ou do Time B (2).
-- Só vale para reserva (side null); titular não tem banco. Sem valor = reserva de ninguém.
alter table public.team_draw_players
  add column bench smallint check (bench in (1, 2)),
  add constraint team_draw_players_bench_reserve check (bench is null or side is null);

create or replace function public.save_team_draw(p_team uuid, p_mode text, p_picks jsonb,
                                      p_formation text default null, p_goalkeeper boolean default null,
                                      p_game uuid default null, p_presence text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_formation text;
  v_gk boolean;
  n int;
  g public.team_games;
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p_picks) is distinct from 'array'
     or jsonb_array_length(p_picks) = 0 or jsonb_array_length(p_picks) > 100 then
    raise exception 'invalid_draw' using errcode = '22023';
  end if;
  -- Trava o esporte e o time: a formação comparada é a que vale até o sorteio ser gravado.
  perform 1 from public.sports s where s.key = (select t.sport from public.teams t where t.id = p_team) for share;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  select coalesce(t.formation, s.formation), s.has_goalkeeper into v_formation, v_gk
    from public.teams t join public.sports s on s.key = t.sport where t.id = p_team;
  if p_formation <> v_formation or p_goalkeeper <> v_gk then
    raise exception 'stale_draw' using errcode = 'PT409';
  end if;
  if p_game is not null then
    -- Trava o jogo: quem confirmar agora espera o sorteio ser gravado.
    select * into g from public.team_games where id = p_game and team_id = p_team for update;
    if g.id is null or public.game_phase(g.status, g.starts_at) not in ('open', 'started')
       or p_presence is distinct from (
            select coalesce(string_agg(q.user_id || case when q.answer = 'goal' then ':g' else ':l' end, ','
                                       order by q.user_id::text collate "C"), '')
              from public.game_queue(p_game) q where q.wait = 0) then
      raise exception 'stale_presence' using errcode = 'PT412';
    end if;
  end if;
  n := public.formation_sum(v_formation) + case when v_gk then 1 else 0 end;
  if exists (select 1 from jsonb_array_elements(p_picks) x
              where (x->>'slot')::int > n
                 or (p_mode = 'melhores' and (x->>'side')::int = 2))
     or not exists (select 1 from jsonb_array_elements(p_picks) x where (x->>'side')::int = 1) then
    raise exception 'invalid_draw' using errcode = '22023';
  end if;
  -- Trava o elenco antes do sorteio antigo: quem sai do time trava a própria linha e só depois a do sorteio (era 40P01).
  perform 1 from public.team_members where team_id = p_team order by user_id for key share;
  delete from public.team_draws where team_id = p_team;
  insert into public.team_draws (team_id, mode, formation, has_goalkeeper, created_by)
    values (p_team, p_mode, v_formation, v_gk, auth.uid());
  insert into public.team_draw_players (team_id, user_id, side, slot, bench)
    select p_team, (x->>'user_id')::uuid, (x->>'side')::smallint, (x->>'slot')::smallint,
           case when x->>'side' is null then (x->>'bench')::smallint end
      from jsonb_array_elements(p_picks) as x;
end $$;
revoke execute on function public.save_team_draw(uuid, text, jsonb, text, boolean, uuid, text) from public, anon;
grant execute on function public.save_team_draw(uuid, text, jsonb, text, boolean, uuid, text) to authenticated;
