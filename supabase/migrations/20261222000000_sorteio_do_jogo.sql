-- F-sports: o sorteio vale para o dia do jogo. No dia seguinte o time volta a ver "nada sorteado", sem ninguém apagar:
-- as policies de leitura escondem o sorteio vencido e o próximo sorteio substitui a linha. Sem jogo, vale para o dia em
-- que foi feito. Aplicar colando no SQL Editor do Supabase, depois de 20261221000000_notas_gestores.sql. Pode ser
-- colada de novo.

begin;

do $$ begin
  if to_regprocedure('public.roll_team_games(uuid)') is null then
    raise exception 'Falta aplicar antes o arquivo 20261220000000_jogo_semanal.sql. Nada foi alterado.';
  end if;
end $$;

-- ───────── 1. Dia do sorteio ─────────
alter table public.team_draws add column if not exists game_day date;

-- O dia do jogo aberto do time (horário de Brasília), ou hoje sem jogo; nunca antes de hoje: um jogo que já passou e
-- ainda não foi fechado não esconde na hora o sorteio feito agora.
create or replace function public.draw_game_day(p_team uuid) returns date
language sql stable security definer set search_path = '' as $$
  select greatest((now() at time zone 'America/Sao_Paulo')::date,
                  (select (g.starts_at at time zone 'America/Sao_Paulo')::date
                     from public.team_games g where g.team_id = p_team and g.status = 'open'
                    order by g.created_at desc limit 1));
$$;
revoke execute on function public.draw_game_day(uuid) from public, anon, authenticated;

-- save_team_draw apaga e insere: basta o gatilho de insert.
create or replace function public.team_draws_game_day() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.game_day := public.draw_game_day(new.team_id);
  return new;
end $$;
revoke execute on function public.team_draws_game_day() from public, anon, authenticated;
drop trigger if exists team_draws_game_day on public.team_draws;
create trigger team_draws_game_day before insert on public.team_draws
  for each row execute function public.team_draws_game_day();

-- Mudou a data do jogo aberto: o sorteio dele vai junto.
create or replace function public.team_games_move_draw() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'open' and new.starts_at is distinct from old.starts_at then
    update public.team_draws set game_day = public.draw_game_day(new.team_id) where team_id = new.team_id;
  end if;
  return null;
end $$;
revoke execute on function public.team_games_move_draw() from public, anon, authenticated;
drop trigger if exists team_games_move_draw on public.team_games;
create trigger team_games_move_draw after update of starts_at on public.team_games
  for each row execute function public.team_games_move_draw();

-- Sorteios que já existiam: o dia em que foram feitos, ou o do jogo aberto se ele vem depois.
update public.team_draws d
   set game_day = greatest((d.created_at at time zone 'America/Sao_Paulo')::date,
                           (select (g.starts_at at time zone 'America/Sao_Paulo')::date
                              from public.team_games g where g.team_id = d.team_id and g.status = 'open'
                             order by g.created_at desc limit 1))
 where d.game_day is null;
alter table public.team_draws alter column game_day set not null;

-- ───────── 2. Leitura só até o fim do dia do jogo ─────────
drop policy if exists "time e admin veem o sorteio" on public.team_draws;
create policy "time e admin veem o sorteio" on public.team_draws for select to authenticated
  using ((public.is_team_member(team_id) or public.is_admin())
         and game_day >= (now() at time zone 'America/Sao_Paulo')::date);
drop policy if exists "time e admin veem o sorteio" on public.team_draw_players;
create policy "time e admin veem o sorteio" on public.team_draw_players for select to authenticated
  using (exists (select 1 from public.team_draws d where d.team_id = team_draw_players.team_id));

commit;
