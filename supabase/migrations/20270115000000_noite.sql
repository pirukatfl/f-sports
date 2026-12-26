-- F-sports: noite de pelada (fase 14). De 2 a 8 times num jogo, várias partidas curtas, placar tocado no celular.
-- Aplicar colando no SQL Editor do Supabase, depois de 20270114000000_convidados.sql. Não cole duas vezes.
-- Antes e depois, rode os blocos 0 e 1 de .planning/phases/FS-14-noite-de-pelada/14-verify.sql.
--
-- Tudo é evento: o placar é a soma dos gols não desfeitos, e cada evento nasce com id no aparelho (repetido não conta).
-- Não muda team_draws, game_queue nem game_phase. A noite vale até 48 horas depois do início (starts_at).
-- Ordem das travas: time, jogo, elenco.

begin;

do $$
begin
  if to_regprocedure('public.game_queue_full(uuid)') is null then
    raise exception 'Aplique primeiro 20270114000000_convidados.sql. Nada foi alterado.';
  end if;
  if to_regclass('public.game_nights') is not null then
    raise exception 'Este arquivo já foi aplicado. Não cole de novo. Nada foi alterado.';
  end if;
end $$;

-- ───────── 1. Tabelas ─────────
-- Sem linha = 10 minutos, 2 gols, empate tira os dois, sem limite de vitórias, só quem administra mexe no placar.
create table public.team_night_rules (
  team_id    uuid primary key references public.teams on delete cascade,
  minutes    smallint not null default 10 check (minutes between 0 and 60),  -- 0 = sem tempo
  goals      smallint not null default 2 check (goals between 0 and 20),     -- 0 = sem limite
  tie        text not null default 'both' check (tie in ('both', 'champion')),
  max_wins   smallint not null default 0 check (max_wins between 0 and 20),  -- 0 = sem limite
  scorers    text not null default 'managers' check (scorers in ('managers', 'members')),
  updated_at timestamptz not null default now()
);

-- A noite de um jogo, com a cópia das regras do dia.
create table public.game_nights (
  game_id        uuid primary key,
  team_id        uuid not null,
  minutes        smallint not null,
  goals          smallint not null,
  tie            text not null,
  max_wins       smallint not null,
  scorers        text not null,
  operator_id    uuid references public.profiles on delete set null,
  operator_since timestamptz not null default now(),
  ended_at       timestamptz,
  foreign key (game_id, team_id) references public.team_games (id, team_id) on delete cascade
);
create index game_nights_team on public.game_nights (team_id);

create table public.game_sides (
  game_id uuid not null references public.game_nights on delete cascade,
  side    smallint not null check (side between 1 and 8),
  name    text not null check (char_length(name) between 1 and 20),
  color   text not null check (color ~ '^#[0-9a-f]{6}$'),
  primary key (game_id, side)
);

-- Preso a profiles e ao convidado, não a team_members: sair do time não apaga a noite.
create table public.game_side_players (
  game_id  uuid not null,
  side     smallint not null,
  user_id  uuid references public.profiles on delete cascade,
  guest_id uuid references public.team_game_guests on delete cascade,
  keeper   boolean not null default false,
  foreign key (game_id, side) references public.game_sides on delete cascade,
  check (num_nonnulls(user_id, guest_id) = 1),
  unique (game_id, user_id),
  unique (game_id, guest_id)
);

create table public.night_events (
  game_id     uuid not null references public.game_nights on delete cascade,
  id          uuid not null,  -- criado no aparelho
  match_id    uuid,
  kind        text not null check (kind in ('start', 'pause', 'resume', 'goal', 'void', 'end', 'swap')),
  side        smallint check (side between 1 and 8),
  other       smallint check (other between 1 and 8),
  ref         text,           -- void: o gol desfeito; swap: o jogador ("<uuid>" ou "g:<uuid>")
  reason      text check (reason in ('time', 'goals', 'manual')),
  at          timestamptz not null,
  by_user     uuid references public.profiles on delete set null,
  received_at timestamptz not null default now(),
  primary key (game_id, id)
);
create index night_events_match on public.night_events (game_id, match_id);

