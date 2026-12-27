-- F-sports: temporada (fase 17). Conquistas, pausa de quem está machucado e os números da retrospectiva.
-- Aplicar colando no SQL Editor do Supabase, depois de 20270119000000_jogo_vira_em_4_horas.sql. Não cole duas vezes.
--
-- Seis conquistas, calculadas do que já existe (presença, partidas, convites e convidados):
--   seguidos  = 5 jogos seguidos do time;           primeiro = primeiro a confirmar num jogo;
--   fechou    = pegou a última vaga de linha;       paredao  = 5 partidas no gol sem levar gol;
--   trouxe    = trouxe gente nova (convite aceito ou convidado que jogou);
--   cinquenta = 50 jogos.
-- Só conta jogo não cancelado que começou há mais de 48 horas (até lá quem administra ainda marca falta). Falta não conta.
-- Semana sem jogo não quebra a sequência; jogo perdido durante a pausa também não.
-- Ganhou, não perde: a linha em badge_awards é gravada na primeira leitura (ou antes de a pessoa sair do time) e nunca é
-- apagada por falta marcada, mudança de formação, saída ou fim do time. Nenhuma contagem é gravada.
-- Ninguém grava nem lê as tabelas direto. Nada aqui lê falta, desistência ou dinheiro de outra pessoa.

begin;

do $$
begin
  if to_regprocedure('public.game_queue_full(uuid)') is null or to_regclass('public.game_marks') is null
     or to_regprocedure('public.cancel_team_game_series(uuid)') is null then
    raise exception 'Aplique primeiro as migrations anteriores (até 20270119000000). Nada foi alterado.';
  end if;
  if to_regclass('public.badge_awards') is not null then
    raise exception 'Este arquivo já foi aplicado. Não cole de novo. Nada foi alterado.';
  end if;
end $$;

-- ───────── 1. Tabelas e coluna ─────────
-- Sem chave estrangeira para teams: a conquista fica mesmo se o time acabar.
create table public.badge_awards (
  user_id   uuid not null references public.profiles on delete cascade,
  team_id   uuid not null,
  badge     text not null check (badge in ('seguidos', 'primeiro', 'fechou', 'paredao', 'trouxe', 'cinquenta')),
  earned_at timestamptz not null,
  primary key (user_id, team_id, badge)
);
create index badge_awards_team on public.badge_awards (team_id);

-- A pausa é da pessoa (vale em todos os times) e não guarda motivo. ends nulo = pausa ligada.
create table public.member_breaks (
  id      bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  starts  date not null,
  ends    date,
  check (ends is null or ends >= starts)
);
create unique index member_breaks_open on public.member_breaks (user_id) where ends is null;
create index member_breaks_user on public.member_breaks (user_id, starts);

alter table public.badge_awards enable row level security;
alter table public.member_breaks enable row level security;
create policy "conta bloqueada" on public.badge_awards as restrictive for all to authenticated
  using ((select not public.is_blocked()));
create policy "conta bloqueada" on public.member_breaks as restrictive for all to authenticated
  using ((select not public.is_blocked()));
revoke all on public.badge_awards, public.member_breaks from anon, authenticated;

-- Quem convidou, daqui para a frente. Sem chave estrangeira de propósito: uma segunda ligação de team_members com
-- profiles deixaria ambíguas as consultas do app que pedem profiles junto do elenco.
alter table public.team_members add column invited_by uuid;

