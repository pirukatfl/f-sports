-- F-sports: regras da pelada (fase 16). Prioridade do mensalista, goleiro isento, desistência tardia, "Cheguei",
-- faltas e a fila de avisos.
-- Aplicar colando no SQL Editor do Supabase, depois de 20270116000000_resenha.sql. Não cole duas vezes.
-- Antes e depois, rode os blocos 0 e 1 de .planning/phases/FS-16-pelada-organizada/16-verify.sql.
--
-- Sem regra ligada, a fila é a de antes. A classe de cada resposta (mensalista ou não) fica gravada na hora em que a
-- pessoa responde e nunca é recalculada: quando o prazo passa, ninguém perde a vaga que já tinha.

begin;

do $$
begin
  if to_regclass('public.game_vibes') is null or to_regclass('public.push_subscriptions') is null then
    raise exception 'Aplique primeiro as migrations anteriores (até 20270116000000_resenha.sql). Nada foi alterado.';
  end if;
  if to_regclass('public.team_rules') is not null then
    raise exception 'Este arquivo já foi aplicado. Não cole de novo. Nada foi alterado.';
  end if;
end $$;

-- ───────── 1. Tabelas e colunas ─────────
-- Sem linha = tudo desligado.
create table public.team_rules (
  team_id        uuid primary key references public.teams on delete cascade,
  priority       boolean not null default false,
  priority_hours smallint not null default 24 check (priority_hours between 1 and 168),
  keeper_free    boolean not null default false,
  late_hours     smallint not null default 0 check (late_hours between 0 and 72),  -- 0 = sem prazo para desistir
  reminders      boolean not null default false,
  updated_at     timestamptz not null default now()
);

alter table public.team_games add column priority_until timestamptz;
alter table public.team_game_players
  add column regular boolean not null default true,
  add column answered_at timestamptz not null default now();
-- Quem já tinha respondido conta como respondido quando o jogo foi aberto.
update public.team_game_players p set
  answered_at = g.created_at,
  regular = not exists (select 1 from public.team_billing b
                          join public.team_member_billing m on m.team_id = b.team_id and m.user_id = p.user_id
                         where b.team_id = p.team_id and b.mode = 'monthly' and m.plan = 'game')
  from public.team_games g where g.id = p.game_id;

-- Chegada, falta e desistência tardia. Sem grant nem policy de leitura: falta não é para o elenco ver.
create table public.game_marks (
  game_id    uuid not null,
  team_id    uuid not null,
  user_id    uuid references public.profiles on delete cascade,
  guest_id   uuid references public.team_game_guests on delete cascade,
  arrived_at timestamptz,
  no_show    boolean not null default false,
  late_out   boolean not null default false,
  foreign key (game_id, team_id) references public.team_games (id, team_id) on delete cascade,
  check (num_nonnulls(user_id, guest_id) = 1),
  unique (game_id, user_id),
  unique (game_id, guest_id)
);
create index game_marks_team on public.game_marks (team_id);

-- Um aviso por pessoa, jogo e tipo. Só o carteiro (service_role) lê.
create table public.push_outbox (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles on delete cascade,
  game_id    uuid not null references public.team_games on delete cascade,
  kind       text not null check (kind in ('lembrete24', 'lembrete3', 'vaga', 'grupo')),
  send_after timestamptz not null,
  claimed_at timestamptz,
  sent_at    timestamptz,
  tries      smallint not null default 0,
  unique (user_id, game_id, kind)
);
create index push_outbox_due on public.push_outbox (send_after) where sent_at is null;

-- "Parar de avisar", por time.
create table public.notice_prefs (
  user_id uuid not null references public.profiles on delete cascade,
  team_id uuid not null references public.teams on delete cascade,
  off     boolean not null default true,
  primary key (user_id, team_id)
);