-- Montada a partir dos eventos, só por night_recompute.
create table public.game_matches (
  game_id    uuid not null references public.game_nights on delete cascade,
  id         uuid not null,
  seq        int not null,
  side_a     smallint not null,
  side_b     smallint not null,
  started_at timestamptz not null,
  paused_at  timestamptz,
  paused_ms  bigint not null default 0,
  ended_at   timestamptz,
  reason     text,
  score_a    int not null default 0,
  score_b    int not null default 0,
  winner     smallint,        -- null = empate ou em andamento
  primary key (game_id, id),
  unique (game_id, seq)
);
create unique index game_matches_open on public.game_matches (game_id) where ended_at is null;

do $$
declare t text;
begin
  foreach t in array array['team_night_rules', 'game_nights', 'game_sides', 'game_side_players', 'night_events', 'game_matches'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "conta bloqueada" on public.%I as restrictive for all to authenticated using ((select not public.is_blocked()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
create policy "time e admin veem as regras" on public.team_night_rules for select to authenticated
  using (public.is_team_member(team_id) or public.is_admin());
grant select on public.team_night_rules to authenticated;
-- O resto: sem grant e sem policy de leitura. Só night_state lê.

-- ───────── 2. Contas internas ─────────
-- Trava time e jogo. Recusa jogo cancelado e jogo fora da janela de 48 horas.
create function public.night_lock(p_game uuid) returns public.team_games
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid;
  g public.team_games;
begin
  select x.team_id into v_team from public.team_games x where x.id = p_game;
  if v_team is null or not (public.is_team_member(v_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.teams where id = v_team for update;
  select * into g from public.team_games x where x.id = p_game for update;
  if g.id is null or g.status = 'cancelled' or now() > g.starts_at + interval '48 hours' then
    raise exception 'game_over' using errcode = 'PT410';
  end if;
  return g;
end $$;
revoke execute on function public.night_lock(uuid) from public, anon, authenticated;

-- Quem pode mexer no placar: quem administra, o admin e, se a regra liberar, quem tem vaga no jogo.
create function public.night_can_score(p_game uuid, p_team uuid, p_scorers text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_team_manager(p_team) or public.is_admin()
      or (p_scorers = 'members' and public.is_team_member(p_team)
          and exists (select 1 from public.game_queue(p_game) q where q.user_id = public.active_uid() and q.wait = 0));
$$;
revoke execute on function public.night_can_score(uuid, uuid, text) from public, anon, authenticated;

create function public.night_recompute(p_game uuid, p_match uuid) returns void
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
                                        ended_at, reason, score_a, score_b, winner)
  values (p_game, p_match,
          (select coalesce(max(y.seq), 0) + 1 from public.game_matches y where y.game_id = p_game),
          s.side, s.other, s.at, v_paused, v_ms, f.at, f.reason, v_a, v_b,
          case when f.id is null or v_a = v_b then null when v_a > v_b then s.side else s.other end)
  on conflict (game_id, id) do update
    set paused_at = excluded.paused_at, paused_ms = excluded.paused_ms, ended_at = excluded.ended_at,
        reason = excluded.reason, score_a = excluded.score_a, score_b = excluded.score_b, winner = excluded.winner;
end $$;
revoke execute on function public.night_recompute(uuid, uuid) from public, anon, authenticated;

-- ───────── 3. Leitura ─────────
-- Elenco e admin. Sem noite (ou jogo cancelado): null. "now" é o relógio do banco, para o cronômetro do aparelho.
create function public.night_state(p_game uuid) returns jsonb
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
        'goals', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'side', x.side, 'at', x.at) order by x.at), '[]')
            from public.night_events x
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
revoke execute on function public.night_state(uuid) from public, anon;
grant execute on function public.night_state(uuid) to authenticated;

-- ───────── 4. Gravação ─────────
-- Guarda a escolha do time. Vale também para a noite que ainda não teve partida; a que já começou não muda.
create function public.set_night_rules(p_team uuid, p_minutes int, p_goals int, p_tie text, p_max_wins int, p_scorers text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_minutes is null or p_minutes not between 0 and 60 or p_goals is null or p_goals not between 0 and 20
     or p_tie is null or p_tie not in ('both', 'champion') or p_max_wins is null or p_max_wins not between 0 and 20
     or p_scorers is null or p_scorers not in ('managers', 'members') then
    raise exception 'invalid' using errcode = '22023';
  end if;
  perform 1 from public.teams where id = p_team for update;
  insert into public.team_night_rules (team_id, minutes, goals, tie, max_wins, scorers)
    values (p_team, p_minutes, p_goals, p_tie, p_max_wins, p_scorers)
    on conflict (team_id) do update set minutes = excluded.minutes, goals = excluded.goals, tie = excluded.tie,
      max_wins = excluded.max_wins, scorers = excluded.scorers, updated_at = now();
  update public.game_nights n set minutes = p_minutes, goals = p_goals, tie = p_tie, max_wins = p_max_wins,
    scorers = p_scorers
   where n.team_id = p_team and n.ended_at is null
     and not exists (select 1 from public.game_matches m where m.game_id = n.game_id);
end $$;
revoke execute on function public.set_night_rules(uuid, int, int, text, int, text) from public, anon;
grant execute on function public.set_night_rules(uuid, int, int, text, int, text) to authenticated;

-- p_sides: [{"name":"...", "color":"#rrggbb", "players":[{"user_id"|"guest_id":"...", "keeper":true}]}], 2 a 8.
-- p_presence: a lista de quem tinha vaga quando a tela sorteou (como em save_team_draw). Refazer só antes da 1ª partida.
create function public.start_night(p_game uuid, p_sides jsonb, p_presence text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games := public.night_lock(p_game);
  r public.team_night_rules;
  v_side jsonb;
  v_player jsonb;
  v_n int;
  v_user uuid;
  v_guest uuid;
begin
  if not (public.is_team_manager(g.team_id) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if exists (select 1 from public.night_events e where e.game_id = p_game) then
    raise exception 'match_started' using errcode = 'PT409';
  end if;
  if p_sides is null or jsonb_typeof(p_sides) <> 'array' or jsonb_array_length(p_sides) not between 2 and 8 then
    raise exception 'invalid' using errcode = '22023';
  end if;
  if p_presence is distinct from coalesce((
       select string_agg(k.key, ',' order by k.key collate "C")
         from (select case when q.user_id is null then 'g:' || q.guest_id::text else q.user_id::text end
                      || ':' || left(q.answer, 1) as key
                 from public.game_queue_full(p_game) q where q.wait = 0) k), '') then
    raise exception 'presence_changed' using errcode = 'PT412';
  end if;

  select * into r from public.team_night_rules x where x.team_id = g.team_id;
  delete from public.game_nights n where n.game_id = p_game;
  insert into public.game_nights (game_id, team_id, minutes, goals, tie, max_wins, scorers, operator_id)
    values (p_game, g.team_id, coalesce(r.minutes, 10), coalesce(r.goals, 2), coalesce(r.tie, 'both'),
            coalesce(r.max_wins, 0), coalesce(r.scorers, 'managers'), public.active_uid());

  for v_side, v_n in select t.value, t.ordinality from jsonb_array_elements(p_sides) with ordinality t loop
    if char_length(btrim(coalesce(v_side->>'name', ''))) not between 1 and 20
       or coalesce(v_side->>'color', '') !~ '^#[0-9a-f]{6}$'
       or jsonb_typeof(v_side->'players') is distinct from 'array' then
      raise exception 'invalid' using errcode = '22023';
    end if;
    insert into public.game_sides (game_id, side, name, color)
      values (p_game, v_n, btrim(v_side->>'name'), v_side->>'color');
    for v_player in select t.value from jsonb_array_elements(v_side->'players') t loop
      v_user := (v_player->>'user_id')::uuid;
      v_guest := (v_player->>'guest_id')::uuid;
      if num_nonnulls(v_user, v_guest) <> 1
         or not exists (select 1 from public.game_queue_full(p_game) q where q.wait = 0
                         and (q.user_id = v_user or q.guest_id = v_guest))
         or exists (select 1 from public.game_side_players k where k.game_id = p_game
                     and (k.user_id = v_user or k.guest_id = v_guest)) then
        raise exception 'invalid_player' using errcode = '22023';
      end if;
      insert into public.game_side_players (game_id, side, user_id, guest_id, keeper)
        values (p_game, v_n, v_user, v_guest, coalesce((v_player->>'keeper')::boolean, false));
    end loop;
  end loop;
end $$;
revoke execute on function public.start_night(uuid, jsonb, text) from public, anon;
grant execute on function public.start_night(uuid, jsonb, text) to authenticated;

create function public.take_board(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games := public.night_lock(p_game);
  n public.game_nights;
begin
  select * into n from public.game_nights x where x.game_id = p_game;
  if n.game_id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not public.night_can_score(p_game, g.team_id, n.scorers) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.game_nights set operator_id = public.active_uid(), operator_since = clock_timestamp()
   where game_id = p_game and operator_id is distinct from public.active_uid();
end $$;
revoke execute on function public.take_board(uuid) from public, anon;
grant execute on function public.take_board(uuid) to authenticated;

-- Até 100 toques por vez, na ordem em que foram dados. Repetido conta uma vez.
-- Depois de encerrada, quem administra ainda corrige gols; partida nova não começa.
-- Devolve {"done":[ids gravados], "rejected":[{"id","why"}], "state":night_state}. why: operator, time, ended,
-- open_match, player, invalid. Só o operador atual manda; quem deixou de ser ainda entrega o que tocou antes da troca.
create function public.night_apply(p_game uuid, p_events jsonb) returns jsonb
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
    if v_kind = 'void' then
      select e.match_id into v_match from public.night_events e where e.game_id = p_game and e.id::text = v_ref;
    end if;

    if v_id is null or v_at is null or coalesce(v_kind, '') not in ('start', 'pause', 'resume', 'goal', 'void', 'end', 'swap')
       or (v_kind in ('start', 'pause', 'resume', 'goal', 'end') and v_match is null)
       or (v_kind = 'void' and v_ref is null)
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
    elsif n.operator_id is distinct from public.active_uid() and not public.is_admin() and v_at >= n.operator_since then
      v_why := 'operator';
    elsif n.ended_at is not null and v_at > n.ended_at and not public.is_admin()
          and (v_kind in ('start', 'swap') or not public.is_team_manager(g.team_id)) then
      v_why := 'ended';
    elsif v_kind = 'start' and exists (select 1 from public.game_matches m
                                        where m.game_id = p_game and m.id <> v_match and m.ended_at is null) then
      v_why := 'open_match';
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
    insert into public.night_events (game_id, id, match_id, kind, side, other, ref, reason, at, by_user)
      values (p_game, v_id, v_match, v_kind, v_side, v_other, v_ref, v->>'reason', v_at, public.active_uid());
    if v_match is not null then perform public.night_recompute(p_game, v_match); end if;
    v_done := v_done || to_jsonb(v_id);
  end loop;

  return jsonb_build_object('done', v_done, 'rejected', v_rejected, 'state', public.night_state(p_game));
end $$;
revoke execute on function public.night_apply(uuid, jsonb) from public, anon;
grant execute on function public.night_apply(uuid, jsonb) to authenticated;

-- Encerra a noite (e a partida que estiver aberta). Só quem administra e o admin.
create function public.end_night(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games := public.night_lock(p_game);
  v_match uuid;
begin
  if not (public.is_team_manager(g.team_id) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.game_nights n where n.game_id = p_game) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select m.id into v_match from public.game_matches m where m.game_id = p_game and m.ended_at is null;
  if v_match is not null then
    insert into public.night_events (game_id, id, match_id, kind, reason, at, by_user)
      values (p_game, gen_random_uuid(), v_match, 'end', 'manual', clock_timestamp(), public.active_uid());
    perform public.night_recompute(p_game, v_match);
  end if;
  update public.game_nights set ended_at = coalesce(ended_at, clock_timestamp()) where game_id = p_game;
end $$;
revoke execute on function public.end_night(uuid) from public, anon;
grant execute on function public.end_night(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