-- O mesmo accept_invite de 20261217100000_admin.sql, gravando também quem criou o link.
create or replace function public.accept_invite(invite uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.active_uid();
  t uuid;
  who uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select team_id, created_by into t, who from public.team_invites where token = invite and expires_at > now();
  if t is null then raise exception 'invalid_invite'; end if;
  -- Trava o time antes do elenco, como todo o resto. Sem isto, entrar e escalar a mesma pessoa podiam se travar (40P01).
  perform 1 from public.teams where id = t for update;
  if not found then raise exception 'invalid_invite'; end if;
  insert into public.team_members (team_id, user_id, invited_by) values (t, me, nullif(who, me)) on conflict do nothing;
  return t;
end $$;

-- ───────── 2. A conta ─────────
-- Para cada pessoa do elenco e cada conquista: quando ganhou (nulo = ainda não) e quanto já tem.
create function public.badge_progress(p_team uuid)
returns table (user_id uuid, badge text, earned_at timestamptz, progress int)
language sql stable security definer set search_path = '' as $$
  with m as (
    select t.user_id from public.team_members t where t.team_id = p_team
  ), gs as (
    select g.id, g.starts_at, (g.starts_at at time zone 'America/Sao_Paulo')::date as day
      from public.team_games g
     where g.team_id = p_team and g.status <> 'cancelled' and g.starts_at + interval '48 hours' <= now()
  ), q as (
    select gs.id as game_id, x.user_id, x.guest_id, x.answer, x.place
      from gs cross join lateral public.game_queue_full(gs.id) x
     where x.wait = 0
       and not exists (select 1 from public.game_marks k where k.game_id = gs.id and k.no_show
                          and (k.user_id = x.user_id or k.guest_id = x.guest_id))
  ), played as (
    select q.user_id, q.game_id, gs.starts_at from q join gs on gs.id = q.game_id where q.user_id is not null
  ), walk as (
    -- Os jogos que contam para a sequência de cada um: todos, menos os perdidos durante a pausa.
    select m.user_id, gs.id, gs.starts_at, (p.game_id is not null) as got
      from m cross join gs
      left join played p on p.user_id = m.user_id and p.game_id = gs.id
     where p.game_id is not null or not exists (
           select 1 from public.member_breaks b
            where b.user_id = m.user_id and gs.day >= b.starts and (b.ends is null or gs.day <= b.ends))
  ), islands as (
    select w.*, row_number() over (partition by w.user_id order by w.starts_at, w.id)
              - row_number() over (partition by w.user_id, w.got order by w.starts_at, w.id) as island
      from walk w
  ), runs as (
    select i.user_id, i.island, i.starts_at,
           row_number() over (partition by i.user_id, i.island order by i.starts_at, i.id) as n
      from islands i where i.got
  ), now_run as (
    select distinct on (i.user_id) i.user_id, i.got, i.island
      from islands i order by i.user_id, i.starts_at desc, i.id desc
  ), total as (
    select p.user_id, p.starts_at, row_number() over (partition by p.user_id order by p.starts_at, p.game_id) as n
      from played p
  ), first_in as (
    -- Quem confirmou antes de todos, em jogo com pelo menos 2 pessoas do time em campo, se jogou.
    select f.user_id, gs.starts_at
      from gs
     cross join lateral (select a.user_id from public.team_game_players a
                          where a.game_id = gs.id and a.answer <> 'out' order by a.queue limit 1) f
     where exists (select 1 from played p where p.game_id = gs.id and p.user_id = f.user_id)
       and (select count(*) from played p where p.game_id = gs.id) >= 2
  ), closed_it as (
    select q.user_id, gs.starts_at
      from gs cross join lateral public.game_spots(gs.id) s
      join q on q.game_id = gs.id and q.answer = 'line' and q.place = s.line
     where q.user_id is not null
  ), sheets as (
    select s.who as user_id, s.started_at,
           row_number() over (partition by s.who order by s.started_at, s.id) as n
      from (select m2.keeper_a as who, m2.started_at, m2.id, m2.score_b as against
              from public.game_matches m2 join gs on gs.id = m2.game_id where m2.ended_at is not null
            union all
            select m2.keeper_b, m2.started_at, m2.id, m2.score_a
              from public.game_matches m2 join gs on gs.id = m2.game_id where m2.ended_at is not null) s
     where s.who is not null and s.against = 0
  ), brought as (
    select t.invited_by as user_id, t.joined_at as at
      from public.team_members t where t.team_id = p_team and t.invited_by is not null
    union all
    select g.added_by, gs.starts_at
      from q join gs on gs.id = q.game_id
      join public.team_game_guests g on g.id = q.guest_id
     where g.added_by is not null
  ), got as (
    select r.user_id, 'seguidos'::text as badge, min(r.starts_at) as at from runs r where r.n = 5 group by r.user_id
    union all
    select t.user_id, 'cinquenta', t.starts_at from total t where t.n = 50
    union all
    select f.user_id, 'primeiro', min(f.starts_at) from first_in f group by f.user_id
    union all
    select c.user_id, 'fechou', min(c.starts_at) from closed_it c group by c.user_id
    union all
    select s.user_id, 'paredao', s.started_at from sheets s where s.n = 5
    union all
    select b.user_id, 'trouxe', min(b.at) from brought b group by b.user_id
  ), have as (
    select n.user_id, 'seguidos'::text as badge,
           case when n.got then (select count(*) from runs r where r.user_id = n.user_id and r.island = n.island) else 0 end as v
      from now_run n
    union all
    select t.user_id, 'cinquenta', count(*) from total t group by t.user_id
    union all
    select s.user_id, 'paredao', count(*) from sheets s group by s.user_id
  )
  select m.user_id, b.badge, g.at,
         least(b.target, coalesce(h.v, case when g.at is null then 0 else b.target end))::int
    from m
   cross join (values ('seguidos', 5), ('primeiro', 1), ('fechou', 1), ('paredao', 5), ('trouxe', 1), ('cinquenta', 50))
              b(badge, target)
    left join got g on g.user_id = m.user_id and g.badge = b.badge
    left join have h on h.user_id = m.user_id and h.badge = b.badge;
$$;
revoke execute on function public.badge_progress(uuid) from public, anon, authenticated;

-- Grava o que o time já ganhou e devolve a conta. Sempre na mesma ordem, para duas leituras juntas não se travarem.
create function public.settle_badges(p_team uuid)
returns table (user_id uuid, badge text, earned_at timestamptz, progress int)
language sql security definer set search_path = '' as $$
  with p as materialized (select * from public.badge_progress(p_team)),
  i as (
    insert into public.badge_awards (user_id, team_id, badge, earned_at)
    select p.user_id, p_team, p.badge, p.earned_at from p
     where p.earned_at is not null and exists (select 1 from public.profiles f where f.id = p.user_id)
     order by p.user_id, p.badge
    on conflict do nothing
  )
  select * from p;
$$;
revoke execute on function public.settle_badges(uuid) from public, anon, authenticated;

-- Sair do time apaga a presença antiga: grava antes o que já foi ganho.
create function public.settle_badges_before_leave() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Apagar o time inteiro (cascata): os jogos vão junto, não há o que contar.
  if exists (select 1 from public.teams t where t.id = old.team_id) then
    perform public.settle_badges(old.team_id);
  end if;
  return old;
end $$;
revoke execute on function public.settle_badges_before_leave() from public, anon, authenticated;
create trigger settle_badges_before_leave before delete on public.team_members
  for each row execute function public.settle_badges_before_leave();

-- ───────── 3. Leituras ─────────
-- As seis, com a data de quem já ganhou (em qualquer time) e o maior avanço entre os times atuais. A própria pessoa e o admin.
create function public.player_badges(p_user uuid)
returns table (badge text, earned_at timestamptz, progress int, target int)
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb := '[]';
  t uuid;
begin
  if not coalesce(p_user = public.active_uid() or public.is_admin(), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  for t in select m.team_id from public.team_members m where m.user_id = p_user order by m.team_id loop
    v := v || coalesce((select jsonb_agg(jsonb_build_object('b', s.badge, 'p', s.progress))
                          from public.settle_badges(t) s where s.user_id = p_user), '[]');
  end loop;
  return query
  select b.badge,
         (select min(a.earned_at) from public.badge_awards a where a.user_id = p_user and a.badge = b.badge),
         coalesce((select max((e ->> 'p')::int) from jsonb_array_elements(v) e where e ->> 'b' = b.badge), 0),
         b.target
    from (values (1, 'seguidos', 5), (2, 'primeiro', 1), (3, 'fechou', 1), (4, 'paredao', 5), (5, 'trouxe', 1),
                 (6, 'cinquenta', 50)) b(ord, badge, target)
   order by b.ord;
end $$;
revoke execute on function public.player_badges(uuid) from public, anon;
grant execute on function public.player_badges(uuid) to authenticated;

-- As conquistas ganhas no time por quem está no elenco. Elenco e admin.
create function public.team_badges(p_team uuid) returns table (user_id uuid, badge text, earned_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_member(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform public.settle_badges(p_team);
  return query
  select a.user_id, a.badge, a.earned_at from public.badge_awards a
    join public.team_members m on m.team_id = a.team_id and m.user_id = a.user_id
   where a.team_id = p_team order by a.user_id, a.earned_at, a.badge;
end $$;
revoke execute on function public.team_badges(uuid) from public, anon;
grant execute on function public.team_badges(uuid) to authenticated;

-- Os números de quem chama num time, no período. Ninguém lê os de outra pessoa.
create function public.season_recap(p_team uuid, p_from timestamptz, p_to timestamptz)
returns table (games int, goals int, assists int, clean_sheets int, mvps int, badges text[])
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.active_uid();
begin
  if not public.is_team_member(p_team) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform public.settle_badges(p_team);
  perform public.settle_team_mvps(p_team);
  return query
  select (select count(*) from public.team_games g
           where g.team_id = p_team and g.starts_at >= p_from and g.starts_at < p_to
             and public.game_phase(g.status, g.starts_at) = 'past' and g.status <> 'cancelled'
             and exists (select 1 from public.game_queue(g.id) q where q.user_id = me and q.wait = 0)
             and not exists (select 1 from public.game_marks k
                              where k.game_id = g.id and k.user_id = me and k.no_show))::int,
         coalesce(s.goals, 0), coalesce(s.assists, 0), coalesce(s.clean_sheets, 0),
         (select count(*) from public.game_mvp_results r
            join public.team_games g on g.id = r.game_id
            join public.game_mvp_tally y on y.game_id = r.game_id and y.user_id = me
           where r.team_id = p_team and g.starts_at >= p_from and g.starts_at < p_to and y.votes > 0
             and y.votes = (select max(z.votes) from public.game_mvp_tally z where z.game_id = r.game_id))::int,
         array(select a.badge from public.badge_awards a
                where a.team_id = p_team and a.user_id = me and a.earned_at >= p_from and a.earned_at < p_to
                order by a.earned_at, a.badge)
    from (select 1) one
    left join (select x.goals, x.assists, x.clean_sheets
                 from public.team_scorers(p_team, p_from, p_to) x where x.user_id = me) s on true;
end $$;
revoke execute on function public.season_recap(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.season_recap(uuid, timestamptz, timestamptz) to authenticated;

-- Os números do time no período: jogos, gente que jogou, partidas, gols e quem mais apareceu. Elenco e admin.
create function public.team_recap(p_team uuid, p_from timestamptz, p_to timestamptz)
returns table (games int, players int, matches int, goals int, top_name text, top_games int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_team_member(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  with gs as (
    select g.id from public.team_games g
     where g.team_id = p_team and g.starts_at >= p_from and g.starts_at < p_to
       and public.game_phase(g.status, g.starts_at) = 'past' and g.status <> 'cancelled'
  ), played as (
    select q.user_id, q.guest_id, gs.id
      from gs cross join lateral public.game_queue_full(gs.id) q
     where q.wait = 0 and not exists (select 1 from public.game_marks k
                where k.game_id = gs.id and k.no_show and (k.user_id = q.user_id or k.guest_id = q.guest_id))
  ), top as (
    select p.name, count(*)::int as n from played y join public.profiles p on p.id = y.user_id
     group by p.id, p.name order by 2 desc, p.name, p.id limit 1
  ), mt as (
    select count(*)::int as n, coalesce(sum(m.score_a + m.score_b), 0)::int as goals
      from public.game_matches m join gs on gs.id = m.game_id where m.ended_at is not null
  )
  select (select count(*) from gs)::int,
         (select count(distinct y.user_id) from played y)::int,
         mt.n, mt.goals, top.name, top.n
    from mt left join top on true;
end $$;
revoke execute on function public.team_recap(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.team_recap(uuid, timestamptz, timestamptz) to authenticated;

-- ───────── 4. Pausa ─────────
create function public.set_injured(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.active_uid();
  today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_on is null then raise exception 'invalid' using errcode = '22023'; end if;
  if p_on then
    insert into public.member_breaks (user_id, starts) values (me, today) on conflict (user_id) where ends is null do nothing;
  else
    update public.member_breaks b set ends = today where b.user_id = me and b.ends is null;
  end if;
end $$;
revoke execute on function public.set_injured(boolean) from public, anon;
grant execute on function public.set_injured(boolean) to authenticated;

-- Desde quando a própria pessoa está em pausa (nulo = sem pausa).
create function public.my_break() returns date
language sql stable security definer set search_path = '' as $$
  select b.starts from public.member_breaks b where b.user_id = public.active_uid() and b.ends is null;
$$;
revoke execute on function public.my_break() from public, anon;
grant execute on function public.my_break() to authenticated;

commit;

notify pgrst, 'reload schema';
