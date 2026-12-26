-- F-sports: convidado sem conta (fase 13). Um avulso entra no jogo só com o nome: ocupa vaga, vai para a espera, entra
-- no sorteio e na cobrança. Não avalia, não vota no MVP e não vê o time.
-- Aplicar colando no SQL Editor do Supabase, depois de 20270113000000_bandeira_do_time.sql. Não cole duas vezes.
-- Antes e depois, rode os blocos 0 e 1 de .planning/phases/FS-13-convidado-sem-conta/13-verify.sql.
--
-- As funções guest_game, guest_join, guest_status e guest_leave são abertas a quem não tem conta (como invite_preview).
-- São as únicas novas; cada uma confere o token do link, o jogo aberto e o limite, e nenhuma devolve nome do elenco.
-- Ordem das travas: time, jogo, elenco.

begin;

do $$
begin
  if to_regprocedure('public.set_game_billing_closed(uuid,boolean)') is null
     or to_regprocedure('public.set_team_flag(uuid,text,boolean)') is null then
    raise exception 'Aplique primeiro as migrations anteriores (até 20270113000000). Nada foi alterado.';
  end if;
  if to_regclass('public.team_game_guests') is not null then
    raise exception 'Este arquivo já foi aplicado. Não cole de novo. Nada foi alterado.';
  end if;
end $$;

-- ───────── 1. Tabelas ─────────
-- Um link por time, fixo. Desligado por padrão: aí só quem administra põe convidado.
create table public.team_guest_links (
  team_id    uuid primary key references public.teams on delete cascade,
  token      uuid not null unique default gen_random_uuid(),
  active     boolean not null default false,
  updated_at timestamptz not null default now()
);

-- O convidado vale só para aquele jogo. queue = a mesma sequência da presença: uma fila só, por ordem de chegada.
create table public.team_game_guests (
  id          uuid primary key default gen_random_uuid(),
  game_id     uuid not null,
  team_id     uuid not null,
  name        text not null check (char_length(name) between 2 and 40),
  answer      text not null check (answer in ('line', 'goal')),
  queue       bigint not null,
  level       smallint check (level between 40 and 99),
  added_by    uuid references public.profiles on delete set null,
  secret_hash text,
  paid_at     timestamptz,
  created_at  timestamptz not null default now(),
  foreign key (game_id, team_id) references public.team_games (id, team_id) on delete cascade
);
create index team_game_guests_game on public.team_game_guests (game_id);
create index team_game_guests_team on public.team_game_guests (team_id, created_at);

-- Convidados no sorteio salvo. O nome é copiado aqui porque o elenco não lê a tabela de convidados.
create table public.team_draw_guests (
  team_id  uuid not null references public.team_draws on delete cascade,
  guest_id uuid not null references public.team_game_guests on delete cascade,
  name     text not null,
  side     smallint check (side in (1, 2)),
  slot     smallint check (slot between 1 and 15),
  bench    smallint check (bench in (1, 2)),
  primary key (team_id, guest_id),
  unique (team_id, side, slot),
  check ((side is null) = (slot is null)),
  check (bench is null or side is null)
);

alter table public.team_guest_links enable row level security;
alter table public.team_game_guests enable row level security;
alter table public.team_draw_guests enable row level security;
create policy "conta bloqueada" on public.team_guest_links as restrictive for all to authenticated
  using ((select not public.is_blocked()));
create policy "conta bloqueada" on public.team_game_guests as restrictive for all to authenticated
  using ((select not public.is_blocked()));
create policy "conta bloqueada" on public.team_draw_guests as restrictive for all to authenticated
  using ((select not public.is_blocked()));
create policy "quem administra vê o link" on public.team_guest_links for select to authenticated
  using (public.is_team_manager(team_id) or public.is_admin());
create policy "time e admin veem o sorteio" on public.team_draw_guests for select to authenticated
  using (exists (select 1 from public.team_draws d where d.team_id = team_draw_guests.team_id));
