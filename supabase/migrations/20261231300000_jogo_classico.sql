-- Jogo clássico: quem administra o time (com um clássico escolhido) marca se o jogo é o clássico, avulso ou semanal.

alter table public.team_games add column is_classic boolean not null default false;

-- Só esta função grava. Marcar exige que o time tenha um clássico escolhido; só vale para jogo aberto ou em andamento.
-- Ordem das travas: time, depois jogo.
create function public.set_game_classic(p_game uuid, p_value boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid;
  g public.team_games;
begin
  if p_value is null then raise exception 'invalid' using errcode = '22023'; end if;
  select team_id into v_team from public.team_games where id = p_game;
  if v_team is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not (public.is_team_manager(v_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.teams where id = v_team for update;
  select * into g from public.team_games where id = p_game for update;
  if g.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if public.game_phase(g.status, g.starts_at) not in ('open', 'started') then
    raise exception 'game_over' using errcode = 'PT409';
  end if;
  if p_value and (select t.classic_id from public.teams t where t.id = v_team) is null then
    raise exception 'no_classic' using errcode = '23514';
  end if;
  update public.team_games set is_classic = p_value where id = p_game;
end $$;
revoke execute on function public.set_game_classic(uuid, boolean) from public, anon;
grant execute on function public.set_game_classic(uuid, boolean) to authenticated;

-- Leitura para o elenco e para o admin (o admin não lê `team_games`).
create function public.game_is_classic(p_game uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select g.is_classic from public.team_games g
   where g.id = p_game and (public.is_team_member(g.team_id) or public.is_admin());
$$;
revoke execute on function public.game_is_classic(uuid) from public, anon;
grant execute on function public.game_is_classic(uuid) to authenticated;

-- Tirar o clássico do time desmarca os jogos que estavam marcados.
create function public.clear_classic_games() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.classic_id is null and old.classic_id is not null then
    update public.team_games set is_classic = false where team_id = new.id and is_classic;
  end if;
  return new;
end $$;
revoke execute on function public.clear_classic_games() from public, anon;
create trigger teams_clear_classic_games after update of classic_id on public.teams
  for each row execute function public.clear_classic_games();

notify pgrst, 'reload schema';
