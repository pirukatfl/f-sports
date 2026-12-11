-- F-sports: vários esportes e painel admin. Admin marcado no banco, formação e titulares por
-- esporte, posições e vagas por esporte, escrita em esportes, posições, vagas e habilidades só do admin.
-- Aplicar colando no SQL Editor do Supabase.
-- Antes de aplicar, rode o pré-voo de .planning/phases/04-varios-esportes-e-painel-admin/04-verify.sql
-- (precisa de Postgres 15 ou mais novo).
--
-- Ordem (tudo em uma transação):
--   1. tabela de admins (só o SQL Editor grava) e a função is_admin();
--   2. esporte ganha formação (só as linhas de linha), goleiro, desenho (quadra/campo), ativo e
--      número de titulares calculado; futsal fica 1-2-1 + goleiro = 5 e esporte novo nasce desativado;
--   3. posições por esporte e vagas (1..titulares) com a posição sugerida; um gatilho mantém as vagas;
--   4. habilidade ganha ativo e nome de 2 a 30 letras;
--   5. jogador guarda o esporte do time; posição e vaga são conferidas contra esse esporte e quem
--      estava numa vaga que sumiu vai para o banco;
--   6. só o admin cria e edita esportes, posições, vagas e habilidades; contagens de times para o painel;
--   7. time novo só com esporte ativo;
--   8. nota de colega só em habilidade ativa;
--   9. troca de slot lê as vagas do esporte do time.

begin;

-- ───────── 1. Admin ─────────
-- Só o SQL Editor (postgres) insere aqui: não há policy nem grant de escrita para usuários.
create table public.admins (
  user_id     uuid primary key references public.profiles on delete cascade,
  created_at  timestamptz not null default now()
);
alter table public.admins enable row level security;
create policy "admin vê o próprio registro" on public.admins for select to authenticated using (user_id = auth.uid());
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ───────── 2. Esporte: formação (só linhas de linha), goleiro, titulares, desenho, ativo ─────────
-- Soma das linhas; null se o texto não for "n-n-n" (aí o check de formation recusa com 23514).
create function public.formation_sum(f text) returns int
language sql immutable set search_path = '' as $$
  select case when f ~ '^[0-9]{1,2}(-[0-9]{1,2})*$'
              then (select sum(x::int)::int from unnest(string_to_array(f, '-')) as x) end;
$$;

alter table public.sports
  add column active          boolean not null default true,
  add column formation       text not null default '1-2-1' check (formation ~ '^[1-6](-[1-6]){0,4}$'),
  add column has_goalkeeper  boolean not null default true,
  add column shape           text not null default 'quadra' check (shape in ('quadra', 'campo')),
  add column starters        int generated always as
    (public.formation_sum(formation) + case when has_goalkeeper then 1 else 0 end) stored
    check (starters between 1 and 15);
-- Futsal (já existente) ficou ativo, 1-2-1 + goleiro = 5. Esporte novo nasce desativado (UI-SPEC).
alter table public.sports alter column active set default false;
alter table public.sports alter column formation drop default;

-- ───────── 3. Posições e vagas ─────────
-- key = sigla (imutável); o admin edita nome, ordem e ativo. Sem delete: desativar.
create table public.positions (
  sport   text not null references public.sports,
  key     text not null check (key ~ '^[A-Z]{2,4}$'),
  label   text not null check (char_length(label) between 2 and 30),
  sort    smallint not null default 0,
  active  boolean not null default true,
  primary key (sport, key)
);
insert into public.positions (sport, key, label, sort) values
  ('futsal', 'GOL', 'Goleiro', 1), ('futsal', 'FIX', 'Fixo', 2),
  ('futsal', 'ALA', 'Ala', 3), ('futsal', 'PIV', 'Pivô', 4);

