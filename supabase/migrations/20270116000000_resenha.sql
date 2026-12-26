-- F-sports: resenha (fase 15). Quem fez o gol e quem deu o passe, artilharia, Paredão e a nota rápida depois do jogo.
-- Aplicar colando no SQL Editor do Supabase, depois de 20270115000000_noite.sql. Não cole duas vezes.
-- Antes e depois, rode os blocos 0 e 1 de .planning/phases/FS-15-resenha/15-verify.sql.
--
-- O autor do gol é um evento à parte ("author", aponta o gol por ref): assim sai da fila sem internet e pode ser
-- corrigido. Vale o último. O placar continua sendo a conta dos gols, com ou sem autor.
-- A nota rápida é separada das habilidades: cada um vê só a própria média (3 votos ou mais, votação fechada).

begin;

do $$
begin
  if to_regclass('public.game_nights') is null then
    raise exception 'Aplique primeiro 20270115000000_noite.sql. Nada foi alterado.';
  end if;
  if to_regclass('public.game_vibes') is not null then
    raise exception 'Este arquivo já foi aplicado. Não cole de novo. Nada foi alterado.';
  end if;
end $$;

-- ───────── 1. Autor do gol e goleiro da partida ─────────
alter table public.night_events
  add column scorer_id uuid references public.profiles on delete set null,
  add column assist_id uuid references public.profiles on delete set null,
  add column scorer_guest uuid references public.team_game_guests on delete set null,
  add column assist_guest uuid references public.team_game_guests on delete set null,
  add column own_goal boolean not null default false;
alter table public.night_events drop constraint night_events_kind_check;
alter table public.night_events add constraint night_events_kind_check
  check (kind in ('start', 'pause', 'resume', 'goal', 'void', 'end', 'swap', 'author'));
create index night_events_author on public.night_events (game_id, ref) where kind = 'author';

alter table public.game_matches
  add column keeper_a uuid references public.profiles on delete set null,
  add column keeper_b uuid references public.profiles on delete set null;
update public.game_matches m set
  keeper_a = (select k.user_id from public.game_side_players k
               where k.game_id = m.game_id and k.side = m.side_a and k.keeper order by k.user_id limit 1),
  keeper_b = (select k.user_id from public.game_side_players k
               where k.game_id = m.game_id and k.side = m.side_b and k.keeper order by k.user_id limit 1);

