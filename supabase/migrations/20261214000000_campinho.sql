-- F-sports: campinho interativo e sorteio. Formação e vagas por time, tamanho do time (reservas),
-- convite que respeita o limite, último sorteio salvo e leitura/ajuste pelo admin.
-- Aplicar colando no SQL Editor do Supabase. Antes, rode o pré-voo de
-- .planning/phases/FS-04.1-campinho-interativo-e-sorteio/04.1-verify.sql.
--
-- Ordem (tudo em uma transação):
--   1. time ganha formação própria (null = segue o esporte) e reservas (null = sem limite);
--   2. vagas por time (team_slots), sincronizadas por gatilho; a vaga do jogador passa a apontar para elas;
--   3. troca de slot lê as vagas do time; sugestão de posição só quando o time segue o esporte;
--   4. dono ou admin trocam formação e reservas por função;
--   5. convite recusa time cheio; status do convite para a tela;
--   6. último sorteio salvo (só leitura para o time; grava por função);
--   7. admin: lê elenco e sorteio pela RLS, time e médias por função; lista de times com formação e limite.

begin;

-- ───────── 1. Time: formação própria e reservas ─────────
alter table public.teams
  add column formation    text check (formation ~ '^[1-6](-[1-6]){0,4}$'),
  add column max_reserves smallint check (max_reserves between 0 and 30);

-- Titulares do time: linhas do time (ou do esporte) + goleiro do esporte.
create function public.team_starters(p_team uuid) returns int
language sql stable security definer set search_path = '' as $$
  select public.formation_sum(coalesce(t.formation, s.formation)) + case when s.has_goalkeeper then 1 else 0 end
    from public.teams t join public.sports s on s.key = t.sport
   where t.id = p_team;
$$;
-- Só uso interno (funções definer e gatilhos); o app faz a mesma conta em TypeScript.
revoke execute on function public.team_starters(uuid) from public, anon, authenticated;

-- Total aceito = titulares + reservas; null = sem limite.
create function public.team_max_players(p_team uuid) returns int
language sql stable security definer set search_path = '' as $$
  select public.team_starters(t.id) + t.max_reserves from public.teams t where t.id = p_team;
$$;
revoke execute on function public.team_max_players(uuid) from public, anon, authenticated;

-- ───────── 2. Vagas por time ─────────
-- Só os gatilhos abaixo gravam aqui (definer); ninguém tem insert/update/delete.
create table public.team_slots (
  team_id  uuid not null references public.teams on delete cascade,
  slot     smallint not null check (slot between 1 and 15),
  primary key (team_id, slot)
);