-- Uma linha por vaga (1..starters) com a posição sugerida (D-03).
create table public.sport_slots (
  sport     text not null references public.sports,
  slot      smallint not null check (slot between 1 and 15),
  position  text,
  primary key (sport, slot),
  foreign key (sport, position) references public.positions (sport, key)
);
insert into public.sport_slots (sport, slot, position) values
  ('futsal', 1, 'GOL'), ('futsal', 2, 'FIX'), ('futsal', 3, 'ALA'), ('futsal', 4, 'ALA'), ('futsal', 5, 'PIV');

-- As vagas acompanham os titulares: some a vaga além do total (quem estava nela vai para o banco
-- pela FK de team_members), nasce a que falta (sem sugestão). Definer: o admin não tem insert/delete
-- em sport_slots; só este gatilho cria e apaga vagas.
create function public.sync_sport_slots() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.sport_slots where sport = new.key and slot > new.starters;
  insert into public.sport_slots (sport, slot)
    select new.key, g from generate_series(1, new.starters) as g
  on conflict do nothing;
  return null;
end $$;
revoke execute on function public.sync_sport_slots() from public, anon, authenticated;
create trigger on_sport_lineup after insert or update of formation, has_goalkeeper on public.sports
  for each row execute function public.sync_sport_slots();

-- ───────── 4. Habilidade: ativa e nome com tamanho ─────────
alter table public.skills add column active boolean not null default true;
alter table public.skills add constraint skills_label_len check (char_length(label) between 2 and 30);

-- ───────── 5. Jogador: posição e vaga do esporte do time ─────────
-- team_members.sport copia teams.sport (que nunca muda) para as FKs compostas.
alter table public.teams add constraint teams_id_sport_key unique (id, sport);
alter table public.team_members add column sport text;
update public.team_members m set sport = t.sport from public.teams t where t.id = m.team_id;
alter table public.team_members alter column sport set not null;

create function public.team_member_sport() returns trigger
language plpgsql set search_path = '' as $$
begin
  select sport into new.sport from public.teams where id = new.team_id;
  return new;
end $$;
create trigger set_member_sport before insert on public.team_members
  for each row execute function public.team_member_sport();

alter table public.team_members
  drop constraint team_members_position_check,
  drop constraint team_members_slot_check,
  add constraint team_members_team_sport_fkey
    foreign key (team_id, sport) references public.teams (id, sport) on delete cascade,
  add constraint team_members_position_fkey
    foreign key (sport, position) references public.positions (sport, key),
  add constraint team_members_slot_fkey
    foreign key (sport, slot) references public.sport_slots (sport, slot) on delete set null (slot);

-- ───────── 6. Escrita só de admin ─────────
create policy "admin cria esporte" on public.sports for insert to authenticated with check (public.is_admin());
create policy "admin edita esporte" on public.sports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.sports from anon, authenticated;
grant select, insert on public.sports to authenticated;
grant update (label, sort, active, formation, has_goalkeeper, shape) on public.sports to authenticated;

alter table public.positions enable row level security;
create policy "posições públicas" on public.positions for select to authenticated using (true);
create policy "admin cria posição" on public.positions for insert to authenticated with check (public.is_admin());
create policy "admin edita posição" on public.positions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.positions from anon, authenticated;
grant select, insert on public.positions to authenticated;
grant update (label, sort, active) on public.positions to authenticated;

alter table public.sport_slots enable row level security;
create policy "vagas públicas" on public.sport_slots for select to authenticated using (true);
create policy "admin sugere posição da vaga" on public.sport_slots for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.sport_slots from anon, authenticated;
grant select on public.sport_slots to authenticated;
grant update (position) on public.sport_slots to authenticated;

create policy "admin cria habilidade" on public.skills for insert to authenticated with check (public.is_admin());
create policy "admin edita habilidade" on public.skills for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.skills from anon, authenticated;
grant select, insert on public.skills to authenticated;
grant update (label, short, sort, active) on public.skills to authenticated;

-- Contagens para o painel: a RLS de teams só mostra ao admin os times dele.
create function public.sport_team_counts()
returns table (sport text, teams int)
language sql stable security definer set search_path = '' as $$
  select t.sport, count(*)::int from public.teams t where public.is_admin() group by t.sport;