-- ───────── 2. A noite com o autor (mesmas funções da fase 14, com o que é novo) ─────────
create or replace function public.night_recompute(p_game uuid, p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.night_events;
  f public.night_events;
  e record;
  v_paused timestamptz;
  v_ms bigint := 0;
  v_a int;
  v_b int;
begin
  select * into s from public.night_events x
   where x.game_id = p_game and x.match_id = p_match and x.kind = 'start' order by x.at limit 1;
  if s.id is null then return; end if;
  select * into f from public.night_events x
   where x.game_id = p_game and x.match_id = p_match and x.kind = 'end' order by x.at limit 1;
  for e in select x.kind, x.at from public.night_events x
            where x.game_id = p_game and x.match_id = p_match and x.kind in ('pause', 'resume')
              and (f.at is null or x.at <= f.at)
            order by x.at, x.received_at loop
    if e.kind = 'pause' and v_paused is null then
      v_paused := e.at;
    elsif e.kind = 'resume' and v_paused is not null then
      v_ms := v_ms + round(extract(epoch from e.at - v_paused) * 1000);
      v_paused := null;
    end if;
  end loop;
  if f.id is not null and v_paused is not null then
    v_ms := v_ms + round(extract(epoch from f.at - v_paused) * 1000);
    v_paused := null;
  end if;
  select count(*) filter (where x.side = s.side), count(*) filter (where x.side = s.other) into v_a, v_b
    from public.night_events x
   where x.game_id = p_game and x.match_id = p_match and x.kind = 'goal'
     and not exists (select 1 from public.night_events v
                      where v.game_id = p_game and v.kind = 'void' and v.ref = x.id::text);
  insert into public.game_matches as m (game_id, id, seq, side_a, side_b, started_at, paused_at, paused_ms,
                                        ended_at, reason, score_a, score_b, winner, keeper_a, keeper_b)
  values (p_game, p_match,
          (select coalesce(max(y.seq), 0) + 1 from public.game_matches y where y.game_id = p_game),
          s.side, s.other, s.at, v_paused, v_ms, f.at, f.reason, v_a, v_b,
          case when f.id is null or v_a = v_b then null when v_a > v_b then s.side else s.other end,
          -- O goleiro de cada lado fica gravado na hora em que a partida nasce: troca de time depois não muda o Paredão.
          (select k.user_id from public.game_side_players k
            where k.game_id = p_game and k.side = s.side and k.keeper order by k.user_id limit 1),
          (select k.user_id from public.game_side_players k
            where k.game_id = p_game and k.side = s.other and k.keeper order by k.user_id limit 1))
  on conflict (game_id, id) do update
    set paused_at = excluded.paused_at, paused_ms = excluded.paused_ms, ended_at = excluded.ended_at,
        reason = excluded.reason, score_a = excluded.score_a, score_b = excluded.score_b, winner = excluded.winner;
end $$;

create or replace function public.night_state(p_game uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'game_id', n.game_id, 'now', clock_timestamp(), 'starts_at', g.starts_at,
    'closed', now() > g.starts_at + interval '48 hours', 'ended_at', n.ended_at,
    'rules', jsonb_build_object('minutes', n.minutes, 'goals', n.goals, 'tie', n.tie,
                                'max_wins', n.max_wins, 'scorers', n.scorers),
    'operator_id', n.operator_id,
    'operator_name', (select p.name from public.profiles p where p.id = n.operator_id),
    'can_score', public.night_can_score(n.game_id, n.team_id, n.scorers),
    'sides', (select coalesce(jsonb_agg(jsonb_build_object('side', s.side, 'name', s.name, 'color', s.color,
        'players', (select coalesce(jsonb_agg(jsonb_build_object(
              'id', coalesce(k.user_id::text, 'g:' || k.guest_id::text),
              'name', coalesce(p.name, q.name), 'keeper', k.keeper) order by k.keeper desc, coalesce(p.name, q.name)), '[]')
            from public.game_side_players k
            left join public.profiles p on p.id = k.user_id
            left join public.team_game_guests q on q.id = k.guest_id
           where k.game_id = s.game_id and k.side = s.side)) order by s.side), '[]')
      from public.game_sides s where s.game_id = n.game_id),
    'matches', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'seq', m.seq, 'side_a', m.side_a,
        'side_b', m.side_b, 'started_at', m.started_at, 'paused_at', m.paused_at, 'paused_ms', m.paused_ms,
        'ended_at', m.ended_at, 'reason', m.reason, 'score_a', m.score_a, 'score_b', m.score_b, 'winner', m.winner,
        'goals', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'side', x.side, 'at', x.at,
              'scorer', coalesce(w.scorer_id::text, 'g:' || w.scorer_guest::text),
              'assist', coalesce(w.assist_id::text, 'g:' || w.assist_guest::text),
              'own_goal', coalesce(w.own_goal, false)) order by x.at), '[]')
            from public.night_events x
            left join lateral (select a.scorer_id, a.scorer_guest, a.assist_id, a.assist_guest, a.own_goal
                                 from public.night_events a
                                where a.game_id = x.game_id and a.kind = 'author' and a.ref = x.id::text
                                order by a.at desc, a.received_at desc limit 1) w on true
           where x.game_id = m.game_id and x.match_id = m.id and x.kind = 'goal'
             and not exists (select 1 from public.night_events v
                              where v.game_id = x.game_id and v.kind = 'void' and v.ref = x.id::text))
        ) order by m.seq), '[]')
      from public.game_matches m where m.game_id = n.game_id))
    from public.game_nights n
    join public.team_games g on g.id = n.game_id
   where n.game_id = p_game and g.status <> 'cancelled'
     and (public.is_team_member(n.team_id) or public.is_admin());
$$;

