-- F-sports: pin do local do jogo no mapa (latitude e longitude). Aplicar colando no SQL Editor do Supabase, depois de
-- 20270106000000_ranking_de_presenca.sql. Não precisa colar duas vezes.
--
-- O texto do local (`place`) continua sendo a verdade do jogo; o pin é só um complemento opcional:
--   * `team_games.lat` / `lng` (os dois nulos ou os dois preenchidos, dentro da faixa do globo);
--   * só `set_game_pin(game, lat, lng)` grava (dono, administrador do time ou admin; jogo aberto ou em andamento;
--     nulos tiram o pin). open_team_game / update_team_game não mudam de assinatura;
--   * mudar o texto do local sem mexer no pin apaga o pin (o ponto antigo não vale para o lugar novo);
--   * o jogo semanal que abre na virada (roll_team_games, cancel_team_game) herda o pin do jogo anterior do time
--     quando o local é o mesmo (gatilho de insert).
-- Leitura: team_games já é legível pelo time e pelo admin (grant select da tabela); nada de policy nova.
begin;

do $$
begin
  if to_regclass('public.team_games') is null then
    raise exception 'Aplique primeiro as migrations anteriores e cole este arquivo de novo.';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'team_games' and column_name = 'lat') then
    raise exception 'Este arquivo já foi aplicado. Não cole de novo. Nada foi alterado.';
  end if;
end $$;

alter table public.team_games
  add column lat double precision check (lat between -90 and 90),
  add column lng double precision check (lng between -180 and 180),
  add constraint team_games_pin_pair check ((lat is null) = (lng is null));

-- Mudou o texto do local e o pin ficou como estava: o pin antigo sai.
create function public.team_games_place_pin() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.place is distinct from old.place and new.lat is not distinct from old.lat and new.lng is not distinct from old.lng then
    new.lat := null;
    new.lng := null;
  end if;
  return new;
end $$;
create trigger team_games_place_pin before update of place on public.team_games
  for each row execute function public.team_games_place_pin();

-- Jogo novo sem pin, com o mesmo local do jogo anterior do time: herda o pin (virada do jogo semanal).
create function public.team_games_inherit_pin() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.lat is null then
    select p.lat, p.lng into new.lat, new.lng
      from public.team_games p
     where p.team_id = new.team_id and p.place = new.place and p.lat is not null
     order by p.created_at desc limit 1;
  end if;
  return new;
end $$;
create trigger team_games_inherit_pin before insert on public.team_games
  for each row execute function public.team_games_inherit_pin();

create function public.set_game_pin(p_game uuid, p_lat double precision, p_lng double precision) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (p_lat is null) <> (p_lng is null)
     or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'invalid_pin' using errcode = '22023';
  end if;
  -- lock_managed_game confere dono, administrador do time ou admin (conta bloqueada não conta) e o jogo aberto.
  perform public.lock_managed_game(p_game);
  update public.team_games set lat = p_lat, lng = p_lng where id = p_game;
end $$;
revoke execute on function public.set_game_pin(uuid, double precision, double precision) from public, anon;
grant execute on function public.set_game_pin(uuid, double precision, double precision) to authenticated;

commit;

notify pgrst, 'reload schema';
