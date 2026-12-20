-- F-sports: controle de pagamentos do time (fase 9).
-- Aplicar colando no SQL Editor do Supabase, depois de 20261228000000_habilidade_do_grupo.sql. Não cole duas vezes.
--
-- O dono, o administrador do time e o admin do app definem como o time cobra:
--   · por jogo: valor do jogo; depois de cada jogo, marcam quem pagou, jogador por jogador;
--   · mensal: valor (opcional) e dia limite do mês; marcam quem pagou o mês e quem paga por jogo (plano do jogador).
-- Toda marcação é individual. Só funções gravam; o time lê o próprio status, quem administra lê o de todos.
-- Ordem das travas: time, jogo, elenco (como open_team_game).

begin;

do $$
begin
  if to_regprocedure('public.game_queue(uuid)') is null or to_regprocedure('public.is_team_manager(uuid)') is null then
    raise exception 'Aplique primeiro as migrations anteriores (até 20261228000000). Nada foi alterado.';
  end if;
  if to_regclass('public.team_billing') is not null then
    raise exception 'Este arquivo já foi aplicado. Não cole de novo. Nada foi alterado.';
  end if;
end $$;

-- ───────── 1. Tabelas ─────────
-- Sem linha em team_billing = o time não controla pagamentos.
create table public.team_billing (
  team_id     uuid primary key references public.teams on delete cascade,
  mode        text not null check (mode in ('game', 'monthly')),
  due_day     smallint check (due_day between 1 and 28),
  game_cents  int not null default 0 check (game_cents between 0 and 1000000),
  month_cents int not null default 0 check (month_cents between 0 and 10000000),
  updated_at  timestamptz not null default now(),
  check (mode <> 'monthly' or due_day is not null)
);

-- Plano de cada jogador no time mensal. Sem linha = mensalista; 'game' = paga por jogo.
create table public.team_member_billing (
  team_id uuid not null,
  user_id uuid not null,
  plan    text not null check (plan in ('monthly', 'game')),
  primary key (team_id, user_id),
  foreign key (team_id, user_id) references public.team_members (team_id, user_id) on delete cascade
);

-- Existe a linha = pagou aquele mês (month = dia 1).
create table public.monthly_payments (
  team_id   uuid not null,
  user_id   uuid not null,
  month     date not null check (extract(day from month) = 1),
  marked_by uuid references public.profiles on delete set null,
  marked_at timestamptz not null default now(),
  primary key (team_id, user_id, month),
  foreign key (team_id, user_id) references public.team_members (team_id, user_id) on delete cascade
);

-- Existe a linha = pagou aquele jogo.
create table public.game_payments (
  game_id   uuid not null,
  team_id   uuid not null,
  user_id   uuid not null,
  marked_by uuid references public.profiles on delete set null,
  marked_at timestamptz not null default now(),
  primary key (game_id, user_id),
  foreign key (game_id, team_id) references public.team_games (id, team_id) on delete cascade,
  foreign key (team_id, user_id) references public.team_members (team_id, user_id) on delete cascade
);
create index game_payments_member on public.game_payments (team_id, user_id);

-- ───────── 2. RLS: o time lê a regra, cada um lê o seu, quem administra lê todos ─────────
alter table public.team_billing enable row level security;
alter table public.team_member_billing enable row level security;
alter table public.monthly_payments enable row level security;
alter table public.game_payments enable row level security;

create policy "time e admin veem a cobrança" on public.team_billing for select to authenticated
  using (public.is_team_member(team_id) or public.is_admin());
create policy "cada um e quem administra veem o plano" on public.team_member_billing for select to authenticated
  using ((user_id = public.active_uid() and public.is_team_member(team_id)) or public.is_team_manager(team_id) or public.is_admin());
create policy "cada um e quem administra veem a mensalidade" on public.monthly_payments for select to authenticated
  using ((user_id = public.active_uid() and public.is_team_member(team_id)) or public.is_team_manager(team_id) or public.is_admin());
create policy "cada um e quem administra veem o pagamento do jogo" on public.game_payments for select to authenticated
  using ((user_id = public.active_uid() and public.is_team_member(team_id)) or public.is_team_manager(team_id) or public.is_admin());

create policy "conta bloqueada" on public.team_billing as restrictive for all to authenticated
  using ((select not public.is_blocked()));
create policy "conta bloqueada" on public.team_member_billing as restrictive for all to authenticated
  using ((select not public.is_blocked()));
create policy "conta bloqueada" on public.monthly_payments as restrictive for all to authenticated
  using ((select not public.is_blocked()));
create policy "conta bloqueada" on public.game_payments as restrictive for all to authenticated
  using ((select not public.is_blocked()));

revoke all on public.team_billing, public.team_member_billing, public.monthly_payments, public.game_payments
  from anon, authenticated;
grant select on public.team_billing, public.team_member_billing, public.monthly_payments, public.game_payments
  to authenticated;

