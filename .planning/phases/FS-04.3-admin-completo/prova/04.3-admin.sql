-- F-sports: admin completo. Bloqueio de conta, usuários com e-mail só para o admin, nome e foto de qualquer um,
-- dono, elenco, convites e notas com autor de qualquer time, e duas correções deixadas pela 04.2.
-- Aplicar colando no SQL Editor do Supabase. Antes, rode o pré-voo de
-- .planning/phases/FS-04.3-admin-completo/04.3-verify.sql.
--
-- Ordem (tudo em uma transação):
--   1. conta bloqueada: tabela, quem chama (active_uid), uma policy restritiva por tabela e as funções definer;
--   2. usuários: busca com e-mail, nome e foto pelo admin;
--   3. time: um dono só, trocar nome e dono, apagar, elenco pelo admin e escalação que trava o time primeiro;
--   4. convites: listar sem o token e revogar;
--   5. notas com autor, só para o admin, e apagar as de uma pessoa para outra;
--   6. sorteio confere a lista de presença dentro do banco.

begin;

-- Confere a ordem dos arquivos antes de mexer em qualquer coisa. Se uma mensagem destas aparecer, nada foi alterado.
do $$ begin
  if to_regclass('public.blocked_users') is not null then
    raise exception 'Esta migration já foi aplicada. Não precisa colar de novo.';
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'team_members' and column_name = 'side') then
    raise exception 'Falta aplicar antes o arquivo 20261216000000_dois_times.sql. Nada foi alterado.';
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint
                  where conrelid = 'public.sports'::regclass and conname = 'sports_shape_check'
                    and pg_get_constraintdef(oid) like '%futebol_areia%') then
    raise exception 'Falta aplicar antes o arquivo 20261216100000_quadras.sql. Nada foi alterado.';
  end if;
end $$;

-- ───────── 1. Conta bloqueada ─────────
-- Só as funções abaixo leem e gravam: sem policy e sem grant. Não é coluna de profiles porque todo logado lê profiles.
create table public.blocked_users (
  user_id     uuid primary key references public.profiles on delete cascade,
  blocked_by  uuid references public.profiles on delete set null,
  created_at  timestamptz not null default now()
);
alter table public.blocked_users enable row level security;
revoke all on public.blocked_users from anon, authenticated;

-- Quem chama, ou null se a conta está bloqueada. Função definer nova usa active_uid(), nunca auth.uid(), para decidir acesso.
-- Admin nunca conta como bloqueado: ninguém fica trancado para fora do painel.
-- Em plpgsql de propósito: os helpers da RLS a chamam a cada linha, e em SQL o plano seria refeito toda vez (10x mais lento).
create function public.active_uid() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if exists (select 1 from public.blocked_users where user_id = me)
     and not exists (select 1 from public.admins where user_id = me) then
    return null;
  end if;
  return me;
end $$;
revoke execute on function public.active_uid() from public, anon, authenticated;

create function public.is_blocked() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public.active_uid() is null;
$$;
revoke execute on function public.is_blocked() from public, anon;
grant execute on function public.is_blocked() to authenticated;