-- Convidados: sem policy de leitura e sem grant. Só as funções abaixo leem e gravam.
revoke all on public.team_guest_links, public.team_game_guests, public.team_draw_guests from anon, authenticated;
grant select on public.team_guest_links, public.team_draw_guests to authenticated;

-- ───────── 2. Uma fila só ─────────
-- Membros e convidados numerados juntos. Conta de vaga usa esta; "quem é a pessoa" usa game_queue.
create function public.game_queue_full(p_game uuid)
returns table (user_id uuid, guest_id uuid, answer text, place int, wait int)
language sql stable security definer set search_path = '' as $$
  with s as (select x.line, x.goal from public.game_spots(p_game) x),
       a as (select p.user_id, null::uuid as guest_id, p.queue, p.answer
               from public.team_game_players p where p.game_id = p_game and p.answer <> 'out'
             union all
             select null, q.id, q.queue, q.answer from public.team_game_guests q where q.game_id = p_game),
       l as (select a.user_id, a.guest_id, a.queue, case when s.goal = 0 then 'line' else a.answer end as list, s.line, s.goal
               from a cross join s),
       r as (select l.*, row_number() over (partition by l.list order by l.queue)::int as place from l)
  select r.user_id, r.guest_id, r.list, r.place,
         greatest(0, r.place - case when r.list = 'goal' then r.goal else r.line end)
    from r;
$$;
revoke execute on function public.game_queue_full(uuid) from public, anon, authenticated;

-- Mesma assinatura (os grants ficam): só membros, com a posição já contando os convidados.
create or replace function public.game_queue(p_game uuid) returns table (user_id uuid, answer text, place int, wait int)
language sql stable security definer set search_path = '' as $$
  select q.user_id, q.answer, q.place, q.wait from public.game_queue_full(p_game) q where q.user_id is not null;
$$;

-- O corpo é o de 20261220000000_jogo_semanal.sql; só line_in e goal_in passam a contar os convidados.
create or replace function public.team_game_summary(p_team uuid default null)
returns table (team_id uuid, game_id uuid, starts_at timestamptz, place text, reserves int, phase text,
               line_spots int, goal_spots int, line_in int, goal_in int, my_answer text, my_wait int, weekly boolean)
language sql stable security definer set search_path = '' as $$
  select g.team_id, g.id, g.starts_at, g.place, g.reserves::int, public.game_phase(g.status, g.starts_at), s.line, s.goal,
         (select count(*)::int from public.game_queue_full(g.id) q where q.answer = 'line' and q.wait = 0),
         (select count(*)::int from public.game_queue_full(g.id) q where q.answer = 'goal' and q.wait = 0),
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

-- ───────── 3. Contas internas dos convidados ─────────
create function public.guest_clean_name(p_name text) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := btrim(regexp_replace(coalesce(p_name, ''), '[[:space:][:cntrl:]]+', ' ', 'g'));
begin
  if char_length(v) not between 2 and 40 then raise exception 'invalid_name' using errcode = '22023'; end if;
  return v;
end $$;
revoke execute on function public.guest_clean_name(text) from public, anon, authenticated;