-- ───────── 3. Escritas ─────────
-- Como o time cobra. p_mode 'off' desliga (guarda planos e marcações). Valores em centavos.
create function public.set_team_billing(p_team uuid, p_mode text, p_due_day int, p_game_cents int, p_month_cents int)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p_mode = 'off' then
    delete from public.team_billing where team_id = p_team;
    return;
  end if;
  if p_mode is null or p_mode not in ('game', 'monthly')
     or coalesce(p_game_cents, -1) not between 0 and 1000000
     or coalesce(p_month_cents, -1) not between 0 and 10000000
     or (p_mode = 'monthly' and coalesce(p_due_day, 0) not between 1 and 28) then
    raise exception 'invalid' using errcode = '22023';
  end if;
  insert into public.team_billing (team_id, mode, due_day, game_cents, month_cents)
    values (p_team, p_mode, case when p_mode = 'monthly' then p_due_day end, p_game_cents, p_month_cents)
  on conflict (team_id) do update
    set mode = excluded.mode, due_day = excluded.due_day, game_cents = excluded.game_cents,
        month_cents = excluded.month_cents, updated_at = now();
end $$;
revoke execute on function public.set_team_billing(uuid, text, int, int, int) from public, anon;
grant execute on function public.set_team_billing(uuid, text, int, int, int) to authenticated;

-- Plano do jogador no time mensal: mensalista ou por jogo.
create function public.set_member_plan(p_team uuid, p_user uuid, p_plan text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_plan is null or p_plan not in ('monthly', 'game') then
    raise exception 'invalid' using errcode = '22023';
  end if;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.team_members m where m.team_id = p_team and m.user_id = p_user) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into public.team_member_billing (team_id, user_id, plan) values (p_team, p_user, p_plan)
  on conflict (team_id, user_id) do update set plan = excluded.plan;
end $$;
revoke execute on function public.set_member_plan(uuid, uuid, text) from public, anon;
grant execute on function public.set_member_plan(uuid, uuid, text) to authenticated;

-- Marca ou desmarca o pagamento do mês (p_month é normalizado para o dia 1; nunca um mês que ainda não começou).
create function public.set_monthly_paid(p_team uuid, p_user uuid, p_month date, p_paid boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_month date := date_trunc('month', p_month)::date;
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_month is null or p_paid is null or v_month > date_trunc('month', now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'invalid' using errcode = '22023';
  end if;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.team_members m where m.team_id = p_team and m.user_id = p_user) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_paid then
    insert into public.monthly_payments (team_id, user_id, month, marked_by)
      values (p_team, p_user, v_month, public.active_uid())
    on conflict do nothing;
  else
    delete from public.monthly_payments where team_id = p_team and user_id = p_user and month = v_month;
  end if;
end $$;
revoke execute on function public.set_monthly_paid(uuid, uuid, date, boolean) from public, anon;
grant execute on function public.set_monthly_paid(uuid, uuid, date, boolean) to authenticated;

-- Marca ou desmarca o pagamento de um jogo que já começou (PT410 = ainda não começou ou foi cancelado).
create function public.set_game_paid(p_game uuid, p_user uuid, p_paid boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games;
begin
  select * into g from public.team_games x where x.id = p_game;
  if g.id is null or not (public.is_team_manager(g.team_id) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_paid is null then raise exception 'invalid' using errcode = '22023'; end if;
  perform 1 from public.teams where id = g.team_id for update;
  select * into g from public.team_games x where x.id = p_game for share;
  if g.id is null or g.status = 'cancelled' or g.starts_at > now() then
    raise exception 'game_not_past' using errcode = 'PT410';
  end if;
  if not exists (select 1 from public.team_members m where m.team_id = g.team_id and m.user_id = p_user) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_paid then
    insert into public.game_payments (game_id, team_id, user_id, marked_by)
      values (p_game, g.team_id, p_user, public.active_uid())
    on conflict do nothing;
  else
    delete from public.game_payments where game_id = p_game and user_id = p_user;
  end if;
end $$;
revoke execute on function public.set_game_paid(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_game_paid(uuid, uuid, boolean) to authenticated;

-- ───────── 4. Leitura: quem jogou o jogo e quem já pagou ─────────
-- played = tinha vaga confirmada (game_queue, wait = 0); paid = já marcado. Quem administra recebe todos; o jogador, só ele.
create function public.team_game_payments(p_game uuid) returns table (user_id uuid, played boolean, paid boolean)
language sql stable security definer set search_path = '' as $$
  with g as (select x.id, x.team_id from public.team_games x where x.id = p_game),
       q as (select y.user_id from public.game_queue(p_game) y where y.wait = 0),
       p as (select z.user_id from public.game_payments z where z.game_id = p_game),
       u as (select q.user_id from q union select p.user_id from p)
  select u.user_id, u.user_id in (select q.user_id from q), u.user_id in (select p.user_id from p)
    from u cross join g
   where public.is_team_manager(g.team_id) or public.is_admin()
      or (public.is_team_member(g.team_id) and u.user_id = public.active_uid());
$$;
revoke execute on function public.team_game_payments(uuid) from public, anon;
grant execute on function public.team_game_payments(uuid) to authenticated;

commit;

notify pgrst, 'reload schema';
