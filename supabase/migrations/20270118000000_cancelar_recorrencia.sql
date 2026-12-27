-- F-sports: cancelar o jogo semanal e parar de repetir, de uma vez.
-- Aplicar colando no SQL Editor do Supabase, depois de 20270117000000_regras_da_pelada.sql. Não precisa colar duas vezes.
--
-- Antes só havia "cancelar esta data" (cancel_team_game, que já abre a semana seguinte) e, para parar de repetir, era
-- preciso desmarcar "toda semana" na edição ou cancelar uma data por vez. cancel_team_game_series cancela a data (a lista e
-- os convidados saem, como em cancel_team_game), tira o "semanal" dela e não abre o jogo seguinte: sem jogo semanal, a
-- virada (roll_one_team_game) não abre mais nada. Abrir um jogo novo, semanal ou não, continua como sempre.
-- Ordem das travas: time, jogo (como cancel_team_game).

begin;

do $$
begin
  if to_regprocedure('public.roll_one_team_game(uuid)') is null then
    raise exception 'Aplique primeiro as migrations anteriores (até 20270117000000) e cole este arquivo de novo.';
  end if;
end $$;

create or replace function public.cancel_team_game_series(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid;
begin
  select x.team_id into v_team from public.team_games x where x.id = p_game;
  if v_team is null or not (public.is_team_manager(v_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.teams where id = v_team for update;
  perform public.lock_managed_game(p_game);
  update public.team_games set status = 'cancelled', weekly = false where id = p_game;
  delete from public.team_game_players where game_id = p_game;
  delete from public.team_game_guests where game_id = p_game;
end $$;
revoke execute on function public.cancel_team_game_series(uuid) from public, anon;
grant execute on function public.cancel_team_game_series(uuid) to authenticated;

commit;
