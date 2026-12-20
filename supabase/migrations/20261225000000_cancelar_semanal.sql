-- F-sports: cancelar uma data do jogo semanal abre na hora o jogo da semana seguinte, com a lista vazia.
-- Aplicar colando no SQL Editor do Supabase, depois de 20261224000000_mvp_congelado.sql. Não precisa colar duas vezes.
--
-- Antes, o jogo semanal cancelado só virava para a semana seguinte 12 horas depois do horário (roll_team_games só vira
-- o que já passou), e nesse meio tempo ninguém conseguia confirmar presença na próxima terça. Agora cancelar o jogo
-- semanal fecha só aquela data e já deixa a próxima aberta: dá para pular uma terça (ou várias, cancelando de novo).
-- Parar de repetir continua sendo desmarcar "toda semana" na edição. Jogo avulso cancelado continua como era.
-- Ordem das travas: time, jogo (como open_team_game e roll_team_games).

begin;

do $$
begin
  if to_regprocedure('public.roll_team_games(uuid)') is null then
    raise exception 'Aplique primeiro 20261220000000_jogo_semanal.sql e cole este arquivo de novo.';
  end if;
end $$;

create or replace function public.cancel_team_game(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid;
  g public.team_games;
  v_local timestamp;
begin
  select x.team_id into v_team from public.team_games x where x.id = p_game;
  if v_team is null or not (public.is_team_manager(v_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.teams where id = v_team for update;
  g := public.lock_managed_game(p_game);
  update public.team_games set status = 'cancelled' where id = p_game;
  delete from public.team_game_players where game_id = p_game;

  -- Só o último jogo do time abre o seguinte: cancelar uma data antiga não cria um segundo jogo.
  if g.weekly and not exists (select 1 from public.team_games x
                               where x.team_id = v_team and x.id <> g.id and x.created_at >= g.created_at) then
    v_local := g.starts_at at time zone 'America/Sao_Paulo';
    loop
      v_local := v_local + interval '7 days';
      exit when v_local at time zone 'America/Sao_Paulo' > now();
    end loop;
    insert into public.team_games (team_id, starts_at, place, reserves, weekly, created_by)
      values (v_team, v_local at time zone 'America/Sao_Paulo', g.place, g.reserves, true, g.created_by);
  end if;
end $$;
revoke execute on function public.cancel_team_game(uuid) from public, anon;
grant execute on function public.cancel_team_game(uuid) to authenticated;

commit;
