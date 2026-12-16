-- F-sports: jogo toda semana. Um jogo marcado como semanal, quando passa, dá lugar ao da semana seguinte,
-- com o mesmo local, hora e reservas e a lista de presença vazia. Aplicar colando no SQL Editor do Supabase.
-- Vem depois de 20261219000000_ajustes_admin.sql. NÃO pode ser colada de novo: ela avisa e não muda nada.
--
-- Ordem (tudo em uma transação):
--   1. team_games.weekly;
--   2. abrir e editar jogo recebem p_weekly (opcional: a chamada antiga continua valendo);
--   3. o resumo do jogo diz se é semanal;
--   4. roll_team_games: vira os jogos semanais que já passaram. Sem agendador: o app chama ao ler o jogo.

begin;

do $$ begin
  if not exists (select 1 from pg_trigger where tgrelid = 'public.team_members'::regclass
                  and tgname = 'lock_member_ratings' and not tgisinternal) then
    raise exception 'Falta aplicar antes o arquivo 20261219000000_ajustes_admin.sql. Nada foi alterado.';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'team_games' and column_name = 'weekly') then
    raise exception 'Este arquivo já foi aplicado. Não cole de novo. Nada foi alterado.';
  end if;
end $$;

-- ───────── 1. Coluna ─────────
alter table public.team_games add column weekly boolean not null default false;

-- ───────── 2. Abrir e editar ─────────
-- Uma versão só de cada: com duas assinaturas o PostgREST não saberia qual chamar.
drop function public.open_team_game(uuid, timestamp, text, int);
create function public.open_team_game(p_team uuid, p_local timestamp, p_place text, p_reserves int,
                                      p_weekly boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_at timestamptz := p_local at time zone 'America/Sao_Paulo';
  v_id uuid;
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- Trava o time: dono e admin abrindo juntos não criam dois jogos.
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.team_games g
              where g.team_id = p_team and g.status = 'open'
                and public.game_phase(g.status, g.starts_at) <> 'past') then
    raise exception 'game_open' using errcode = 'PT409';
  end if;
  if v_at is null or v_at <= now() or v_at > now() + interval '1 year' then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  -- Só um jogo que já passou chega aqui ainda 'open'.
  update public.team_games set status = 'closed' where team_id = p_team and status = 'open';
  insert into public.team_games (team_id, starts_at, place, reserves, weekly, created_by)
    values (p_team, v_at, btrim(p_place), p_reserves, coalesce(p_weekly, false), auth.uid())
    returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.open_team_game(uuid, timestamp, text, int, boolean) from public, anon;
grant execute on function public.open_team_game(uuid, timestamp, text, int, boolean) to authenticated;

drop function public.update_team_game(uuid, timestamp, text, int);
create function public.update_team_game(p_game uuid, p_local timestamp, p_place text, p_reserves int,
                                        p_weekly boolean default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_at timestamptz := p_local at time zone 'America/Sao_Paulo';
  g public.team_games := public.lock_managed_game(p_game);
begin
  -- O horário que já estava vale mesmo depois do começo: dá para corrigir o local ou as reservas.
  if v_at is null or (v_at <> g.starts_at and (v_at <= now() or v_at > now() + interval '1 year')) then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  -- p_weekly nulo (app antigo) mantém como estava.
  update public.team_games
     set starts_at = v_at, place = btrim(p_place), reserves = p_reserves, weekly = coalesce(p_weekly, weekly)
   where id = p_game;
end $$;
revoke execute on function public.update_team_game(uuid, timestamp, text, int, boolean) from public, anon;
grant execute on function public.update_team_game(uuid, timestamp, text, int, boolean) to authenticated;

-- ───────── 3. Resumo ─────────
-- O corpo é o de 20261217100000_admin.sql, com weekly no fim. O tipo de retorno muda: drop + create.
drop function public.team_game_summary(uuid);
create function public.team_game_summary(p_team uuid default null)
returns table (team_id uuid, game_id uuid, starts_at timestamptz, place text, reserves int, phase text,
               line_spots int, goal_spots int, line_in int, goal_in int, my_answer text, my_wait int, weekly boolean)
language sql stable security definer set search_path = '' as $$
  select g.team_id, g.id, g.starts_at, g.place, g.reserves::int, public.game_phase(g.status, g.starts_at), s.line, s.goal,
         (select count(*)::int from public.game_queue(g.id) q where q.answer = 'line' and q.wait = 0),
         (select count(*)::int from public.game_queue(g.id) q where q.answer = 'goal' and q.wait = 0),
         coalesce(me.answer, (select p.answer from public.team_game_players p
                               where p.game_id = g.id and p.user_id = auth.uid())),
         me.wait, g.weekly
    from (select m.team_id from public.team_members m
           where m.user_id = public.active_uid() and (p_team is null or m.team_id = p_team)
          union
          select p_team where p_team is not null and public.is_admin()) mine
   cross join lateral (select x.* from public.team_games x where x.team_id = mine.team_id
                        order by (x.status = 'open') desc, x.created_at desc limit 1) g
   cross join lateral public.game_spots(g.id) s
    left join lateral (select q.answer, q.wait from public.game_queue(g.id) q where q.user_id = auth.uid()) me on true;
$$;
revoke execute on function public.team_game_summary(uuid) from public, anon;
grant execute on function public.team_game_summary(uuid) to authenticated;

-- ───────── 4. Virada da semana ─────────
-- Para cada time de quem chama (ou só p_team, membro ou admin): se o último jogo é semanal e já passou (game_phase),
-- fecha e abre o próximo no mesmo dia da semana e hora de Brasília, o primeiro que ainda não chegou. A lista começa
-- vazia. Quem não tem acesso não muda nada e não recebe erro: é chamada a cada leitura. Devolve quantos viraram.
create function public.roll_team_games(p_team uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  t uuid;
  g public.team_games;
  v_local timestamp;
  n int := 0;
begin
  for t in
    select m.team_id from public.team_members m
     where m.user_id = public.active_uid() and (p_team is null or m.team_id = p_team)
    union
    select p_team where p_team is not null and public.is_admin()
    order by 1
  loop
    -- Sem trava primeiro: quase sempre não há nada a virar.
    select * into g from public.team_games x where x.team_id = t order by x.created_at desc limit 1;
    continue when g.id is null or not g.weekly or public.game_phase(g.status, g.starts_at) <> 'past';

    -- Ordem das travas: time, jogo. Duas leituras ao mesmo tempo não criam dois jogos: a segunda relê depois da trava.
    perform 1 from public.teams where id = t for update;
    select * into g from public.team_games x where x.team_id = t order by x.created_at desc limit 1 for update;
    continue when g.id is null or not g.weekly or public.game_phase(g.status, g.starts_at) <> 'past';

    v_local := g.starts_at at time zone 'America/Sao_Paulo';
    loop
      v_local := v_local + interval '7 days';
      exit when v_local at time zone 'America/Sao_Paulo' > now();
    end loop;

    update public.team_games set status = 'closed' where team_id = t and status = 'open';
    insert into public.team_games (team_id, starts_at, place, reserves, weekly, created_by)
      values (t, v_local at time zone 'America/Sao_Paulo', g.place, g.reserves, true, g.created_by);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.roll_team_games(uuid) from public, anon;
grant execute on function public.roll_team_games(uuid) to authenticated;

commit;

notify pgrst, 'reload schema';