create or replace function public.night_apply(p_game uuid, p_events jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games := public.night_lock(p_game);
  n public.game_nights;
  v jsonb;
  v_id uuid;
  v_match uuid;
  v_kind text;
  v_side int;
  v_other int;
  v_ref text;
  v_at timestamptz;
  v_why text;
  v_user uuid;
  v_guest uuid;
  v_assist uuid;
  v_assist_guest uuid;
  v_scorer text;
  v_pass text;
  v_own boolean;
  v_done jsonb := '[]';
  v_rejected jsonb := '[]';
begin
  select * into n from public.game_nights x where x.game_id = p_game;
  if n.game_id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not public.night_can_score(p_game, g.team_id, n.scorers) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_events is null or jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 100 then
    raise exception 'invalid' using errcode = '22023';
  end if;

  for v in select t.value from jsonb_array_elements(p_events) t loop
    v_id := (v->>'id')::uuid;
    if exists (select 1 from public.night_events e where e.game_id = p_game and e.id = v_id) then
      v_done := v_done || to_jsonb(v_id);
      continue;
    end if;
    v_kind := v->>'kind';
    v_match := (v->>'match_id')::uuid;
    v_side := (v->>'side')::int;
    v_other := (v->>'other')::int;
    v_ref := v->>'ref';
    v_at := (v->>'at')::timestamptz;
    v_why := null;
    v_user := null; v_guest := null; v_assist := null; v_assist_guest := null; v_own := false;
    if v_kind = 'author' then
      v_scorer := v->>'scorer';
      v_pass := v->>'assist';
      v_own := coalesce((v->>'own_goal')::boolean, false);
      v_match := null;
      select e.match_id into v_match from public.night_events e
       where e.game_id = p_game and e.id::text = v_ref and e.kind = 'goal';
    end if;
    if v_kind = 'void' then
      select e.match_id into v_match from public.night_events e where e.game_id = p_game and e.id::text = v_ref;
    end if;

    if v_id is null or v_at is null or coalesce(v_kind, '') not in ('start', 'pause', 'resume', 'goal', 'void', 'end', 'swap', 'author')
       or (v_kind in ('start', 'pause', 'resume', 'goal', 'end') and v_match is null)
       or (v_kind = 'void' and v_ref is null)
       or (v_kind = 'author' and (v_match is null or (v_pass is not null and (v_own or v_scorer is null or v_pass = v_scorer))))
       or (v_kind in ('start', 'goal', 'swap') and not exists
            (select 1 from public.game_sides s where s.game_id = p_game and s.side = v_side))
       or (v_kind = 'start' and (v_other = v_side or not exists
            (select 1 from public.game_sides s where s.game_id = p_game and s.side = v_other)))
       or (v_kind = 'goal' and exists (select 1 from public.game_matches m where m.game_id = p_game and m.id = v_match
                                        and v_side not in (m.side_a, m.side_b)))
       or (v->>'reason') is not null and (v->>'reason') not in ('time', 'goals', 'manual') then
      v_why := 'invalid';
    elsif v_at < g.starts_at - interval '1 hour' or v_at > clock_timestamp() + interval '2 minutes' then
      v_why := 'time';
    elsif n.operator_id is distinct from public.active_uid() and not public.is_admin() and v_at >= n.operator_since
          -- Quem administra diz o autor de um gol sem precisar tomar o placar.
          and not (v_kind = 'author' and public.is_team_manager(g.team_id)) then
      v_why := 'operator';
    elsif n.ended_at is not null and v_at > n.ended_at and not public.is_admin()
          and (v_kind in ('start', 'swap') or not public.is_team_manager(g.team_id)) then
      v_why := 'ended';
    elsif v_kind = 'start' and exists (select 1 from public.game_matches m
                                        where m.game_id = p_game and m.id <> v_match and m.ended_at is null) then
      v_why := 'open_match';
    elsif v_kind = 'author' then
      -- Autor e passe são gente desta noite (de qualquer time: a troca de time não desfaz o que já foi jogado).
      v_user := case when v_scorer like 'g:%' then null else v_scorer::uuid end;
      v_guest := case when v_scorer like 'g:%' then substr(v_scorer, 3)::uuid end;
      v_assist := case when v_pass like 'g:%' then null else v_pass::uuid end;
      v_assist_guest := case when v_pass like 'g:%' then substr(v_pass, 3)::uuid end;
      if (v_scorer is not null and not exists (select 1 from public.game_side_players k
             where k.game_id = p_game and (k.user_id = v_user or k.guest_id = v_guest)))
         or (v_pass is not null and not exists (select 1 from public.game_side_players k
             where k.game_id = p_game and (k.user_id = v_assist or k.guest_id = v_assist_guest))) then
        v_why := 'player';
      end if;
    elsif v_kind = 'swap' then
      v_user := case when v_ref like 'g:%' then null else v_ref::uuid end;
      v_guest := case when v_ref like 'g:%' then substr(v_ref, 3)::uuid end;
      if exists (select 1 from public.game_side_players k where k.game_id = p_game
                  and (k.user_id = v_user or k.guest_id = v_guest)) then
        update public.game_side_players k set side = v_side
         where k.game_id = p_game and (k.user_id = v_user or k.guest_id = v_guest);
      elsif exists (select 1 from public.game_queue_full(p_game) q where q.wait = 0
                     and (q.user_id = v_user or q.guest_id = v_guest)) then
        insert into public.game_side_players (game_id, side, user_id, guest_id) values (p_game, v_side, v_user, v_guest);
      else
        v_why := 'player';
      end if;
    end if;

    if v_why is not null then
      v_rejected := v_rejected || jsonb_build_object('id', v_id, 'why', v_why);
      continue;
    end if;
    insert into public.night_events (game_id, id, match_id, kind, side, other, ref, reason, at, by_user,
                                     scorer_id, scorer_guest, assist_id, assist_guest, own_goal)
      values (p_game, v_id, v_match, v_kind, v_side, v_other, v_ref, v->>'reason', v_at, public.active_uid(),
              case when v_kind = 'author' then v_user end, case when v_kind = 'author' then v_guest end,
              v_assist, v_assist_guest, v_own);
    if v_match is not null then perform public.night_recompute(p_game, v_match); end if;
    v_done := v_done || to_jsonb(v_id);
  end loop;

  return jsonb_build_object('done', v_done, 'rejected', v_rejected, 'state', public.night_state(p_game));
end $$;

-- ───────── 3. Artilharia ─────────
-- Elenco e admin. Jogos do time que começaram em [p_from, p_to), sem os cancelados. Convidado não entra.
-- "games" = noites com partida em que a pessoa estava num time. Paredão = partida encerrada no gol sem sofrer gol.
create function public.team_scorers(p_team uuid, p_from timestamptz, p_to timestamptz)
returns table (user_id uuid, name text, games int, goals int, assists int, keeper_matches int, clean_sheets int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not (public.is_team_member(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  with night as (
    select n.game_id from public.game_nights n
      join public.team_games g on g.id = n.game_id
     where n.team_id = p_team and g.status <> 'cancelled' and g.starts_at >= p_from and g.starts_at < p_to
       and exists (select 1 from public.game_matches m where m.game_id = n.game_id)
  ), played as (
    select k.user_id, count(*)::int as games
      from public.game_side_players k join night using (game_id)
     where k.user_id is not null group by k.user_id
  ), author as (
    select distinct on (a.game_id, a.ref) a.game_id, a.ref, a.scorer_id, a.assist_id, a.own_goal
      from public.night_events a join night using (game_id)
     where a.kind = 'author'
     order by a.game_id, a.ref, a.at desc, a.received_at desc
  ), counted as (
    select w.scorer_id, w.assist_id, w.own_goal from author w
      join public.night_events x on x.game_id = w.game_id and x.id::text = w.ref and x.kind = 'goal'
     where not exists (select 1 from public.night_events v
                        where v.game_id = x.game_id and v.kind = 'void' and v.ref = x.id::text)
  ), keeping as (
    select s.who, count(*)::int as keeper_matches, count(*) filter (where s.against = 0)::int as clean_sheets
      from (select m.keeper_a as who, m.score_b as against from public.game_matches m join night using (game_id)
             where m.ended_at is not null
            union all
            select m.keeper_b, m.score_a from public.game_matches m join night using (game_id)
             where m.ended_at is not null) s
     where s.who is not null group by s.who
  ), people as (
    select user_id as who from played
    union select scorer_id from counted where scorer_id is not null and not own_goal
    union select assist_id from counted where assist_id is not null
    union select who from keeping
  )
  select p.id, p.name, coalesce(d.games, 0),
         (select count(*) from counted c where c.scorer_id = p.id and not c.own_goal)::int,
         (select count(*) from counted c where c.assist_id = p.id)::int,
         coalesce(k.keeper_matches, 0), coalesce(k.clean_sheets, 0)
    from people q
    join public.profiles p on p.id = q.who
    left join played d on d.user_id = p.id
    left join keeping k on k.who = p.id
   order by 4 desc, 5 desc, p.name, p.id;
end $$;
revoke execute on function public.team_scorers(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.team_scorers(uuid, timestamptz, timestamptz) to authenticated;

-- ───────── 4. Nota rápida ─────────
-- 1 = abaixo, 2 = normal, 3 = voou. Sem grant nem policy de leitura: só as funções abaixo.
create table public.game_vibes (
  game_id    uuid not null,
  team_id    uuid not null,
  voter_id   uuid not null references public.profiles on delete cascade,
  rated_id   uuid not null references public.profiles on delete cascade,
  vibe       smallint not null check (vibe between 1 and 3),
  updated_at timestamptz not null default now(),
  primary key (game_id, voter_id, rated_id),
  foreign key (game_id, team_id) references public.team_games (id, team_id) on delete cascade,
  check (voter_id <> rated_id)
);
create index game_vibes_rated on public.game_vibes (game_id, rated_id);
alter table public.game_vibes enable row level security;
create policy "conta bloqueada" on public.game_vibes as restrictive for all to authenticated
  using ((select not public.is_blocked()));
revoke all on public.game_vibes from anon, authenticated;

-- Mesmas regras do voto de MVP (quem tem vaga, votação aberta, nunca em si). p_vibe nulo tira a nota.
create function public.set_game_vibe(p_game uuid, p_rated uuid, p_vibe int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.active_uid();
  g public.team_games;
begin
  if me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into g from public.team_games where id = p_game for share;
  if g.id is null or not public.is_team_member(g.team_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  case public.mvp_phase(g.status, g.starts_at)
    when 'open' then null;
    when 'before' then raise exception 'vote_not_open' using errcode = 'PT423';
    else raise exception 'vote_closed' using errcode = 'PT410';
  end case;
  if not exists (select 1 from public.game_queue(p_game) q where q.user_id = me and q.wait = 0) then
    raise exception 'not_playing' using errcode = '42501';
  end if;
  if p_rated is null or p_rated = me or coalesce(p_vibe, 1) not between 1 and 3
     or not exists (select 1 from public.game_queue(p_game) q where q.user_id = p_rated and q.wait = 0) then
    raise exception 'invalid_vote' using errcode = '22023';
  end if;
  if p_vibe is null then
    delete from public.game_vibes v where v.game_id = p_game and v.voter_id = me and v.rated_id = p_rated;
  else
    insert into public.game_vibes (game_id, team_id, voter_id, rated_id, vibe)
      values (p_game, g.team_id, me, p_rated, p_vibe)
    on conflict (game_id, voter_id, rated_id) do update set vibe = excluded.vibe, updated_at = now();
  end if;
end $$;
revoke execute on function public.set_game_vibe(uuid, uuid, int) from public, anon;
grant execute on function public.set_game_vibe(uuid, uuid, int) to authenticated;

-- O que EU dei neste jogo, para a tela mostrar o que já está marcado.
create function public.my_given_vibes(p_game uuid) returns table (rated_id uuid, vibe int)
language sql stable security definer set search_path = '' as $$
  select v.rated_id, v.vibe::int from public.game_vibes v
   where v.game_id = p_game and v.voter_id = public.active_uid() and public.is_team_member(v.team_id);
$$;
revoke execute on function public.my_given_vibes(uuid) from public, anon;
grant execute on function public.my_given_vibes(uuid) to authenticated;

-- A média que EU recebi: só com 3 votos ou mais e só depois que a votação fecha (senão a mudança entregaria o voto).
create function public.my_game_vibes(p_game uuid) returns table (votes int, average numeric)
language sql stable security definer set search_path = '' as $$
  select count(*)::int, round(avg(v.vibe), 1)
    from public.game_vibes v
    join public.team_games g on g.id = v.game_id
   where v.game_id = p_game and v.rated_id = public.active_uid() and public.is_team_member(v.team_id)
     and public.mvp_phase(g.status, g.starts_at) = 'closed'
  having count(*) >= 3;
$$;
revoke execute on function public.my_game_vibes(uuid) from public, anon;
grant execute on function public.my_game_vibes(uuid) to authenticated;

-- Moderação: só o admin do app vê quem deu cada nota.
create function public.admin_game_vibes(p_game uuid)
returns table (voter_id uuid, voter text, rated_id uuid, rated text, vibe int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select v.voter_id, a.name, v.rated_id, b.name, v.vibe::int
      from public.game_vibes v
      join public.profiles a on a.id = v.voter_id
      join public.profiles b on b.id = v.rated_id
     where v.game_id = p_game order by b.name, a.name;
end $$;
revoke execute on function public.admin_game_vibes(uuid) from public, anon;
grant execute on function public.admin_game_vibes(uuid) to authenticated;

create function public.admin_delete_vibe(p_game uuid, p_voter uuid, p_rated uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.game_vibes v where v.game_id = p_game and v.voter_id = p_voter and v.rated_id = p_rated;
end $$;
revoke execute on function public.admin_delete_vibe(uuid, uuid, uuid) from public, anon;
grant execute on function public.admin_delete_vibe(uuid, uuid, uuid) to authenticated;

-- Jogo cancelado ou remarcado perde as notas rápidas, como perde os votos de MVP.
create function public.team_games_reset_vibes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'cancelled' or new.starts_at is distinct from old.starts_at then
    delete from public.game_vibes where game_id = new.id;
  end if;
  return null;
end $$;
revoke execute on function public.team_games_reset_vibes() from public, anon, authenticated;
create trigger team_games_reset_vibes after update of status, starts_at on public.team_games
  for each row execute function public.team_games_reset_vibes();

notify pgrst, 'reload schema';
commit;