create function public.guest_secret_hash(p_secret text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if p_secret is null or char_length(p_secret) not between 32 and 200 then
    raise exception 'invalid_secret' using errcode = '22023';
  end if;
  return encode(sha256(convert_to(p_secret, 'UTF8')), 'hex');
end $$;
revoke execute on function public.guest_secret_hash(text) from public, anon, authenticated;

-- Quem chama já travou o jogo e apurou o MVP. PT429 = 10 convidados neste jogo, ou 3 neste aparelho.
create function public.guest_insert(g public.team_games, p_name text, p_answer text, p_level int,
                                    p_by uuid, p_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := public.guest_clean_name(p_name);
  v_id uuid;
begin
  if p_answer is null or p_answer not in ('line', 'goal')
     or (p_answer = 'goal' and (select s.goal from public.game_spots(g.id) s) = 0) then
    raise exception 'invalid_answer' using errcode = '22023';
  end if;
  if (select count(*) from public.team_game_guests x where x.game_id = g.id) >= 10
     or (p_hash is not null
         and (select count(*) from public.team_game_guests x where x.game_id = g.id and x.secret_hash = p_hash) >= 3) then
    raise exception 'guest_limit' using errcode = 'PT429';
  end if;
  insert into public.team_game_guests (game_id, team_id, name, answer, queue, level, added_by, secret_hash)
    values (g.id, g.team_id, v_name, p_answer,
            nextval(pg_get_serial_sequence('public.team_game_players', 'queue')), p_level, p_by, p_hash)
    returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.guest_insert(public.team_games, text, text, int, uuid, text) from public, anon, authenticated;

-- Quem subiu da espera depois de uma mudança nos convidados (só membros).
create function public.guest_promoted(p_game uuid, p_before uuid[]) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array(select q.user_id from public.game_queue(p_game) q
                where q.wait = 0 and q.user_id <> all (p_before) order by q.place);
$$;
revoke execute on function public.guest_promoted(uuid, uuid[]) from public, anon, authenticated;

-- ───────── 4. Quem administra (e o admin) ─────────
create function public.add_guest(p_game uuid, p_name text, p_answer text, p_level int default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare g public.team_games := public.lock_managed_game(p_game);
begin
  perform public.settle_game_mvp(p_game);
  return public.guest_insert(g, p_name, p_answer, p_level, public.active_uid(), null);
end $$;
revoke execute on function public.add_guest(uuid, text, text, int) from public, anon;
grant execute on function public.add_guest(uuid, text, text, int) to authenticated;

-- Trocar de linha para gol (ou o contrário) vai para o fim da fila, como na presença.
create function public.update_guest(p_guest uuid, p_name text, p_answer text, p_level int default null) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  v_game uuid;
  v_name text;
  v_old text;
  v_in uuid[];
begin
  select x.game_id into v_game from public.team_game_guests x where x.id = p_guest;
  perform public.lock_managed_game(v_game); -- sem convidado, v_game é nulo e a resposta é "forbidden"
  select x.answer into v_old from public.team_game_guests x where x.id = p_guest;
  if v_old is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  v_name := public.guest_clean_name(p_name);
  if p_answer is null or p_answer not in ('line', 'goal')
     or (p_answer = 'goal' and (select s.goal from public.game_spots(v_game) s) = 0) then
    raise exception 'invalid_answer' using errcode = '22023';
  end if;
  perform public.settle_game_mvp(v_game);
  v_in := array(select q.user_id from public.game_queue(v_game) q where q.wait = 0);
  update public.team_game_guests x
     set name = v_name, level = p_level, answer = p_answer,
         queue = case when v_old = p_answer then x.queue
                      else nextval(pg_get_serial_sequence('public.team_game_players', 'queue')) end
   where x.id = p_guest;
  update public.team_draw_guests d set name = v_name where d.guest_id = p_guest;
  return public.guest_promoted(v_game, v_in);
end $$;
revoke execute on function public.update_guest(uuid, text, text, int) from public, anon;
grant execute on function public.update_guest(uuid, text, text, int) to authenticated;

create function public.remove_guest(p_guest uuid) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  v_game uuid;
  v_in uuid[];
begin
  select x.game_id into v_game from public.team_game_guests x where x.id = p_guest;
  perform public.lock_managed_game(v_game);
  perform public.settle_game_mvp(v_game);
  v_in := array(select q.user_id from public.game_queue(v_game) q where q.wait = 0);
  delete from public.team_game_guests x where x.id = p_guest;
  return public.guest_promoted(v_game, v_in);
end $$;
revoke execute on function public.remove_guest(uuid) from public, anon;
grant execute on function public.remove_guest(uuid) to authenticated;

-- Mesmas regras de set_game_paid: só jogo que já começou, não cancelado e com a cobrança aberta.
create function public.set_guest_paid(p_guest uuid, p_paid boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games;
begin
  select t.* into g from public.team_games t join public.team_game_guests x on x.game_id = t.id where x.id = p_guest;
  if g.id is null or not (public.is_team_manager(g.team_id) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_paid is null then raise exception 'invalid' using errcode = '22023'; end if;
  perform 1 from public.teams where id = g.team_id for update;
  select * into g from public.team_games t where t.id = g.id for share;
  if g.id is null or g.status = 'cancelled' or g.starts_at > now() then
    raise exception 'game_not_past' using errcode = 'PT410';
  end if;
  if g.billing_closed_at is not null then raise exception 'billing_closed' using errcode = 'PT414'; end if;
  update public.team_game_guests x set paid_at = case when p_paid then coalesce(x.paid_at, now()) end
   where x.id = p_guest;
end $$;
revoke execute on function public.set_guest_paid(uuid, boolean) from public, anon;
grant execute on function public.set_guest_paid(uuid, boolean) to authenticated;

-- Liga, desliga ou troca o link. Devolve o token que vale agora.
create function public.set_guest_link(p_team uuid, p_active boolean, p_rotate boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_token uuid;
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_active is null then raise exception 'invalid' using errcode = '22023'; end if;
  insert into public.team_guest_links as l (team_id, active) values (p_team, p_active)
    on conflict (team_id) do update
      set active = excluded.active, updated_at = now(),
          token = case when p_rotate then gen_random_uuid() else l.token end
    returning l.token into v_token;
  return v_token;
end $$;
revoke execute on function public.set_guest_link(uuid, boolean, boolean) from public, anon;
grant execute on function public.set_guest_link(uuid, boolean, boolean) to authenticated;

-- ───────── 5. Leituras do elenco ─────────
-- Elenco e admin: sem nível e sem pagamento.
create function public.team_game_guests_list(p_game uuid)
returns table (guest_id uuid, name text, answer text, place int, wait int, added_by uuid)
language sql stable security definer set search_path = '' as $$
  select x.id, x.name, q.answer, q.place, q.wait, x.added_by
    from public.team_games g
    join public.team_game_guests x on x.game_id = g.id
    join public.game_queue_full(p_game) q on q.guest_id = x.id
   where g.id = p_game and (public.is_team_member(g.team_id) or public.is_admin())
   order by q.answer, x.queue;
$$;
revoke execute on function public.team_game_guests_list(uuid) from public, anon;
grant execute on function public.team_game_guests_list(uuid) to authenticated;

create function public.team_guest_details(p_game uuid) returns table (guest_id uuid, level int, paid boolean)
language sql stable security definer set search_path = '' as $$
  select x.id, x.level::int, x.paid_at is not null
    from public.team_games g
    join public.team_game_guests x on x.game_id = g.id
   where g.id = p_game and (public.is_team_manager(g.team_id) or public.is_admin());
$$;
revoke execute on function public.team_guest_details(uuid) from public, anon;
grant execute on function public.team_guest_details(uuid) to authenticated;

-- ───────── 6. Virada da semana e prazo dos nomes ─────────
-- A virada de um time, sem perguntar quem chama: usada pela leitura do elenco e pelo link do convidado.
-- O corpo é o de 20261220000000_jogo_semanal.sql.
create function public.roll_one_team_game(p_team uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games;
  v_local timestamp;
begin
  -- Sem trava primeiro: quase sempre não há nada a virar.
  select * into g from public.team_games x where x.team_id = p_team order by x.created_at desc limit 1;
  if g.id is null or not g.weekly or public.game_phase(g.status, g.starts_at) <> 'past' then return false; end if;

  -- Ordem das travas: time, jogo. Duas leituras ao mesmo tempo não criam dois jogos: a segunda relê depois da trava.
  perform 1 from public.teams where id = p_team for update;
  select * into g from public.team_games x where x.team_id = p_team order by x.created_at desc limit 1 for update;
  if g.id is null or not g.weekly or public.game_phase(g.status, g.starts_at) <> 'past' then return false; end if;

  v_local := g.starts_at at time zone 'America/Sao_Paulo';
  loop
    v_local := v_local + interval '7 days';
    exit when v_local at time zone 'America/Sao_Paulo' > now();
  end loop;

  update public.team_games set status = 'closed' where team_id = p_team and status = 'open';
  insert into public.team_games (team_id, starts_at, place, reserves, weekly, created_by)
    values (p_team, v_local at time zone 'America/Sao_Paulo', g.place, g.reserves, true, g.created_by);
  return true;
end $$;
revoke execute on function public.roll_one_team_game(uuid) from public, anon, authenticated;

-- 90 dias depois do jogo o nome do convidado é apagado. A linha fica: tirá-la mudaria a fila do jogo antigo
-- (quem estava na espera passaria a "jogou", na presença e na cobrança).
create or replace function public.roll_team_games(p_team uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  t uuid;
  n int := 0;
begin
  for t in
    select m.team_id from public.team_members m
     where m.user_id = public.active_uid() and (p_team is null or m.team_id = p_team)
    union
    select p_team where p_team is not null and public.is_admin()
    order by 1
  loop
    update public.team_game_guests x set name = 'Convidado', secret_hash = null
     where x.team_id = t and (x.name <> 'Convidado' or x.secret_hash is not null)
       and exists (select 1 from public.team_games g where g.id = x.game_id and g.starts_at < now() - interval '90 days');
    if public.roll_one_team_game(t) then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Cancelar também tira os convidados daquela data. O resto é o de 20261225000000_cancelar_semanal.sql.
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
  delete from public.team_game_guests where game_id = p_game;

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

-- ───────── 7. Link público (abertas a quem não tem conta) ─────────
-- O jogo do link: P0002 = link inválido ou desligado; PT410 = sem jogo aberto. Vira a semana se o jogo já passou.
create function public.guest_link_game(p_token uuid) returns public.team_games
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid;
  g public.team_games;
begin
  if public.is_blocked() then raise exception 'forbidden' using errcode = '42501'; end if;
  select l.team_id into v_team from public.team_guest_links l where l.token = p_token and l.active;
  if v_team is null then raise exception 'invalid_link' using errcode = 'P0002'; end if;
  perform public.roll_one_team_game(v_team);
  select * into g from public.team_games x where x.team_id = v_team
   order by (x.status = 'open') desc, x.created_at desc limit 1;
  if g.id is null or g.status <> 'open' or public.game_phase(g.status, g.starts_at) not in ('open', 'started') then
    raise exception 'no_game' using errcode = 'PT410';
  end if;
  return g;
end $$;
revoke execute on function public.guest_link_game(uuid) from public, anon, authenticated;

-- Só time, esporte, data, local, vagas e espera. Nunca nomes, fotos, notas, Pix nem dinheiro.
create function public.guest_game(p_token uuid)
returns table (team_name text, sport_label text, starts_at timestamptz, place text, has_goal boolean,
               line_spots int, line_in int, goal_spots int, goal_in int, waiting int)
language plpgsql security definer set search_path = '' as $$
declare g public.team_games := public.guest_link_game(p_token);
begin
  return query
    select t.name, s.label, g.starts_at, g.place, s.has_goalkeeper,
           sp.line, (count(*) filter (where q.answer = 'line' and q.wait = 0))::int,
           sp.goal, (count(*) filter (where q.answer = 'goal' and q.wait = 0))::int,
           (count(*) filter (where q.wait > 0))::int
      from public.teams t
      join public.sports s on s.key = t.sport
     cross join public.game_spots(g.id) sp
      left join public.game_queue_full(g.id) q on true
     where t.id = g.team_id
     group by t.name, s.label, s.has_goalkeeper, sp.line, sp.goal;
end $$;
revoke execute on function public.guest_game(uuid) from public;
grant execute on function public.guest_game(uuid) to anon, authenticated;

-- p_secret = segredo do aparelho (só o hash é guardado). PT423 = o jogo já começou.
create function public.guest_join(p_token uuid, p_name text, p_answer text, p_secret text)
returns table (guest_id uuid, wait int)
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games := public.guest_link_game(p_token);
  v_hash text := public.guest_secret_hash(p_secret);
  v_id uuid;
begin
  -- A trava do jogo põe as entradas em fila: os limites e a ordem de chegada são contados sem corrida.
  select * into g from public.team_games x where x.id = g.id for update;
  if g.id is null or g.status <> 'open' then raise exception 'no_game' using errcode = 'PT410'; end if;
  if public.game_phase(g.status, g.starts_at) <> 'open' then raise exception 'game_started' using errcode = 'PT423'; end if;
  perform public.settle_game_mvp(g.id);
  v_id := public.guest_insert(g, p_name, p_answer, null, null, v_hash);
  return query select v_id, q.wait from public.game_queue_full(g.id) q where q.guest_id = v_id;
end $$;
revoke execute on function public.guest_join(uuid, text, text, text) from public;
grant execute on function public.guest_join(uuid, text, text, text) to anon, authenticated;

-- Os convidados que este aparelho pôs no jogo atual.
create function public.guest_status(p_token uuid, p_secret text)
returns table (guest_id uuid, name text, answer text, wait int)
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games := public.guest_link_game(p_token);
  v_hash text := public.guest_secret_hash(p_secret);
begin
  return query
    select x.id, x.name, q.answer, q.wait
      from public.team_game_guests x
      join public.game_queue_full(g.id) q on q.guest_id = x.id
     where x.game_id = g.id and x.secret_hash = v_hash
     order by x.queue;
end $$;
revoke execute on function public.guest_status(uuid, text) from public;
grant execute on function public.guest_status(uuid, text) to anon, authenticated;

create function public.guest_leave(p_token uuid, p_guest uuid, p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games := public.guest_link_game(p_token);
  v_hash text := public.guest_secret_hash(p_secret);
begin
  select * into g from public.team_games x where x.id = g.id for update;
  if g.id is null or g.status <> 'open' then raise exception 'no_game' using errcode = 'PT410'; end if;
  if public.game_phase(g.status, g.starts_at) <> 'open' then raise exception 'game_started' using errcode = 'PT423'; end if;
  perform public.settle_game_mvp(g.id);
  delete from public.team_game_guests x where x.id = p_guest and x.game_id = g.id and x.secret_hash = v_hash;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end $$;
revoke execute on function public.guest_leave(uuid, uuid, text) from public;
grant execute on function public.guest_leave(uuid, uuid, text) to anon, authenticated;

-- Para quem abre o link com a conta já conectada: o id do time só sai se a pessoa é do elenco.
create function public.guest_team(p_token uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select l.team_id from public.team_guest_links l
   where l.token = p_token and public.is_team_member(l.team_id);
$$;
revoke execute on function public.guest_team(uuid) from public, anon;
grant execute on function public.guest_team(uuid) to authenticated;

-- ───────── 8. Sorteio com convidados ─────────
-- O corpo é o de 20261231400000_sorteio_reservas_por_time.sql, com p_guests. A assinatura muda: apaga a antiga.
-- O app publicado hoje chama sem p_guests e continua funcionando.
drop function public.save_team_draw(uuid, text, jsonb, text, boolean, uuid, text);
create function public.save_team_draw(p_team uuid, p_mode text, p_picks jsonb,
                                      p_formation text default null, p_goalkeeper boolean default null,
                                      p_game uuid default null, p_presence text default null,
                                      p_guests jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_formation text;
  v_gk boolean;
  n int;
  g public.team_games;
  v_guests jsonb := coalesce(p_guests, '[]'::jsonb);
  v_all jsonb;
  v_count int;
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p_picks) is distinct from 'array' or jsonb_typeof(v_guests) <> 'array' then
    raise exception 'invalid_draw' using errcode = '22023';
  end if;
  v_all := p_picks || v_guests;
  if jsonb_array_length(v_all) = 0 or jsonb_array_length(v_all) > 100
     or (jsonb_array_length(v_guests) > 0 and p_game is null) then
    raise exception 'invalid_draw' using errcode = '22023';
  end if;
  -- Trava o esporte e o time: a formação comparada é a que vale até o sorteio ser gravado.
  perform 1 from public.sports s where s.key = (select t.sport from public.teams t where t.id = p_team) for share;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  select coalesce(t.formation, s.formation), s.has_goalkeeper into v_formation, v_gk
    from public.teams t join public.sports s on s.key = t.sport where t.id = p_team;
  if p_formation <> v_formation or p_goalkeeper <> v_gk then
    raise exception 'stale_draw' using errcode = 'PT409';
  end if;
  if p_game is not null then
    -- Trava o jogo: quem confirmar agora espera o sorteio ser gravado.
    select * into g from public.team_games where id = p_game and team_id = p_team for update;
    if g.id is null or public.game_phase(g.status, g.starts_at) not in ('open', 'started')
       or p_presence is distinct from (
            select coalesce(string_agg(x.token, ',' order by x.token collate "C"), '')
              from (select coalesce(q.user_id::text, 'g:' || q.guest_id)
                             || case when q.answer = 'goal' then ':g' else ':l' end as token
                      from public.game_queue_full(p_game) q where q.wait = 0) x) then
      raise exception 'stale_presence' using errcode = 'PT412';
    end if;
  end if;
  n := public.formation_sum(v_formation) + case when v_gk then 1 else 0 end;
  if exists (select 1 from jsonb_array_elements(v_all) x
              where (x->>'slot')::int > n
                 or (p_mode = 'melhores' and (x->>'side')::int = 2))
     or not exists (select 1 from jsonb_array_elements(v_all) x where (x->>'side')::int = 1)
     or exists (select 1 from jsonb_array_elements(v_all) x where x->>'side' is not null
                 group by x->>'side', x->>'slot' having count(*) > 1) then
    raise exception 'invalid_draw' using errcode = '22023';
  end if;
  -- Trava o elenco antes do sorteio antigo: quem sai do time trava a própria linha e só depois a do sorteio (era 40P01).
  perform 1 from public.team_members where team_id = p_team order by user_id for key share;
  delete from public.team_draws where team_id = p_team;
  insert into public.team_draws (team_id, mode, formation, has_goalkeeper, created_by)
    values (p_team, p_mode, v_formation, v_gk, auth.uid());
  insert into public.team_draw_players (team_id, user_id, side, slot, bench)
    select p_team, (x->>'user_id')::uuid, (x->>'side')::smallint, (x->>'slot')::smallint,
           case when x->>'side' is null then (x->>'bench')::smallint end
      from jsonb_array_elements(p_picks) as x;
  insert into public.team_draw_guests (team_id, guest_id, name, side, slot, bench)
    select p_team, gu.id, gu.name, (x->>'side')::smallint, (x->>'slot')::smallint,
           case when x->>'side' is null then (x->>'bench')::smallint end
      from jsonb_array_elements(v_guests) as x
      join public.team_game_guests gu on gu.id = (x->>'guest_id')::uuid and gu.game_id = p_game;
  get diagnostics v_count = row_count;
  if v_count <> jsonb_array_length(v_guests) then raise exception 'invalid_draw' using errcode = '22023'; end if;
end $$;
revoke execute on function public.save_team_draw(uuid, text, jsonb, text, boolean, uuid, text, jsonb) from public, anon;
grant execute on function public.save_team_draw(uuid, text, jsonb, text, boolean, uuid, text, jsonb) to authenticated;

commit;

notify pgrst, 'reload schema';