do $$
declare t text;
begin
  foreach t in array array['team_rules', 'game_marks', 'push_outbox', 'notice_prefs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "conta bloqueada" on public.%I as restrictive for all to authenticated using ((select not public.is_blocked()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
create policy "time e admin veem as regras" on public.team_rules for select to authenticated
  using (public.is_team_member(team_id) or public.is_admin());
create policy "cada um vê os seus avisos" on public.notice_prefs for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.team_rules, public.notice_prefs to authenticated;

-- ───────── 2. Gatilhos ─────────
-- O prazo da prioridade é do jogo: gravado ao abrir, ao virar a semana e quando o horário muda.
create function public.team_games_priority() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.starts_at is distinct from old.starts_at then
    new.priority_until := (select new.starts_at - make_interval(hours => r.priority_hours)
                             from public.team_rules r where r.team_id = new.team_id and r.priority);
  end if;
  return new;
end $$;
revoke execute on function public.team_games_priority() from public, anon, authenticated;
create trigger team_games_priority before insert or update of starts_at on public.team_games
  for each row execute function public.team_games_priority();

-- A classe de quem responde: no time mensal, quem paga por jogo é avulso; nos outros, todo o elenco é da casa.
create function public.team_game_players_class() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.regular := not exists (select 1 from public.team_billing b
                               join public.team_member_billing m on m.team_id = b.team_id and m.user_id = new.user_id
                              where b.team_id = new.team_id and b.mode = 'monthly' and m.plan = 'game');
  new.answered_at := clock_timestamp();
  return new;
end $$;
revoke execute on function public.team_game_players_class() from public, anon, authenticated;
create trigger team_game_players_class before insert or update of answer on public.team_game_players
  for each row execute function public.team_game_players_class();

create function public.team_games_reset_marks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'cancelled' or new.starts_at is distinct from old.starts_at then
    delete from public.game_marks where game_id = new.id;
    delete from public.push_outbox where game_id = new.id;
  end if;
  return null;
end $$;
revoke execute on function public.team_games_reset_marks() from public, anon, authenticated;
create trigger team_games_reset_marks after update of status, starts_at on public.team_games
  for each row execute function public.team_games_reset_marks();

-- ───────── 3. A fila ─────────
-- Jogo sem prazo: só a ordem de chegada, como antes. Com prazo: primeiro quem é da casa e respondeu a tempo; até o
-- prazo, os outros ficam na espera mesmo havendo vaga; depois, ocupam o que sobrou. Convidado é sempre "outro".
create or replace function public.game_queue_full(p_game uuid)
returns table (user_id uuid, guest_id uuid, answer text, place int, wait int)
language sql stable security definer set search_path = '' as $$
  with s as (select x.line, x.goal from public.game_spots(p_game) x),
       g as (select x.priority_until as until from public.team_games x where x.id = p_game),
       a as (select p.user_id, null::uuid as guest_id, p.queue, p.answer,
                    case when g.until is null or (p.regular and p.answered_at < g.until) then 0 else 1 end as tier
               from public.team_game_players p cross join g where p.game_id = p_game and p.answer <> 'out'
             union all
             select null, q.id, q.queue, q.answer, case when g.until is null then 0 else 1 end
               from public.team_game_guests q cross join g where q.game_id = p_game),
       l as (select a.user_id, a.guest_id, a.queue, a.tier,
                    case when s.goal = 0 then 'line' else a.answer end as list, s.line, s.goal
               from a cross join s),
       r as (select l.*, row_number() over (partition by l.list order by l.tier, l.queue)::int as place,
                    row_number() over (partition by l.list, l.tier order by l.queue)::int as in_tier
               from l)
  select r.user_id, r.guest_id, r.list, r.place,
         case when r.tier = 1 and now() < g.until
              then greatest(r.in_tier, r.place - case when r.list = 'goal' then r.goal else r.line end)
              else greatest(0, r.place - case when r.list = 'goal' then r.goal else r.line end) end
    from r cross join g;
$$;
revoke execute on function public.game_queue_full(uuid) from public, anon, authenticated;

-- 22h às 8h de Brasília não se manda nada: passa para as 8h.
create function public.notice_send_at(p_now timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
  with l as (select p_now at time zone 'America/Sao_Paulo' as t)
  select case when l.t::time >= '22:00' then (l.t::date + 1 + time '08:00') at time zone 'America/Sao_Paulo'
              when l.t::time < '08:00' then (l.t::date + time '08:00') at time zone 'America/Sao_Paulo'
              else p_now end
    from l;
$$;
revoke execute on function public.notice_send_at(timestamptz) from public, anon, authenticated;

-- Quem subiu da espera (menos quem fez a mudança, que já está vendo a tela).
create function public.notify_promoted(p_game uuid, p_users uuid[]) returns void
language sql security definer set search_path = '' as $$
  insert into public.push_outbox (user_id, game_id, kind, send_after)
  select u.id, g.id, 'vaga', public.notice_send_at(now())
    from public.team_games g cross join unnest(p_users) u(id)
   where g.id = p_game and g.status = 'open' and public.notice_send_at(now()) < g.starts_at
     and u.id is distinct from auth.uid()
     and not exists (select 1 from public.notice_prefs n where n.user_id = u.id and n.team_id = g.team_id and n.off)
  on conflict (user_id, game_id, kind) do update set send_after = excluded.send_after, sent_at = null,
    claimed_at = null, tries = 0;
$$;
revoke execute on function public.notify_promoted(uuid, uuid[]) from public, anon, authenticated;

-- ───────── 4. Presença, convidado que sai e quem sobe da espera ─────────
create or replace function public.set_game_presence(p_game uuid, p_user uuid, p_answer text)
returns table (wait int, promoted uuid[])
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games;
  v_manager boolean;
  v_phase text;
  v_goal int;
  v_old text;
  v_in uuid[];
  v_up uuid[];
  v_late int;
begin
  -- A trava da linha do jogo põe as confirmações em fila: a ordem gravada é a ordem de chegada.
  select * into g from public.team_games where id = p_game for update;
  v_manager := public.is_team_manager(g.team_id) or public.is_admin();
  if g.id is null or not (v_manager or (p_user = auth.uid() and public.is_team_member(g.team_id))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_phase := public.game_phase(g.status, g.starts_at);
  if v_phase not in ('open', 'started') then raise exception 'game_over' using errcode = 'PT410'; end if;
  if v_phase = 'started' and not v_manager then raise exception 'game_started' using errcode = 'PT423'; end if;
  perform public.settle_game_mvp(p_game);
  select s.goal into v_goal from public.game_spots(p_game) s;
  if p_answer not in ('line', 'goal', 'out') or (p_answer = 'goal' and v_goal = 0) then
    raise exception 'invalid_answer' using errcode = '22023';
  end if;
  if not exists (select 1 from public.team_members m where m.team_id = g.team_id and m.user_id = p_user) then
    raise exception 'not_member' using errcode = 'P0002';
  end if;

  v_in := array(select q.user_id from public.game_queue(p_game) q where q.wait = 0);
  select p.answer into v_old from public.team_game_players p where p.game_id = p_game and p.user_id = p_user;
  if v_old = 'goal' and v_goal = 0 then v_old := 'line'; end if;
  if p_answer is null then
    delete from public.team_game_players p where p.game_id = p_game and p.user_id = p_user;
  elsif v_old is null then
    insert into public.team_game_players (game_id, team_id, user_id, answer) values (p_game, g.team_id, p_user, p_answer);
  elsif v_old <> p_answer then
    update public.team_game_players p set answer = p_answer, queue = default
     where p.game_id = p_game and p.user_id = p_user;
  end if;
  -- Desistência tardia: tinha vaga, saiu depois do prazo do time. Voltar a confirmar limpa.
  if p_answer in ('line', 'goal') then
    update public.game_marks k set late_out = false where k.game_id = p_game and k.user_id = p_user;
  else
    select r.late_hours into v_late from public.team_rules r where r.team_id = g.team_id;
    if v_late > 0 and p_user = any (v_in) and now() > g.starts_at - make_interval(hours => v_late) then
      insert into public.game_marks (game_id, team_id, user_id, late_out) values (p_game, g.team_id, p_user, true)
        on conflict (game_id, user_id) do update set late_out = true;
    end if;
  end if;
  v_up := array(select q.user_id from public.game_queue(p_game) q
                 where q.wait = 0 and q.user_id <> p_user and q.user_id <> all (v_in) order by q.place);
  perform public.notify_promoted(p_game, v_up);
  return query
    select (select q.wait from public.game_queue(p_game) q where q.user_id = p_user), v_up;
end $$;

create or replace function public.remove_guest(p_guest uuid) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  v_game uuid;
  v_in uuid[];
  v_up uuid[];
begin
  select x.game_id into v_game from public.team_game_guests x where x.id = p_guest;
  perform public.lock_managed_game(v_game);
  perform public.settle_game_mvp(v_game);
  v_in := array(select q.user_id from public.game_queue(v_game) q where q.wait = 0);
  delete from public.team_game_guests x where x.id = p_guest;
  v_up := public.guest_promoted(v_game, v_in);
  perform public.notify_promoted(v_game, v_up);
  return v_up;
end $$;

create or replace function public.guest_leave(p_token uuid, p_guest uuid, p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games := public.guest_link_game(p_token);
  v_hash text := public.guest_secret_hash(p_secret);
  v_in uuid[];
begin
  select * into g from public.team_games x where x.id = g.id for update;
  if g.id is null or g.status <> 'open' then raise exception 'no_game' using errcode = 'PT410'; end if;
  if public.game_phase(g.status, g.starts_at) <> 'open' then raise exception 'game_started' using errcode = 'PT423'; end if;
  perform public.settle_game_mvp(g.id);
  v_in := array(select q.user_id from public.game_queue(g.id) q where q.wait = 0);
  delete from public.team_game_guests x where x.id = p_guest and x.game_id = g.id and x.secret_hash = v_hash;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public.notify_promoted(g.id, public.guest_promoted(g.id, v_in));
end $$;

-- ───────── 5. Regras, chegada e faltas ─────────
-- Vale para o próximo jogo: o jogo aberto só muda se o horário dele mudar.
create function public.set_team_rules(p_team uuid, p_priority boolean, p_priority_hours int, p_keeper_free boolean,
                                      p_late_hours int, p_reminders boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_priority is null or p_keeper_free is null or p_reminders is null
     or p_priority_hours is null or p_priority_hours not between 1 and 168
     or p_late_hours is null or p_late_hours not between 0 and 72 then
    raise exception 'invalid' using errcode = '22023';
  end if;
  perform 1 from public.teams where id = p_team for update;
  insert into public.team_rules (team_id, priority, priority_hours, keeper_free, late_hours, reminders)
    values (p_team, p_priority, p_priority_hours, p_keeper_free, p_late_hours, p_reminders)
    on conflict (team_id) do update set priority = excluded.priority, priority_hours = excluded.priority_hours,
      keeper_free = excluded.keeper_free, late_hours = excluded.late_hours, reminders = excluded.reminders,
      updated_at = now();
end $$;
revoke execute on function public.set_team_rules(uuid, boolean, int, boolean, int, boolean) from public, anon;
grant execute on function public.set_team_rules(uuid, boolean, int, boolean, int, boolean) to authenticated;

-- p_player: "<uuid>" ou "g:<uuid>"; nulo = eu. O jogador marca a própria chegada (com vaga, de 1 hora antes até o fim
-- do jogo); quem administra e o admin marcam qualquer um, até 48 horas depois.
create function public.set_arrival(p_game uuid, p_player text default null, p_arrived boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.active_uid();
  g public.team_games;
  v_manager boolean;
  v_user uuid;
  v_guest uuid;
begin
  if me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into g from public.team_games x where x.id = p_game for update;
  v_manager := public.is_team_manager(g.team_id) or public.is_admin();
  v_guest := case when p_player like 'g:%' then substr(p_player, 3)::uuid end;
  v_user := case when p_player is null then me when p_player like 'g:%' then null else p_player::uuid end;
  if g.id is null or not (v_manager or (v_user = me and public.is_team_member(g.team_id))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if g.status = 'cancelled' or p_arrived is null or now() < g.starts_at - interval '1 hour'
     or now() > g.starts_at + (case when v_manager then interval '48 hours' else interval '12 hours' end)
     or (not v_manager and g.status <> 'open') then
    raise exception 'closed' using errcode = 'PT410';
  end if;
  if not exists (select 1 from public.game_queue_full(p_game) q
                  where q.wait = 0 and (q.user_id = v_user or q.guest_id = v_guest)) then
    raise exception 'not_playing' using errcode = 'P0002';
  end if;
  if v_user is not null then
    insert into public.game_marks (game_id, team_id, user_id, arrived_at)
      values (p_game, g.team_id, v_user, case when p_arrived then now() end)
      on conflict (game_id, user_id) do update
        set arrived_at = case when p_arrived then coalesce(public.game_marks.arrived_at, now()) end,
            no_show = public.game_marks.no_show and not p_arrived;
  else
    insert into public.game_marks (game_id, team_id, guest_id, arrived_at)
      values (p_game, g.team_id, v_guest, case when p_arrived then now() end)
      on conflict (game_id, guest_id) do update
        set arrived_at = case when p_arrived then coalesce(public.game_marks.arrived_at, now()) end,
            no_show = public.game_marks.no_show and not p_arrived;
  end if;
end $$;
revoke execute on function public.set_arrival(uuid, text, boolean) from public, anon;
grant execute on function public.set_arrival(uuid, text, boolean) to authenticated;

-- Falta: tinha vaga e não apareceu. Só quem administra e o admin, do horário do jogo até 48 horas depois.
create function public.set_no_show(p_game uuid, p_player text, p_no_show boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games;
  v_user uuid;
  v_guest uuid;
begin
  select * into g from public.team_games x where x.id = p_game for update;
  if g.id is null or not (public.is_team_manager(g.team_id) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if g.status = 'cancelled' or p_no_show is null or now() < g.starts_at or now() > g.starts_at + interval '48 hours' then
    raise exception 'closed' using errcode = 'PT410';
  end if;
  v_guest := case when p_player like 'g:%' then substr(p_player, 3)::uuid end;
  v_user := case when p_player like 'g:%' then null else p_player::uuid end;
  if not exists (select 1 from public.game_queue_full(p_game) q
                  where q.wait = 0 and (q.user_id = v_user or q.guest_id = v_guest)) then
    raise exception 'not_playing' using errcode = 'P0002';
  end if;
  if v_user is not null then
    insert into public.game_marks (game_id, team_id, user_id, no_show) values (p_game, g.team_id, v_user, p_no_show)
      on conflict (game_id, user_id) do update set no_show = p_no_show,
        arrived_at = case when p_no_show then null else public.game_marks.arrived_at end;
  else
    insert into public.game_marks (game_id, team_id, guest_id, no_show) values (p_game, g.team_id, v_guest, p_no_show)
      on conflict (game_id, guest_id) do update set no_show = p_no_show,
        arrived_at = case when p_no_show then null else public.game_marks.arrived_at end;
  end if;
end $$;
revoke execute on function public.set_no_show(uuid, text, boolean) from public, anon;
grant execute on function public.set_no_show(uuid, text, boolean) to authenticated;

-- A chegada o elenco vê (é a ordem dos times); falta e desistência, só a própria pessoa e quem administra.
create function public.game_marks_list(p_game uuid)
returns table (player text, arrived_at timestamptz, no_show boolean, late_out boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce(k.user_id::text, 'g:' || k.guest_id::text), k.arrived_at,
         case when m.manager or k.user_id = public.active_uid() then k.no_show else false end,
         case when m.manager or k.user_id = public.active_uid() then k.late_out else false end
    from public.team_games g
    cross join lateral (select public.is_team_manager(g.team_id) or public.is_admin() as manager) m
    join public.game_marks k on k.game_id = g.id
   where g.id = p_game and (public.is_team_member(g.team_id) or public.is_admin())
   order by k.arrived_at nulls last;
$$;
revoke execute on function public.game_marks_list(uuid) from public, anon;
grant execute on function public.game_marks_list(uuid) to authenticated;

-- Faltas e desistências tardias nos últimos 10 jogos que já começaram.
create function public.my_absences(p_team uuid) returns table (no_shows int, late_outs int)
language sql stable security definer set search_path = '' as $$
  with gs as (select g.id from public.team_games g
               where g.team_id = p_team and g.status <> 'cancelled' and g.starts_at <= now()
               order by g.starts_at desc limit 10)
  select (count(*) filter (where k.no_show))::int, (count(*) filter (where k.late_out))::int
    from gs join public.game_marks k on k.game_id = gs.id
   where k.user_id = public.active_uid() and public.is_team_member(p_team);
$$;
revoke execute on function public.my_absences(uuid) from public, anon;
grant execute on function public.my_absences(uuid) to authenticated;

create function public.team_absences(p_team uuid) returns table (user_id uuid, name text, no_shows int, late_outs int)
language sql stable security definer set search_path = '' as $$
  with gs as (select g.id from public.team_games g
               where g.team_id = p_team and g.status <> 'cancelled' and g.starts_at <= now()
               order by g.starts_at desc limit 10)
  select p.id, p.name, (count(*) filter (where k.no_show))::int, (count(*) filter (where k.late_out))::int
    from gs join public.game_marks k on k.game_id = gs.id
    join public.profiles p on p.id = k.user_id
   where (public.is_team_manager(p_team) or public.is_admin()) and (k.no_show or k.late_out)
   group by p.id, p.name
   order by 3 desc, 4 desc, p.name;
$$;
revoke execute on function public.team_absences(uuid) from public, anon;
grant execute on function public.team_absences(uuid) to authenticated;

-- Quem faltou não conta presença. O resto é o de 20270106000000_ranking_de_presenca.sql.
create or replace function public.team_attendance(p_team uuid) returns table (user_id uuid, played int, games int)
language sql stable security definer set search_path = '' as $$
  with gs as (
    select g.id from public.team_games g
     where g.team_id = p_team and g.status <> 'cancelled' and g.starts_at <= now()
     order by g.starts_at desc limit 10)
  select m.user_id,
         (select count(*) from gs x where exists (
            select 1 from public.game_queue(x.id) q where q.user_id = m.user_id and q.wait = 0)
            and not exists (select 1 from public.game_marks k
                             where k.game_id = x.id and k.user_id = m.user_id and k.no_show))::int,
         (select count(*) from gs)::int
    from public.team_members m
   where m.team_id = p_team and (public.is_team_member(p_team) or public.is_admin());
$$;

-- ───────── 6. Goleiro isento ─────────
-- "free" = jogou no gol num time que isenta o goleiro. O tipo de retorno muda: drop + create.
drop function public.team_game_payments(uuid);
create function public.team_game_payments(p_game uuid)
returns table (user_id uuid, played boolean, paid boolean, free boolean)
language sql stable security definer set search_path = '' as $$
  with g as (select x.id, x.team_id from public.team_games x where x.id = p_game),
       q as (select y.user_id, y.answer from public.game_queue(p_game) y where y.wait = 0),
       p as (select z.user_id from public.game_payments z where z.game_id = p_game),
       u as (select q.user_id from q union select p.user_id from p)
  select u.user_id, u.user_id in (select q.user_id from q), u.user_id in (select p.user_id from p),
         coalesce((select r.keeper_free from public.team_rules r where r.team_id = g.team_id), false)
           and exists (select 1 from q where q.user_id = u.user_id and q.answer = 'goal')
    from u cross join g
   where public.is_team_manager(g.team_id) or public.is_admin();
$$;
revoke execute on function public.team_game_payments(uuid) from public, anon;
grant execute on function public.team_game_payments(uuid) to authenticated;

-- ───────── 7. Avisos ─────────
create function public.set_notice_pref(p_team uuid, p_off boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.active_uid();
begin
  if me is null or not public.is_team_member(p_team) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_off then
    insert into public.notice_prefs (user_id, team_id) values (me, p_team) on conflict (user_id, team_id) do update set off = true;
    delete from public.push_outbox o using public.team_games g
     where o.game_id = g.id and g.team_id = p_team and o.user_id = me and o.sent_at is null;
  else
    delete from public.notice_prefs n where n.user_id = me and n.team_id = p_team;
  end if;
end $$;
revoke execute on function public.set_notice_pref(uuid, boolean) from public, anon;
grant execute on function public.set_notice_pref(uuid, boolean) to authenticated;

-- O agendador chama a cada 5 minutos (pela Edge Function): vira os jogos semanais vencidos e põe na fila o que venceu.
create function public.queue_due_notices() returns int
language plpgsql security definer set search_path = '' as $$
declare
  t uuid;
  v_at timestamptz := public.notice_send_at(now());
  v_n int;
  v_total int;
begin
  for t in select x.team_id from (select distinct on (g.team_id) g.team_id, g.weekly, g.status, g.starts_at
                                    from public.team_games g order by g.team_id, g.created_at desc) x
            where x.weekly and public.game_phase(x.status, x.starts_at) = 'past' order by 1
  loop
    perform public.roll_one_team_game(t);
  end loop;

  -- 24 horas antes: quem ainda não respondeu.
  insert into public.push_outbox (user_id, game_id, kind, send_after)
  select m.user_id, g.id, 'lembrete24', v_at
    from public.team_games g
    join public.team_rules r on r.team_id = g.team_id and r.reminders
    join public.team_members m on m.team_id = g.team_id
   where g.status = 'open' and now() >= g.starts_at - interval '24 hours' and now() < g.starts_at - interval '3 hours'
     and v_at < g.starts_at
     and not exists (select 1 from public.team_game_players p where p.game_id = g.id and p.user_id = m.user_id)
     and not exists (select 1 from public.notice_prefs n where n.user_id = m.user_id and n.team_id = g.team_id and n.off)
  on conflict do nothing;
  get diagnostics v_total = row_count;

  -- 24 horas antes: quem administra (e já respondeu) recebe o lembrete de mandar a lista no grupo.
  insert into public.push_outbox (user_id, game_id, kind, send_after)
  select m.user_id, g.id, 'grupo', v_at
    from public.team_games g
    join public.team_rules r on r.team_id = g.team_id and r.reminders
    join public.team_members m on m.team_id = g.team_id and m.role in ('owner', 'manager')
   where g.status = 'open' and now() >= g.starts_at - interval '24 hours' and now() < g.starts_at - interval '3 hours'
     and v_at < g.starts_at
     and exists (select 1 from public.team_game_players p where p.game_id = g.id and p.user_id = m.user_id)
     and not exists (select 1 from public.push_outbox o
                      where o.game_id = g.id and o.user_id = m.user_id and o.kind = 'lembrete24')
     and not exists (select 1 from public.notice_prefs n where n.user_id = m.user_id and n.team_id = g.team_id and n.off)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- 3 horas antes: quem tem vaga.
  insert into public.push_outbox (user_id, game_id, kind, send_after)
  select q.user_id, g.id, 'lembrete3', v_at
    from public.team_games g
    join public.team_rules r on r.team_id = g.team_id and r.reminders
    cross join lateral public.game_queue(g.id) q
   where g.status = 'open' and now() >= g.starts_at - interval '3 hours' and v_at < g.starts_at
     and q.wait = 0
     and not exists (select 1 from public.notice_prefs n where n.user_id = q.user_id and n.team_id = g.team_id and n.off)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- Passou o prazo da prioridade: quem estava esperando e ganhou vaga fica sabendo.
  insert into public.push_outbox (user_id, game_id, kind, send_after)
  select p.user_id, g.id, 'vaga', v_at
    from public.team_games g
    cross join lateral public.game_queue(g.id) q
    join public.team_game_players p on p.game_id = g.id and p.user_id = q.user_id
   where g.status = 'open' and g.priority_until <= now() and g.priority_until > now() - interval '12 hours' and not p.regular
     and v_at < g.starts_at and q.wait = 0
     and p.answered_at < g.priority_until
     and not exists (select 1 from public.notice_prefs n where n.user_id = p.user_id and n.team_id = g.team_id and n.off)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_total + v_n;
end $$;
revoke execute on function public.queue_due_notices() from public, anon, authenticated;
grant execute on function public.queue_due_notices() to service_role;

-- Pega os avisos vencidos, uma linha por aparelho. O que já não vale (respondeu, saiu, jogo começou) é descartado.
-- Duas chamadas juntas não pegam o mesmo aviso. Até 3 tentativas; um aviso preso volta depois de 10 minutos.
create function public.claim_notices(p_limit int default 100)
returns table (id bigint, kind text, team_id uuid, team_name text, starts_at timestamptz, place text, waiting int,
               late_until timestamptz, endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  delete from public.push_outbox o using public.team_games g
   where o.game_id = g.id and o.sent_at is null
     and (g.status <> 'open' or g.starts_at <= now()
          or not exists (select 1 from public.team_members m where m.team_id = g.team_id and m.user_id = o.user_id)
          or exists (select 1 from public.blocked_users b where b.user_id = o.user_id)
          or (o.kind = 'lembrete24' and exists (select 1 from public.team_game_players p
                                                 where p.game_id = g.id and p.user_id = o.user_id))
          or (o.kind in ('lembrete3', 'vaga') and not exists (select 1 from public.game_queue(g.id) q
                                                               where q.user_id = o.user_id and q.wait = 0)));
  return query
  with due as (
    select o.id from public.push_outbox o
     where o.sent_at is null and o.tries < 3 and o.send_after <= now()
       and (o.claimed_at is null or o.claimed_at < now() - interval '10 minutes')
     order by o.send_after, o.id limit greatest(1, least(coalesce(p_limit, 100), 500))
     for update skip locked
  ), taken as (
    update public.push_outbox o set claimed_at = now(), tries = o.tries + 1 from due where o.id = due.id
    returning o.id, o.user_id, o.game_id, o.kind
  )
  select k.id, k.kind, g.team_id, t.name, g.starts_at, g.place,
         (select count(*)::int from public.game_queue_full(g.id) q where q.wait > 0),
         (select g.starts_at - make_interval(hours => r.late_hours) from public.team_rules r
           where r.team_id = g.team_id and r.late_hours > 0),
         s.endpoint, s.p256dh, s.auth
    from taken k
    join public.team_games g on g.id = k.game_id
    join public.teams t on t.id = g.team_id
    left join public.push_subscriptions s on s.user_id = k.user_id;
end $$;
revoke execute on function public.claim_notices(int) from public, anon, authenticated;
grant execute on function public.claim_notices(int) to service_role;

-- p_ok = chegou em algum aparelho, ou a pessoa não tem nenhum. p_gone = aparelhos que o serviço recusou (apagar).
create function public.finish_notice(p_id bigint, p_ok boolean, p_gone text[] default '{}') returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions s where s.endpoint = any (p_gone);
  update public.push_outbox set sent_at = case when p_ok then now() end, claimed_at = null where id = p_id;
$$;
revoke execute on function public.finish_notice(bigint, boolean, text[]) from public, anon, authenticated;
grant execute on function public.finish_notice(bigint, boolean, text[]) to service_role;

notify pgrst, 'reload schema';
commit;