$$;
create function public.sport_teams_over(p_sport text, p_starters int) returns int
language sql stable security definer set search_path = '' as $$
  select count(distinct m.team_id)::int from public.team_members m
   where public.is_admin() and m.sport = p_sport and m.slot > p_starters;
$$;
revoke execute on function public.sport_team_counts() from public, anon;
revoke execute on function public.sport_teams_over(text, int) from public, anon;
grant execute on function public.sport_team_counts() to authenticated;
grant execute on function public.sport_teams_over(text, int) to authenticated;

-- Times por esporte para o painel (a RLS de teams só mostra ao admin os times dele).
create function public.teams_by_sport()
returns table (sport text, team_id uuid, name text, members int, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.sport, t.id, t.name,
         (select count(*)::int from public.team_members m where m.team_id = t.id),
         t.created_at
    from public.teams t
   where public.is_admin()
   order by t.sport, t.created_at;
$$;
revoke execute on function public.teams_by_sport() from public, anon;
grant execute on function public.teams_by_sport() to authenticated;

-- ───────── 7. Time novo só com esporte ativo (D-05) ─────────
drop policy "cria time próprio" on public.teams;
create policy "cria time próprio" on public.teams for insert to authenticated
  with check (owner_id = auth.uid()
              and exists (select 1 from public.sports s where s.key = teams.sport and s.active));

-- ───────── 8. Notas só em habilidade ativa ─────────
drop policy "avalia colega do time" on public.peer_ratings;
create policy "avalia colega do time" on public.peer_ratings for insert to authenticated
  with check (
    rater_id = auth.uid()
    and public.is_team_member(peer_ratings.team_id)
    and exists (select 1 from public.team_members m
                 where m.team_id = peer_ratings.team_id and m.user_id = peer_ratings.rated_id)
    and exists (select 1 from public.teams t join public.skills k on k.sport = t.sport
                 where t.id = peer_ratings.team_id and k.key = peer_ratings.skill and k.active)
  );
drop policy "edita a própria nota" on public.peer_ratings;
create policy "edita a própria nota" on public.peer_ratings for update to authenticated
  using (rater_id = auth.uid())
  with check (
    rater_id = auth.uid()
    and public.is_team_member(peer_ratings.team_id)
    and exists (select 1 from public.team_members m
                 where m.team_id = peer_ratings.team_id and m.user_id = peer_ratings.rated_id)
    and exists (select 1 from public.teams t join public.skills k on k.sport = t.sport
                 where t.id = peer_ratings.team_id and k.key = peer_ratings.skill and k.active)
  );

-- ───────── 9. Troca de slot lê as vagas do esporte ─────────
-- Mesma assinatura (create or replace mantém os grants). Sugestão só de posição ativa.
create or replace function public.set_lineup_slot(p_team uuid, p_user uuid, p_slot int) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_sport text;
  old_slot smallint;
  other uuid;
begin
  if not public.is_team_owner(p_team) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select sport into v_sport from public.teams where id = p_team;
  if p_slot is not null and not exists (
       select 1 from public.sport_slots where sport = v_sport and slot = p_slot) then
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
                           else coalesce(m.position, (select s.position from public.sport_slots s
                                                        join public.positions p on p.sport = s.sport and p.key = s.position
                                                       where s.sport = v_sport and s.slot = old_slot and p.active)) end
     where m.team_id = p_team and m.user_id = other;
  end if;
  if p_slot is not null then
    update public.team_members m
       set slot = p_slot,
           position = coalesce(m.position, (select s.position from public.sport_slots s
                                              join public.positions p on p.sport = s.sport and p.key = s.position
                                             where s.sport = v_sport and s.slot = p_slot and p.active))
     where m.team_id = p_team and m.user_id = p_user;
  end if;
end $$;

commit;

-- Fora da transação: faz o PostgREST enxergar tabelas, colunas e funções novas na hora.
notify pgrst, 'reload schema';