create function public.sync_team_slots(p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  n := public.team_starters(p_team);
  delete from public.team_slots where team_id = p_team and slot > n;
  insert into public.team_slots (team_id, slot)
    select p_team, g from generate_series(1, n) as g
  on conflict do nothing;
end $$;
revoke execute on function public.sync_team_slots(uuid) from public, anon, authenticated;

-- Vagas dos times que já existem, antes da FK nova.
select public.sync_team_slots(id) from public.teams;

create function public.on_team_lineup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.sync_team_slots(new.id);
  return null;
end $$;
revoke execute on function public.on_team_lineup() from public, anon, authenticated;
create trigger on_team_slots after insert or update of formation on public.teams
  for each row execute function public.on_team_lineup();

-- Esporte mudou formação ou goleiro: refaz as vagas de todos os times dele.
create function public.on_sport_team_slots() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.sync_team_slots(t.id) from public.teams t where t.sport = new.key;
  return null;
end $$;
revoke execute on function public.on_sport_team_slots() from public, anon, authenticated;
create trigger on_sport_team_slots after update of formation, has_goalkeeper on public.sports
  for each row execute function public.on_sport_team_slots();

-- A vaga do jogador passa a ser do time: some a vaga, ele vai para o banco.
alter table public.team_members
  drop constraint team_members_slot_fkey,
  add constraint team_members_team_slot_fkey
    foreign key (team_id, slot) references public.team_slots (team_id, slot) on delete set null (slot);

alter table public.team_slots enable row level security;
create policy "membros e admin veem as vagas" on public.team_slots for select to authenticated
  using (public.is_team_member(team_id) or public.is_admin());
revoke all on public.team_slots from anon, authenticated;
grant select on public.team_slots to authenticated;

-- ───────── 3. Sugestão e troca de slot ─────────
-- Sugestão da vaga: só quando o time segue a formação do esporte (UI-SPEC) e a posição está ativa.
create function public.team_slot_position(p_team uuid, p_slot int) returns text
language sql stable set search_path = '' as $$
  select ss.position
    from public.teams t
    join public.sport_slots ss on ss.sport = t.sport and ss.slot = p_slot
    join public.positions p on p.sport = ss.sport and p.key = ss.position and p.active
   where t.id = p_team and t.formation is null;
$$;
revoke execute on function public.team_slot_position(uuid, int) from public, anon;
grant execute on function public.team_slot_position(uuid, int) to authenticated;

-- Mesma assinatura (create or replace mantém os grants).
create or replace function public.set_lineup_slot(p_team uuid, p_user uuid, p_slot int) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  old_slot smallint;
  other uuid;
begin
  if not public.is_team_owner(p_team) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_slot is not null and not exists (
       select 1 from public.team_slots where team_id = p_team and slot = p_slot) then
    raise exception 'invalid_slot' using errcode = '22023';
  end if;

  select slot into old_slot from public.team_members
   where team_id = p_team and user_id = p_user for update;
  if not found then
    raise exception 'not_member' using errcode = 'P0002';
  end if;
  if old_slot is not distinct from p_slot then return; end if;

  if p_slot is not null then
    select user_id into other from public.team_members
     where team_id = p_team and slot = p_slot for update;
  end if;

  -- Estaciona o selecionado no banco (null não colide no unique), depois troca.
  update public.team_members set slot = null where team_id = p_team and user_id = p_user;
  if other is not null then
    update public.team_members m
       set slot = old_slot,
           position = case when old_slot is null then m.position
                           else coalesce(m.position, public.team_slot_position(p_team, old_slot)) end
     where m.team_id = p_team and m.user_id = other;
  end if;
  if p_slot is not null then
    update public.team_members m
       set slot = p_slot,
           position = coalesce(m.position, public.team_slot_position(p_team, p_slot))
     where m.team_id = p_team and m.user_id = p_user;
  end if;
end $$;

-- ───────── 4. Dono ou admin: formação e reservas ─────────
-- Igual à do esporte (ou vazia) = volta a seguir o esporte. Devolve os titulares do time.
create function public.set_team_formation(p_team uuid, p_formation text) returns int
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_owner(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.teams t
     set formation = case when nullif(btrim(p_formation), '') is null
                            or btrim(p_formation) = (select s.formation from public.sports s where s.key = t.sport)
                          then null else btrim(p_formation) end
   where t.id = p_team;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  return public.team_starters(p_team);
end $$;
revoke execute on function public.set_team_formation(uuid, text) from public, anon;
grant execute on function public.set_team_formation(uuid, text) to authenticated;

-- null = sem limite. Ninguém sai do time por causa do limite (UI-SPEC).
create function public.set_team_reserves(p_team uuid, p_reserves int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_owner(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.teams set max_reserves = p_reserves where id = p_team;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end $$;
revoke execute on function public.set_team_reserves(uuid, int) from public, anon;
grant execute on function public.set_team_reserves(uuid, int) to authenticated;

-- ───────── 5. Convite respeita o limite ─────────
-- Mesma assinatura. Quem já é membro passa direto; o time é travado para dois aceites não passarem do limite.
create or replace function public.accept_invite(invite uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  t uuid;
  cap int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select team_id into t from public.team_invites where token = invite and expires_at > now();
  if t is null then raise exception 'invalid_invite'; end if;
  perform 1 from public.teams where id = t for update;
  -- Depois da trava: um toque duplo do mesmo usuário não vira "time cheio".
  if exists (select 1 from public.team_members where team_id = t and user_id = auth.uid()) then
    return t;
  end if;
  cap := public.team_max_players(t);
  if cap is not null and (select count(*) from public.team_members where team_id = t) >= cap then
    raise exception 'team_full' using errcode = 'PT409';
  end if;
  insert into public.team_members (team_id, user_id) values (t, auth.uid()) on conflict do nothing;
  return t;
end $$;

-- Nome, limite e "cheio" do time do convite (quem já é membro nunca vê cheio).
create function public.invite_team_status(invite uuid)
returns table (name text, max_players int, full boolean)
language sql stable security definer set search_path = '' as $$
  select tm.name, public.team_max_players(tm.id),
         public.team_max_players(tm.id) is not null
           and not exists (select 1 from public.team_members m where m.team_id = tm.id and m.user_id = auth.uid())
           and (select count(*) from public.team_members m where m.team_id = tm.id) >= public.team_max_players(tm.id)
    from public.team_invites i join public.teams tm on tm.id = i.team_id
   where i.token = invite and i.expires_at > now() and auth.uid() is not null;
$$;
revoke execute on function public.invite_team_status(uuid) from public, anon;
grant execute on function public.invite_team_status(uuid) to authenticated;

-- ───────── 6. Último sorteio ─────────
-- Guarda a formação e o goleiro do dia: o desenho do sorteio não muda se a formação mudar depois.
create table public.team_draws (
  team_id         uuid primary key references public.teams on delete cascade,
  mode            text not null check (mode in ('equilibrado', 'melhores', 'aleatorio')),
  formation       text not null check (formation ~ '^[1-6](-[1-6]){0,4}$'),
  has_goalkeeper  boolean not null,
  created_by      uuid references public.profiles on delete set null,
  created_at      timestamptz not null default now()
);
-- side 1 = Time A, 2 = Time B, null = De fora (sem vaga). Quem sai do time some do sorteio.
create table public.team_draw_players (
  team_id  uuid not null references public.team_draws on delete cascade,
  user_id  uuid not null,
  side     smallint check (side in (1, 2)),
  slot     smallint check (slot between 1 and 15),
  primary key (team_id, user_id),
  unique (team_id, side, slot),
  check ((side is null) = (slot is null)),
  foreign key (team_id, user_id) references public.team_members (team_id, user_id) on delete cascade
);

alter table public.team_draws enable row level security;
alter table public.team_draw_players enable row level security;
create policy "time e admin veem o sorteio" on public.team_draws for select to authenticated
  using (public.is_team_member(team_id) or public.is_admin());
create policy "time e admin veem o sorteio" on public.team_draw_players for select to authenticated
  using (public.is_team_member(team_id) or public.is_admin());
revoke all on public.team_draws, public.team_draw_players from anon, authenticated;
grant select on public.team_draws, public.team_draw_players to authenticated;

-- Grava o sorteio inteiro (troca o anterior). p_picks = [{"user_id": uuid, "side": 1|2|null, "slot": n|null}].
create function public.save_team_draw(p_team uuid, p_mode text, p_picks jsonb) returns void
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
  -- Trava o time: dono e admin salvando juntos não colidem na chave.
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  select coalesce(t.formation, s.formation), s.has_goalkeeper into v_formation, v_gk
    from public.teams t join public.sports s on s.key = t.sport where t.id = p_team;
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
revoke execute on function public.save_team_draw(uuid, text, jsonb) from public, anon;
grant execute on function public.save_team_draw(uuid, text, jsonb) to authenticated;

create function public.clear_team_draw(p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_owner(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.team_draws where team_id = p_team;
end $$;
revoke execute on function public.clear_team_draw(uuid) from public, anon;
grant execute on function public.clear_team_draw(uuid) to authenticated;

-- ───────── 7. Admin ─────────
-- Elenco de qualquer time (todas as leituras do app em team_members filtram por time ou usuário).
-- Não há policy de admin em teams: as listas "Seus times" leem teams sem filtro e confiam na RLS.
create policy "admin vê elenco" on public.team_members for select to authenticated using (public.is_admin());

create function public.admin_team(p_team uuid)
returns table (id uuid, name text, sport text, owner_id uuid, owner_name text, formation text,
               max_reserves smallint, starters int, max_players int, members int, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, t.sport, t.owner_id, p.name, t.formation, t.max_reserves,
         public.team_starters(t.id), public.team_max_players(t.id),
         (select count(*)::int from public.team_members m where m.team_id = t.id),
         t.created_at
    from public.teams t join public.profiles p on p.id = t.owner_id
   where t.id = p_team and public.is_admin();
$$;
revoke execute on function public.admin_team(uuid) from public, anon;
grant execute on function public.admin_team(uuid) to authenticated;

-- Médias por habilidade de um time para o sorteio do admin (só agregados, como team_skill_stats).
create function public.admin_team_skill_stats(p_team uuid)
returns table (user_id uuid, skill text, avg_score numeric, votes int)
language sql stable security definer set search_path = '' as $$
  select r.rated_id, r.skill, avg(r.score), count(*)::int
    from public.peer_ratings r
   where r.team_id = p_team and public.is_admin()
   group by r.rated_id, r.skill;
$$;
revoke execute on function public.admin_team_skill_stats(uuid) from public, anon;
grant execute on function public.admin_team_skill_stats(uuid) to authenticated;

-- Lista do painel com formação e limite (o tipo de retorno muda: drop + create, grants de novo).
drop function public.teams_by_sport();
create function public.teams_by_sport()
returns table (sport text, team_id uuid, name text, members int, created_at timestamptz,
               formation text, starters int, max_players int)
language sql stable security definer set search_path = '' as $$
  select t.sport, t.id, t.name,
         (select count(*)::int from public.team_members m where m.team_id = t.id),
         t.created_at, t.formation, public.team_starters(t.id), public.team_max_players(t.id)
    from public.teams t
   where public.is_admin()
   order by t.sport, t.created_at;
$$;
revoke execute on function public.teams_by_sport() from public, anon;
grant execute on function public.teams_by_sport() to authenticated;

-- "Diminuir titulares" do esporte: só contam os times que seguem a formação do esporte.
create or replace function public.sport_teams_over(p_sport text, p_starters int) returns int
language sql stable security definer set search_path = '' as $$
  select count(distinct m.team_id)::int
    from public.team_members m join public.teams t on t.id = m.team_id
   where public.is_admin() and m.sport = p_sport and t.formation is null and m.slot > p_starters;
$$;

commit;

-- Fora da transação: faz o PostgREST enxergar tabelas, colunas e funções novas na hora.
notify pgrst, 'reload schema';