-- Uma policy restritiva por tabela: soma um "e a conta não está bloqueada" a todas as policies que já existem.
-- O (select ...) faz o banco conferir uma vez por consulta, e não uma vez por linha.
do $$
declare t text;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'public' loop
    execute format('create policy "conta bloqueada" on public.%I as restrictive for all to authenticated
                      using ((select not public.is_blocked()))', t);
  end loop;
end $$;
create policy "conta bloqueada" on storage.objects as restrictive for all to authenticated
  using ((select not public.is_blocked()));
-- A foto continua pública pelo endereço. O que fecha é listar o bucket sem login, que mostrava o id de todo mundo.
alter policy "avatar público" on storage.objects to authenticated;

-- As funções definer passam por cima da RLS: estas cobrem todas as que existem.
create or replace function public.is_team_member(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members where team_id = t and user_id = public.active_uid());
$$;
create or replace function public.is_team_owner(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams where id = t and owner_id = public.active_uid());
$$;
create or replace function public.accept_invite(invite uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.active_uid();
  t uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select team_id into t from public.team_invites where token = invite and expires_at > now();
  if t is null then raise exception 'invalid_invite'; end if;
  -- Trava o time antes do elenco, como todo o resto. Sem isto, entrar e escalar a mesma pessoa podiam se travar (40P01).
  perform 1 from public.teams where id = t for update;
  if not found then raise exception 'invalid_invite'; end if;
  insert into public.team_members (team_id, user_id) values (t, me) on conflict do nothing;
  return t;
end $$;
create or replace function public.invite_team_name(invite uuid) returns text
language sql stable security definer set search_path = '' as $$
  select tm.name from public.team_invites i join public.teams tm on tm.id = i.team_id
  where i.token = invite and i.expires_at > now() and not public.is_blocked();
$$;
-- O app só chama estas duas com a pessoa logada.
revoke execute on function public.accept_invite(uuid) from public, anon;
revoke execute on function public.invite_team_name(uuid) from public, anon;
grant execute on function public.accept_invite(uuid) to authenticated;
grant execute on function public.invite_team_name(uuid) to authenticated;
create or replace function public.team_skill_stats()
returns table (team_id uuid, user_id uuid, skill text, avg_score numeric, votes int)
language sql stable security definer set search_path = '' as $$
  select r.team_id, r.rated_id, r.skill, avg(r.score), count(*)::int
    from public.peer_ratings r
   where r.team_id in (select m.team_id from public.team_members m where m.user_id = public.active_uid())
   group by r.team_id, r.rated_id, r.skill;
$$;
create or replace function public.team_game_summary(p_team uuid default null)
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
           where m.user_id = public.active_uid() and (p_team is null or m.team_id = p_team)
          union
          select p_team where p_team is not null and public.is_admin()) mine
   cross join lateral (select x.* from public.team_games x where x.team_id = mine.team_id
                        order by (x.status = 'open') desc, x.created_at desc limit 1) g
   cross join lateral public.game_spots(g.id) s
    left join lateral (select q.answer, q.wait from public.game_queue(g.id) q where q.user_id = auth.uid()) me on true;
$$;

-- PT409 = o próprio admin ou outro admin. Nada é apagado e ninguém sai do time.
create function public.set_user_blocked(p_user uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_blocked then
    if exists (select 1 from public.admins where user_id = p_user) then
      raise exception 'is_admin' using errcode = 'PT409';
    end if;
    insert into public.blocked_users (user_id, blocked_by) values (p_user, auth.uid()) on conflict do nothing;
  else
    delete from public.blocked_users where user_id = p_user;
  end if;
end $$;
revoke execute on function public.set_user_blocked(uuid, boolean) from public, anon;
grant execute on function public.set_user_blocked(uuid, boolean) to authenticated;

-- ───────── 2. Usuários ─────────
-- Minúsculas e sem acento, para "joao" achar "João". As maiúsculas acentuadas estão na lista porque lower() só as troca em alguns locales.
create function public.plain_text(t text) returns text
language sql immutable set search_path = '' as $$
  select translate(lower(t), 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
                             'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn');
$$;
revoke execute on function public.plain_text(text) from public, anon, authenticated;

-- Única leitura de e-mail do app. Quem não é admin recebe zero linhas.
create function public.admin_users(p_search text default null, p_user uuid default null,
                                   p_limit int default 50, p_offset int default 0)
returns table (id uuid, name text, avatar_url text, email text, created_at timestamptz, last_sign_in_at timestamptz,
               teams int, owner_of int, is_admin boolean, blocked_at timestamptz, total int)
language sql stable security definer set search_path = '' as $$
  select f.id, f.name, f.avatar_url, f.email, f.created_at, f.last_sign_in_at,
         (select count(*)::int from public.team_members m where m.user_id = f.id),
         (select count(*)::int from public.teams t where t.owner_id = f.id),
         exists (select 1 from public.admins a where a.user_id = f.id),
         (select b.created_at from public.blocked_users b where b.user_id = f.id),
         f.total
    from (select p.id, p.name, p.avatar_url, u.email::text as email, p.created_at, u.last_sign_in_at,
                 count(*) over ()::int as total
            from public.profiles p join auth.users u on u.id = p.id
           where public.is_admin()
             and (p_user is null or p.id = p_user)
             and (coalesce(btrim(p_search), '') = ''
                  or strpos(public.plain_text(p.name), public.plain_text(btrim(p_search))) > 0
                  or strpos(public.plain_text(u.email::text), public.plain_text(btrim(p_search))) > 0)
           order by public.plain_text(p.name), p.id
           limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)) f
   order by public.plain_text(f.name), f.id;
$$;
revoke execute on function public.admin_users(text, uuid, int, int) from public, anon;
grant execute on function public.admin_users(text, uuid, int, int) to authenticated;

-- Nome e foto de qualquer um. As colunas liberadas são as duas que o app grava (antes: a tabela inteira).
create policy "admin edita perfil" on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke update on public.profiles from anon, authenticated;
grant update (name, avatar_url) on public.profiles to authenticated;
create policy "admin cuida das fotos" on storage.objects for all to authenticated
  using (bucket_id = 'avatars' and public.is_admin()) with check (bucket_id = 'avatars' and public.is_admin());

-- ───────── 3. Time ─────────
-- teams.owner_id decide quem manda; team_members.role é a etiqueta e protege o dono de sair. As duas mudam juntas.
-- Antes do índice: até a 20261211000000 o dono podia mudar a etiqueta ou sair. Quem vale é teams.owner_id.
insert into public.team_members (team_id, user_id, role) select id, owner_id, 'owner' from public.teams on conflict do nothing;
update public.team_members m set role = case when t.owner_id = m.user_id then 'owner' else 'member' end
  from public.teams t where t.id = m.team_id and (m.role = 'owner') <> (t.owner_id = m.user_id);
create unique index team_members_one_owner on public.team_members (team_id) where role = 'owner';

create function public.admin_rename_team(p_team uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.teams set name = btrim(p_name) where id = p_team;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end $$;
revoke execute on function public.admin_rename_team(uuid, text) from public, anon;
grant execute on function public.admin_rename_team(uuid, text) to authenticated;

-- P0002 = time ou jogador não existe mais; PT409 = conta bloqueada não vira dona.
create function public.admin_set_team_owner(p_team uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  -- Trava a linha do novo dono: se ele estiver saindo do time agora, um dos dois espera.
  perform 1 from public.team_members where team_id = p_team and user_id = p_user for update;
  if not found then raise exception 'not_member' using errcode = 'P0002'; end if;
  if exists (select 1 from public.blocked_users where user_id = p_user) then
    raise exception 'blocked' using errcode = 'PT409';
  end if;
  update public.team_members set role = 'member' where team_id = p_team and role = 'owner' and user_id <> p_user;
  update public.team_members set role = 'owner' where team_id = p_team and user_id = p_user;
  update public.teams set owner_id = p_user where id = p_team;
end $$;
revoke execute on function public.admin_set_team_owner(uuid, uuid) from public, anon;
grant execute on function public.admin_set_team_owner(uuid, uuid) to authenticated;

create function public.admin_delete_team(p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform 1 from public.team_games where team_id = p_team order by id for update; -- espera quem está confirmando agora
  delete from public.teams where id = p_team;
end $$;
revoke execute on function public.admin_delete_team(uuid) from public, anon;
grant execute on function public.admin_delete_team(uuid) to authenticated;

-- Elenco: as mesmas escritas do dono passam a valer para o admin.
alter policy "dono escala" on public.team_members
  using (public.is_team_owner(team_id) or public.is_admin())
  with check (public.is_team_owner(team_id) or public.is_admin());
alter policy "dono remove ou jogador sai" on public.team_members
  using (role <> 'owner' and (public.is_team_owner(team_id) or user_id = auth.uid() or public.is_admin()));

-- Definer: o admin não lê teams, e a sugestão de posição depende dele. Trava esporte e time antes dos jogadores,
-- na mesma ordem de set_team_formation e save_team_draw (fim do 40P01).
-- O drop falha, e com ele a migration inteira, se 20261216000000_dois_times.sql ainda não foi aplicada.
drop function public.set_lineup_slot(uuid, uuid, int, int);
create function public.set_lineup_slot(p_team uuid, p_user uuid, p_slot int, p_side int default 1) returns void
language plpgsql security definer set search_path = '' as $$
declare
  old_slot smallint;
  old_side smallint;
  other uuid;
begin
  if not (public.is_team_owner(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.sports s where s.key = (select t.sport from public.teams t where t.id = p_team) for share;
  perform 1 from public.teams where id = p_team for update;
  if p_side is null or p_side not in (1, 2) then
    raise exception 'invalid_slot' using errcode = '22023';
  end if;
  if p_slot is not null and not exists (
       select 1 from public.team_slots where team_id = p_team and slot = p_slot) then
    raise exception 'invalid_slot' using errcode = '22023';
  end if;

  select slot, side into old_slot, old_side from public.team_members
   where team_id = p_team and user_id = p_user for update;
  if not found then
    raise exception 'not_member' using errcode = 'P0002';
  end if;
  if old_slot is not distinct from p_slot and (p_slot is null or old_side = p_side) then return; end if;

  if p_slot is not null then
    select user_id into other from public.team_members
     where team_id = p_team and side = p_side and slot = p_slot for update;
  end if;

  -- Estaciona o selecionado no banco (null não colide no unique), depois troca.
  update public.team_members set slot = null where team_id = p_team and user_id = p_user;
  if other is not null then
    update public.team_members m
       set slot = old_slot,
           side = old_side,
           position = case when old_slot is null then m.position
                           else coalesce(m.position, public.team_slot_position(p_team, old_slot)) end
     where m.team_id = p_team and m.user_id = other;
  end if;
  if p_slot is not null then
    update public.team_members m
       set slot = p_slot,
           side = p_side,
           position = coalesce(m.position, public.team_slot_position(p_team, p_slot))
     where m.team_id = p_team and m.user_id = p_user;
  end if;
end $$;
revoke execute on function public.set_lineup_slot(uuid, uuid, int, int) from public, anon;
grant execute on function public.set_lineup_slot(uuid, uuid, int, int) to authenticated;

-- ───────── 4. Convites ─────────
-- O token é a chave de entrada: o painel recebe só o final dele (ref), que basta para reconhecer e revogar.
create function public.admin_team_invites(p_team uuid)
returns table (ref text, created_by_name text, created_at timestamptz, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select right(i.token::text, 12), p.name, i.created_at, i.expires_at
    from public.team_invites i join public.profiles p on p.id = i.created_by
   where i.team_id = p_team and i.expires_at > now() and public.is_admin()
   order by i.created_at desc;
$$;
revoke execute on function public.admin_team_invites(uuid) from public, anon;
grant execute on function public.admin_team_invites(uuid) to authenticated;

-- p_ref null = todos os links válidos do time. Devolve quantos saíram: os mesmos que admin_team_invites mostra.
create function public.admin_revoke_invites(p_team uuid, p_ref text default null) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.team_invites
   where team_id = p_team and expires_at > now() and (p_ref is null or right(token::text, 12) = p_ref);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.admin_revoke_invites(uuid, text) from public, anon;
grant execute on function public.admin_revoke_invites(uuid, text) to authenticated;

-- ───────── 5. Notas com autor ─────────
-- Uma linha por autor: [{"skill": ..., "score": ...}]. Só esta função diz quem deu a nota, e só ao admin.
create function public.admin_player_ratings(p_team uuid, p_rated uuid)
returns table (rater_id uuid, rater_name text, updated_at timestamptz, scores jsonb)
language sql stable security definer set search_path = '' as $$
  select r.rater_id, p.name, max(r.updated_at),
         jsonb_object_agg(r.skill, r.score)
    from public.peer_ratings r join public.profiles p on p.id = r.rater_id
   where r.team_id = p_team and r.rated_id = p_rated and public.is_admin()
   group by r.rater_id, p.name
   order by p.name, r.rater_id;
$$;
revoke execute on function public.admin_player_ratings(uuid, uuid) from public, anon;
grant execute on function public.admin_player_ratings(uuid, uuid) to authenticated;

create function public.admin_delete_ratings(p_team uuid, p_rater uuid, p_rated uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.peer_ratings where team_id = p_team and rater_id = p_rater and rated_id = p_rated;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.admin_delete_ratings(uuid, uuid, uuid) from public, anon;
grant execute on function public.admin_delete_ratings(uuid, uuid, uuid) to authenticated;

-- ───────── 6. Sorteio com a lista de presença conferida no banco ─────────
-- p_presence = presenceKey() do app: "id:g" ou "id:l" de quem tem vaga, em ordem, com vírgula. Diferente: PT412.
drop function public.save_team_draw(uuid, text, jsonb, text, boolean);
create function public.save_team_draw(p_team uuid, p_mode text, p_picks jsonb,
                                      p_formation text default null, p_goalkeeper boolean default null,
                                      p_game uuid default null, p_presence text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_formation text;
  v_gk boolean;
  n int;
  g public.team_games;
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
  if p_game is not null then
    -- Trava o jogo: quem confirmar agora espera o sorteio ser gravado.
    select * into g from public.team_games where id = p_game and team_id = p_team for update;
    if g.id is null or public.game_phase(g.status, g.starts_at) not in ('open', 'started')
       or p_presence is distinct from (
            select coalesce(string_agg(q.user_id || case when q.answer = 'goal' then ':g' else ':l' end, ','
                                       order by q.user_id::text collate "C"), '')
              from public.game_queue(p_game) q where q.wait = 0) then
      raise exception 'stale_presence' using errcode = 'PT412';
    end if;
  end if;
  n := public.formation_sum(v_formation) + case when v_gk then 1 else 0 end;
  if exists (select 1 from jsonb_array_elements(p_picks) x
              where (x->>'slot')::int > n
                 or (p_mode = 'melhores' and (x->>'side')::int = 2))
     or not exists (select 1 from jsonb_array_elements(p_picks) x where (x->>'side')::int = 1) then
    raise exception 'invalid_draw' using errcode = '22023';
  end if;
  -- Trava o elenco antes do sorteio antigo: quem sai do time trava a própria linha e só depois a do sorteio (era 40P01).
  perform 1 from public.team_members where team_id = p_team order by user_id for key share;
  delete from public.team_draws where team_id = p_team;
  insert into public.team_draws (team_id, mode, formation, has_goalkeeper, created_by)
    values (p_team, p_mode, v_formation, v_gk, auth.uid());
  insert into public.team_draw_players (team_id, user_id, side, slot)
    select p_team, (x->>'user_id')::uuid, (x->>'side')::smallint, (x->>'slot')::smallint
      from jsonb_array_elements(p_picks) as x;
end $$;
revoke execute on function public.save_team_draw(uuid, text, jsonb, text, boolean, uuid, text) from public, anon;
grant execute on function public.save_team_draw(uuid, text, jsonb, text, boolean, uuid, text) to authenticated;

commit;

notify pgrst, 'reload schema';
