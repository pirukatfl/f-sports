-- F-sports: jogo e presença. Elenco sem limite; um jogo aberto por time, com vagas, presença e lista de espera.
-- Aplicar colando no SQL Editor do Supabase, DEPOIS que o app sem "Tamanho do time" (mesma entrega) estiver na main.
-- Antes, rode o pré-voo de .planning/phases/FS-04.2-jogo-e-presenca/04.2-verify.sql.
--
-- Ordem (tudo em uma transação):
--   1. elenco sem limite: convite sem trava e fim de max_reserves;
--   2. jogos (um aberto por time) e presenças; só leitura para o time e o admin;
--   3. contas internas: fase do jogo, vagas e fila;
--   4. dono ou admin abrem, editam, cancelam e encerram o jogo;
--   5. presença: o próprio jogador até a hora do jogo; dono e admin até 12 horas depois;
--   6. leituras: resumo do jogo e lista de quem respondeu;
--   7. correções da revisão da 04.1: vagas depois de trocas ao mesmo tempo, formação igual à do esporte e sorteio com formação antiga.

begin;
-- Espera quem estiver trocando um esporte agora; depois disto ninguém troca até o commit.
lock table public.sports in share row exclusive mode;

-- ───────── 1. Elenco sem limite ─────────
-- Mesma assinatura (create or replace mantém os grants): link válido sempre entra.
create or replace function public.accept_invite(invite uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select team_id into t from public.team_invites where token = invite and expires_at > now();
  if t is null then raise exception 'invalid_invite'; end if;
  insert into public.team_members (team_id, user_id) values (t, auth.uid()) on conflict do nothing;
  return t;
end $$;

drop function public.invite_team_status(uuid); -- o convite volta a usar invite_team_name (20261209000000)
drop function public.set_team_reserves(uuid, int);

-- O corpo das funções SQL não conta como dependência: o banco não avisa se sobrar alguma usando o limite.
-- O tipo de retorno muda: drop + create, grants de novo.
drop function public.admin_team(uuid);
create function public.admin_team(p_team uuid)
returns table (id uuid, name text, sport text, owner_id uuid, owner_name text, formation text,
               starters int, members int, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, t.sport, t.owner_id, p.name, t.formation, public.team_starters(t.id),
         (select count(*)::int from public.team_members m where m.team_id = t.id),
         t.created_at
    from public.teams t join public.profiles p on p.id = t.owner_id
   where t.id = p_team and public.is_admin();
$$;
revoke execute on function public.admin_team(uuid) from public, anon;
grant execute on function public.admin_team(uuid) to authenticated;

drop function public.teams_by_sport();
create function public.teams_by_sport()
returns table (sport text, team_id uuid, name text, members int, created_at timestamptz, formation text, starters int)
language sql stable security definer set search_path = '' as $$
  select t.sport, t.id, t.name,
         (select count(*)::int from public.team_members m where m.team_id = t.id),
         t.created_at, t.formation, public.team_starters(t.id)
    from public.teams t
   where public.is_admin()
   order by t.sport, t.created_at;
$$;
revoke execute on function public.teams_by_sport() from public, anon;
grant execute on function public.teams_by_sport() to authenticated;

-- Nada mais usa o limite antigo. Nenhum time fica preso: o valor some junto.
drop function public.team_max_players(uuid);
alter table public.teams drop column max_reserves;

-- ───────── 2. Jogos e presenças ─────────
-- Um jogo fica 'open' até ser cancelado, encerrado ou trocado pelo próximo. Passadas 12 horas do horário ele conta
-- como passado sozinho (game_phase), sem ninguém gravar nada. Jogos passados ficam: dão os locais já usados.
create table public.team_games (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams on delete cascade,
  starts_at   timestamptz not null,
  place       text not null check (char_length(place) between 2 and 60),
  reserves    smallint not null check (reserves between 0 and 30),
  status      text not null default 'open' check (status in ('open', 'closed', 'cancelled')),
  created_by  uuid references public.profiles on delete set null,
  created_at  timestamptz not null default now(),
  unique (id, team_id)
);
create unique index team_games_one_open on public.team_games (team_id) where status = 'open';
create index team_games_team on public.team_games (team_id, created_at desc);

-- line = vai na linha, goal = vai no gol, out = não vai. Sem linha na tabela = não respondeu.
-- queue = ordem de chegada. Quem fica na espera é calculado na leitura, nunca gravado.
create table public.team_game_players (
  game_id  uuid not null,
  team_id  uuid not null,
  user_id  uuid not null,
  answer   text not null check (answer in ('line', 'goal', 'out')),
  queue    bigint generated always as identity,
  primary key (game_id, user_id),
  foreign key (game_id, team_id) references public.team_games (id, team_id) on delete cascade,
  foreign key (team_id, user_id) references public.team_members (team_id, user_id) on delete cascade
);
create index team_game_players_member on public.team_game_players (team_id, user_id);

alter table public.team_games enable row level security;
alter table public.team_game_players enable row level security;
create policy "time e admin veem o jogo" on public.team_games for select to authenticated
  using (public.is_team_member(team_id) or public.is_admin());
create policy "time e admin veem a presença" on public.team_game_players for select to authenticated
  using (public.is_team_member(team_id) or public.is_admin());
revoke all on public.team_games, public.team_game_players from anon, authenticated;
grant select on public.team_games, public.team_game_players to authenticated;

-- ───────── 3. Contas internas ─────────
-- Único lugar das 12 horas: 'open' (antes do horário), 'started', 'cancelled' ou 'past'.
create function public.game_phase(p_status text, p_starts_at timestamptz) returns text
language sql stable set search_path = '' as $$
  select case when p_status = 'closed' or now() >= p_starts_at + interval '12 hours' then 'past'
              when p_status = 'cancelled' then 'cancelled'
              when now() >= p_starts_at then 'started'
              else 'open' end;
$$;
revoke execute on function public.game_phase(text, timestamptz) from public, anon, authenticated;

-- Vagas pela formação de agora: linha dos dois times + reservas; gol: 2 se o esporte tem goleiro.
create function public.game_spots(p_game uuid) returns table (line int, goal int)
language sql stable security definer set search_path = '' as $$
  select 2 * public.formation_sum(coalesce(t.formation, s.formation)) + g.reserves,
         case when s.has_goalkeeper then 2 else 0 end
    from public.team_games g
    join public.teams t on t.id = g.team_id
    join public.sports s on s.key = t.sport
   where g.id = p_game;
$$;
revoke execute on function public.game_spots(uuid) from public, anon, authenticated;

-- Quem vai, por lista: place = colocação na lista; wait = colocação na espera (0 = tem vaga).
-- Esporte sem goleiro: quem respondeu gol conta na lista única, na ordem em que confirmou.
create function public.game_queue(p_game uuid) returns table (user_id uuid, answer text, place int, wait int)
language sql stable security definer set search_path = '' as $$
  select q.user_id, q.list, q.place, greatest(0, q.place - case when q.list = 'goal' then q.goal else q.line end)
    from (select a.*, row_number() over (partition by a.list order by a.queue)::int as place
            from (select p.user_id, p.queue, s.line, s.goal, case when s.goal = 0 then 'line' else p.answer end as list
                    from public.team_game_players p cross join public.game_spots(p_game) s
                   where p.game_id = p_game and p.answer <> 'out') a) q;
$$;
revoke execute on function public.game_queue(uuid) from public, anon, authenticated;

-- ───────── 4. Dono ou admin: abrir, editar, cancelar e encerrar ─────────
-- p_local = data e hora no relógio de Brasília, sem fuso.
-- PT409 = já há jogo aberto, ou que começou há menos de 12 horas. Nunca fecha o jogo atual por conta própria.
create function public.open_team_game(p_team uuid, p_local timestamp, p_place text, p_reserves int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_at timestamptz := p_local at time zone 'America/Sao_Paulo';
  v_id uuid;
begin
  if not (public.is_team_owner(p_team) or public.is_admin()) then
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
  insert into public.team_games (team_id, starts_at, place, reserves, created_by)
    values (p_team, v_at, btrim(p_place), p_reserves, auth.uid())
    returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.open_team_game(uuid, timestamp, text, int) from public, anon;
grant execute on function public.open_team_game(uuid, timestamp, text, int) to authenticated;

-- Trava o jogo e confere quem pode mexer. PT410 = cancelado, encerrado ou passado.
create function public.lock_managed_game(p_game uuid) returns public.team_games
language plpgsql security definer set search_path = '' as $$
declare g public.team_games;
begin
  select * into g from public.team_games where id = p_game for update;
  if g.id is null or not (public.is_team_owner(g.team_id) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if public.game_phase(g.status, g.starts_at) not in ('open', 'started') then
    raise exception 'game_over' using errcode = 'PT410';
  end if;
  return g;
end $$;
revoke execute on function public.lock_managed_game(uuid) from public, anon, authenticated;

-- Ninguém é apagado ao diminuir as reservas: os últimos passam a contar como espera.
create function public.update_team_game(p_game uuid, p_local timestamp, p_place text, p_reserves int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_at timestamptz := p_local at time zone 'America/Sao_Paulo';
  g public.team_games := public.lock_managed_game(p_game);
begin
  -- O horário que já estava vale mesmo depois do começo: dá para corrigir o local ou as reservas.
  if v_at is null or (v_at <> g.starts_at and (v_at <= now() or v_at > now() + interval '1 year')) then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  update public.team_games set starts_at = v_at, place = btrim(p_place), reserves = p_reserves where id = p_game;
end $$;
revoke execute on function public.update_team_game(uuid, timestamp, text, int) from public, anon;
grant execute on function public.update_team_game(uuid, timestamp, text, int) to authenticated;

-- Cancelar: o time vê o aviso e a lista é apagada. Encerrar: o jogo vira passado.
create function public.cancel_team_game(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lock_managed_game(p_game);
  update public.team_games set status = 'cancelled' where id = p_game;
  delete from public.team_game_players where game_id = p_game;
end $$;
revoke execute on function public.cancel_team_game(uuid) from public, anon;
grant execute on function public.cancel_team_game(uuid) to authenticated;

create function public.close_team_game(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lock_managed_game(p_game);
  update public.team_games set status = 'closed' where id = p_game;
end $$;
revoke execute on function public.close_team_game(uuid) from public, anon;
grant execute on function public.close_team_game(uuid) to authenticated;

-- ───────── 5. Presença ─────────
-- O próprio jogador até a hora do jogo (depois: PT423); dono e admin marcam qualquer um do time até 12 horas depois.
-- p_answer null tira a resposta. Trocar de resposta vai para o fim da fila; repetir a mesma não perde o lugar.
-- wait = colocação na espera (0 = tem vaga, null = não vai); promoted = quem subiu da espera por causa disto.
create function public.set_game_presence(p_game uuid, p_user uuid, p_answer text)
returns table (wait int, promoted uuid[])
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games;
  v_manager boolean;
  v_phase text;
  v_goal int;
  v_old text;
  v_in uuid[];
begin
  -- A trava da linha do jogo põe as confirmações em fila: a ordem gravada é a ordem de chegada.
  select * into g from public.team_games where id = p_game for update;
  v_manager := public.is_team_owner(g.team_id) or public.is_admin();
  if g.id is null or not (v_manager or (p_user = auth.uid() and public.is_team_member(g.team_id))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_phase := public.game_phase(g.status, g.starts_at);
  if v_phase not in ('open', 'started') then raise exception 'game_over' using errcode = 'PT410'; end if;
  if v_phase = 'started' and not v_manager then raise exception 'game_started' using errcode = 'PT423'; end if;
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
  return query
    select (select q.wait from public.game_queue(p_game) q where q.user_id = p_user),
           array(select q.user_id from public.game_queue(p_game) q
                  where q.wait = 0 and q.user_id <> p_user and q.user_id <> all (v_in) order by q.place);
end $$;
revoke execute on function public.set_game_presence(uuid, uuid, text) from public, anon;
grant execute on function public.set_game_presence(uuid, uuid, text) to authenticated;

-- ───────── 6. Leituras ─────────
-- Último jogo do time com fase, vagas, confirmados (só quem tem vaga) e a resposta de quem chama.
-- Sem p_team: um por time de quem chama ("Seus times"). Com p_team: membro ou admin.
create function public.team_game_summary(p_team uuid default null)
returns table (team_id uuid, game_id uuid, starts_at timestamptz, place text, reserves int, phase text,
               line_spots int, goal_spots int, line_in int, goal_in int, my_answer text, my_wait int)
language sql stable security definer set search_path = '' as $$
  select g.team_id, g.id, g.starts_at, g.place, g.reserves::int, public.game_phase(g.status, g.starts_at), s.line, s.goal,
         (select count(*)::int from public.game_queue(g.id) q where q.answer = 'line' and q.wait = 0),
         (select count(*)::int from public.game_queue(g.id) q where q.answer = 'goal' and q.wait = 0),
         coalesce(me.answer, (select p.answer from public.team_game_players p
                               where p.game_id = g.id and p.user_id = auth.uid())),
         me.wait
    from (select m.team_id from public.team_members m
           where m.user_id = auth.uid() and (p_team is null or m.team_id = p_team)
          union
          select p_team where p_team is not null and public.is_admin()) mine
   cross join lateral (select x.* from public.team_games x where x.team_id = mine.team_id
                        order by (x.status = 'open') desc, x.created_at desc limit 1) g
   cross join lateral public.game_spots(g.id) s
    left join lateral (select q.answer, q.wait from public.game_queue(g.id) q where q.user_id = auth.uid()) me on true;
$$;
revoke execute on function public.team_game_summary(uuid) from public, anon;
grant execute on function public.team_game_summary(uuid) to authenticated;

-- Quem respondeu: com vaga (wait 0), na espera (wait 1, 2…) e quem não vai (answer out, place e wait null).
create function public.team_game_list(p_game uuid)
returns table (user_id uuid, answer text, place int, wait int)
language sql stable security definer set search_path = '' as $$
  select p.user_id, coalesce(q.answer, p.answer), q.place, q.wait
    from public.team_games g
    join public.team_game_players p on p.game_id = g.id
    left join public.game_queue(p_game) q on q.user_id = p.user_id
   where g.id = p_game and (public.is_team_member(g.team_id) or public.is_admin())
   order by coalesce(q.answer, p.answer), p.queue;
$$;
revoke execute on function public.team_game_list(uuid) from public, anon;
grant execute on function public.team_game_list(uuid) to authenticated;

-- ───────── 7. Correções da revisão da 04.1 ─────────
-- Ordem das travas, igual em todo caminho: primeiro o esporte, depois o time.

-- WR-04: o time lê a formação do esporte só depois de travar a linha dele. Se o admin estiver trocando o esporte,
-- quem chega depois espera e refaz as vagas com o valor já gravado.
create or replace function public.on_team_lineup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.sports s where s.key = new.sport for share;
  perform public.sync_team_slots(new.id);
  return null;
end $$;

-- WR-06: time com formação própria igual à nova do esporte volta a seguir o esporte.
create or replace function public.on_sport_team_slots() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.teams t set formation = null where t.sport = new.key and t.formation = new.formation;
  perform public.sync_team_slots(t.id) from public.teams t where t.sport = new.key;
  return null;
end $$;

-- Mesma assinatura. Trava o esporte ANTES do time: na ordem inversa, dono e admin poderiam travar um ao outro.
create or replace function public.set_team_formation(p_team uuid, p_formation text) returns int
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_owner(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.sports s where s.key = (select t.sport from public.teams t where t.id = p_team) for share;
  update public.teams t
     set formation = case when nullif(btrim(p_formation), '') is null
                            or btrim(p_formation) = (select s.formation from public.sports s where s.key = t.sport)
                          then null else btrim(p_formation) end
   where t.id = p_team;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  return public.team_starters(p_team);
end $$;

-- Conserto de quem já ficou errado: formação igual à do esporte vira null e as vagas são refeitas.
update public.teams t set formation = null from public.sports s where s.key = t.sport and t.formation = s.formation;
select public.sync_team_slots(t.id) from public.teams t;

-- WR-01: p_formation e p_goalkeeper = com que o sorteio foi feito. Diferente do que o time usa agora: PT409.
-- Sem eles (app antigo), vale a regra de antes. Uma assinatura só: com duas, o PostgREST não saberia qual chamar.
drop function public.save_team_draw(uuid, text, jsonb);
create function public.save_team_draw(p_team uuid, p_mode text, p_picks jsonb,
                                      p_formation text default null, p_goalkeeper boolean default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_formation text;
  v_gk boolean;
  n int;
begin
  if not (public.is_team_owner(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p_picks) is distinct from 'array'
     or jsonb_array_length(p_picks) = 0 or jsonb_array_length(p_picks) > 100 then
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
  n := public.formation_sum(v_formation) + case when v_gk then 1 else 0 end;
  if exists (select 1 from jsonb_array_elements(p_picks) x
              where (x->>'slot')::int > n
                 or (p_mode = 'melhores' and (x->>'side')::int = 2))
     or not exists (select 1 from jsonb_array_elements(p_picks) x where (x->>'side')::int = 1) then
    raise exception 'invalid_draw' using errcode = '22023';
  end if;
  delete from public.team_draws where team_id = p_team;
  insert into public.team_draws (team_id, mode, formation, has_goalkeeper, created_by)
    values (p_team, p_mode, v_formation, v_gk, auth.uid());
  insert into public.team_draw_players (team_id, user_id, side, slot)
    select p_team, (x->>'user_id')::uuid, (x->>'side')::smallint, (x->>'slot')::smallint
      from jsonb_array_elements(p_picks) as x;
end $$;
revoke execute on function public.save_team_draw(uuid, text, jsonb, text, boolean) from public, anon;
grant execute on function public.save_team_draw(uuid, text, jsonb, text, boolean) to authenticated;

commit;

-- Fora da transação: faz o PostgREST enxergar tabelas, colunas e funções novas na hora.
notify pgrst, 'reload schema';
