-- F-sports: admin completo. Bloqueio de conta, usuários com e-mail só para o admin, nome e foto de qualquer um,
-- dono, elenco, convites e notas com autor de qualquer time, administradores do time, notas abertas no time por escolha
-- do dono, e duas correções deixadas pela 04.2.
-- Aplicar colando no SQL Editor do Supabase. Antes, rode o pré-voo de
-- .planning/phases/FS-04.3-admin-completo/04.3-verify.sql. Depois desta vem a 20261218000000_modo_dois_times.sql.
--
-- Ordem (tudo em uma transação):
--   1. conta bloqueada: tabela, quem chama (active_uid), uma policy restritiva por tabela e as funções definer;
--   2. usuários: busca com e-mail, nome e foto pelo admin;
--   3. time: um dono só, administradores do time, trocar nome e dono, apagar, elenco pelo admin e escalação que trava o time primeiro;
--   4. convites: listar sem o token e revogar;
--   5. notas com autor, só para o admin, e apagar as de uma pessoa para outra;
--   6. sorteio confere a lista de presença dentro do banco;
--   7. formação, sorteio, jogo e presenças também para os administradores do time;
--   8. notas abertas no time: o dono deixa cada jogador ver quem deu as notas que ele recebeu.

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
  if to_regprocedure('public.invite_preview(uuid)') is null then
    raise exception 'Falta aplicar antes o arquivo 20261217000000_convite_preview.sql. Nada foi alterado.';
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
-- Dono ou administrador do time: quem cuida do dia a dia (escalação, formação, jogo, presenças, sorteio).
-- O resto (nome, apagar, dono, administradores) continua com is_team_owner. Conta bloqueada não conta, como acima.
create function public.is_team_manager(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_team_owner(t)
      or exists (select 1 from public.team_members
                  where team_id = t and user_id = public.active_uid() and role = 'manager');
$$;
revoke execute on function public.is_team_manager(uuid) from public, anon;
grant execute on function public.is_team_manager(uuid) to authenticated;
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
-- A prévia do convite continua aberta para quem ainda não entrou (é a página antes do login), e fecha para conta
-- bloqueada. Mesmo corpo de 20261217000000_convite_preview.sql mais a última linha; create or replace mantém os grants.
create or replace function public.invite_preview(invite uuid)
returns table (team_name text, sport_label text, inviter_name text, inviter_avatar text, members int)
language sql stable security definer set search_path = '' as $$
  select t.name, s.label, p.name, p.avatar_url,
         (select count(*)::int from public.team_members m where m.team_id = t.id)
    from public.team_invites i
    join public.teams t on t.id = i.team_id
    join public.sports s on s.key = t.sport
    left join public.profiles p on p.id = i.created_by
   where i.token = invite and i.expires_at > now()
     and not public.is_blocked();
$$;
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

-- Administradores do time: o dono marca um ou mais jogadores, e só ele (ou o admin) marca e desmarca.
-- A etiqueta é team_members.role: owner (um só), manager ou member. Quem decide quem é o dono continua teams.owner_id.
alter table public.team_members drop constraint team_members_role_check,
  add constraint team_members_role_check check (role in ('owner', 'manager', 'member'));

-- 42501 = quem chama não é o dono nem admin; P0002 = time ou jogador não existe mais; PT409 = a pessoa é a dona;
-- 22023 = sem sim ou não. Conta bloqueada pode ser marcada: recusar contaria ao dono quem está bloqueado (D-10),
-- e um administrador bloqueado não conta para nada (is_team_manager usa active_uid).
create function public.set_team_manager(p_team uuid, p_user uuid, p_manager boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_role text;
begin
  if not (public.is_team_owner(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_manager is null then raise exception 'invalid_role' using errcode = '22023'; end if;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  select role into v_role from public.team_members where team_id = p_team and user_id = p_user for update;
  if not found then raise exception 'not_member' using errcode = 'P0002'; end if;
  if v_role = 'owner' then raise exception 'is_owner' using errcode = 'PT409'; end if;
  update public.team_members set role = case when p_manager then 'manager' else 'member' end
   where team_id = p_team and user_id = p_user;
end $$;
revoke execute on function public.set_team_manager(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_team_manager(uuid, uuid, boolean) to authenticated;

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
-- O dono anterior volta a jogador comum (D-05); um administrador do time que vira dono troca de etiqueta.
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

-- Elenco: as mesmas escritas do dono passam a valer para os administradores do time e para o admin.
-- Remover: o dono tira qualquer um menos a si mesmo; o administrador do time só tira jogador comum;
-- cada um pode sair, menos o dono.
alter policy "dono escala" on public.team_members
  using (public.is_team_manager(team_id) or public.is_admin())
  with check (public.is_team_manager(team_id) or public.is_admin());
alter policy "dono remove ou jogador sai" on public.team_members
  using (role <> 'owner' and (public.is_team_owner(team_id) or user_id = auth.uid() or public.is_admin()
                              or (role = 'member' and public.is_team_manager(team_id))));

-- Definer: o admin não lê teams, e a sugestão de posição depende dele. Trava esporte e time antes dos jogadores,
-- na mesma ordem de set_team_formation e save_team_draw (fim do 40P01). Dono, administrador do time ou admin.
-- O drop falha, e com ele a migration inteira, se 20261216000000_dois_times.sql ainda não foi aplicada.
drop function public.set_lineup_slot(uuid, uuid, int, int);
create function public.set_lineup_slot(p_team uuid, p_user uuid, p_slot int, p_side int default 1) returns void
language plpgsql security definer set search_path = '' as $$
declare
  old_slot smallint;
  old_side smallint;
  other uuid;
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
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
  if not (public.is_team_manager(p_team) or public.is_admin()) then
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

-- ───────── 7. Formação, sorteio, jogo e presenças também para os administradores do time ─────────
-- Mesmas assinaturas e mesmos corpos de 20261214000000_campinho.sql e 20261215000000_jogo.sql: só is_team_owner
-- vira is_team_manager (create or replace mantém os grants). Nome, apagar o time, dono e administradores ficam com o dono.
create or replace function public.set_team_formation(p_team uuid, p_formation text) returns int
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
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

create or replace function public.clear_team_draw(p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.team_draws where team_id = p_team;
end $$;

create or replace function public.open_team_game(p_team uuid, p_local timestamp, p_place text, p_reserves int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_at timestamptz := p_local at time zone 'America/Sao_Paulo';
  v_id uuid;
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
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

-- Editar, cancelar e encerrar o jogo passam por aqui.
create or replace function public.lock_managed_game(p_game uuid) returns public.team_games
language plpgsql security definer set search_path = '' as $$
declare g public.team_games;
begin
  select * into g from public.team_games where id = p_game for update;
  if g.id is null or not (public.is_team_manager(g.team_id) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if public.game_phase(g.status, g.starts_at) not in ('open', 'started') then
    raise exception 'game_over' using errcode = 'PT410';
  end if;
  return g;
end $$;

-- O próprio jogador até a hora do jogo; dono, administradores do time e admin marcam qualquer um até 12 horas depois.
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

-- ───────── 8. Notas abertas no time ─────────
-- Desligado, o time vê só as médias, como sempre. Ligado, cada jogador vê quem deu as notas que recebeu neste time e
-- os valores, também as dadas antes de ligar. Ninguém vê as notas dadas a outra pessoa. O time todo lê a coluna
-- (quem avalia precisa saber); só a função abaixo grava.
alter table public.teams add column ratings_visible boolean not null default false;

-- Só o dono ou o admin, como trocar o nome: administradores do time não.
-- 42501 = quem chama não é o dono nem admin; P0002 = o time não existe mais; 22023 = sem sim ou não.
create function public.set_team_ratings_visible(p_team uuid, p_visible boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_owner(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_visible is null then raise exception 'invalid_value' using errcode = '22023'; end if;
  update public.teams set ratings_visible = p_visible where id = p_team;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end $$;
revoke execute on function public.set_team_ratings_visible(uuid, boolean) from public, anon;
grant execute on function public.set_team_ratings_visible(uuid, boolean) to authenticated;

-- As notas que quem chama recebeu neste time, uma linha por autor, com scores = {"habilidade": nota}, como admin_player_ratings.
-- Nada com o time fechado, para conta bloqueada ou para quem não é do time; nunca notas dadas a outra pessoa.
-- Uma consulta só: o time aberto e as notas vêm do mesmo instante, nunca pela metade.
create function public.my_team_ratings(p_team uuid)
returns table (rater_id uuid, rater_name text, updated_at timestamptz, scores jsonb)
language sql stable security definer set search_path = '' as $$
  select r.rater_id, p.name, max(r.updated_at), jsonb_object_agg(r.skill, r.score)
    from public.teams t
    join public.peer_ratings r on r.team_id = t.id and r.rated_id = (select public.active_uid())
    join public.profiles p on p.id = r.rater_id
   where t.id = p_team and t.ratings_visible and public.is_team_member(p_team)
   group by r.rater_id, p.name
   order by p.name, r.rater_id;
$$;
revoke execute on function public.my_team_ratings(uuid) from public, anon;
grant execute on function public.my_team_ratings(uuid) to authenticated;

-- O painel lê a chave pelo admin_team (o admin não lê teams). O tipo de retorno muda: drop + create, grants de novo.
drop function public.admin_team(uuid);
create function public.admin_team(p_team uuid)
returns table (id uuid, name text, sport text, owner_id uuid, owner_name text, formation text,
               starters int, members int, created_at timestamptz, ratings_visible boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, t.sport, t.owner_id, p.name, t.formation, public.team_starters(t.id),
         (select count(*)::int from public.team_members m where m.team_id = t.id),
         t.created_at, t.ratings_visible
    from public.teams t join public.profiles p on p.id = t.owner_id
   where t.id = p_team and public.is_admin();
$$;
revoke execute on function public.admin_team(uuid) from public, anon;
grant execute on function public.admin_team(uuid) to authenticated;

commit;

notify pgrst, 'reload schema';
