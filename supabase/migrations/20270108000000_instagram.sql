-- F-sports: publicar no Instagram do time (fase 11).
-- Aplicar colando no SQL Editor do Supabase, depois de 20270107000000_pin_do_jogo.sql. Não cole duas vezes.
--
-- Cada time conecta a própria conta. O token fica cifrado no Vault e só as funções ig_* (service_role, usadas pelas
-- Edge Functions) o leem; nenhuma função de quem está logado o devolve. Publicar é uma linha com estado:
-- queued → processing → publishing → published | failed. Um trabalhador por vez (claimed_until).
-- Ordem das travas: time, depois o resto.

begin;

do $$
begin
  if to_regclass('public.team_media') is null or to_regprocedure('public.set_game_pin(uuid,double precision,double precision)') is null then
    raise exception 'Aplique primeiro as migrations anteriores. Nada foi alterado.';
  end if;
  if to_regclass('public.team_instagram') is not null then
    raise exception 'Este arquivo já foi aplicado. Não cole de novo. Nada foi alterado.';
  end if;
  if to_regclass('vault.secrets') is null then
    raise exception 'Ligue a extensão Vault (supabase_vault) no projeto e cole de novo. Nada foi alterado.';
  end if;
end $$;

-- ───────── 1. Tabelas ─────────
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.instagram_tokens (
  team_id    uuid primary key references public.teams on delete cascade,
  secret_id  uuid not null,
  expires_at timestamptz  -- null = não vence
);
create table private.instagram_states (
  state_hash text primary key check (char_length(state_hash) between 32 and 128),
  team_id    uuid not null references public.teams on delete cascade,
  user_id    uuid not null references public.profiles on delete cascade,
  expires_at timestamptz not null
);
alter table private.instagram_tokens enable row level security;
alter table private.instagram_states enable row level security;
revoke all on private.instagram_tokens, private.instagram_states from public, anon, authenticated;

-- Apagou a linha (desconectar, reconectar, apagar o time): o segredo sai junto.
create function private.drop_instagram_secret() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from vault.secrets where id = old.secret_id;
  return old;
end $$;
revoke execute on function private.drop_instagram_secret() from public, anon, authenticated;
create trigger drop_instagram_secret before delete on private.instagram_tokens
  for each row execute function private.drop_instagram_secret();

create table public.instagram_settings (
  id          boolean primary key default true check (id),
  open_to_all boolean not null default false
);
insert into public.instagram_settings default values;

create table public.team_instagram (
  team_id      uuid primary key references public.teams on delete cascade,
  allowed      boolean not null default false,
  ig_user_id   text,
  username     text,
  status       text not null default 'off' check (status in ('off', 'active', 'expired')),
  connected_by uuid references public.profiles on delete set null,
  connected_at timestamptz
);

create table public.instagram_posts (
  id            uuid primary key default gen_random_uuid(),
  team_id       uuid not null references public.teams on delete cascade,
  kind          text not null check (kind in ('photo', 'reel', 'carousel')),
  caption       text not null default '' check (char_length(caption) <= 2200),
  status        text not null default 'queued' check (status in ('queued', 'processing', 'publishing', 'published', 'failed')),
  container_id  text,
  ig_media_id   text,
  permalink     text check (permalink is null or permalink ~ '^https://(www\.)?instagram\.com/'),
  error         text check (char_length(error) <= 40),
  consent_at    timestamptz not null default now(),
  created_by    uuid references public.profiles on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  queued_at     timestamptz not null default now(),
  claimed_until timestamptz,
  attempts      int not null default 0
);
create index instagram_posts_team on public.instagram_posts (team_id, created_at desc);
create index instagram_posts_open on public.instagram_posts (queued_at) where status in ('queued', 'processing', 'publishing');

create table public.instagram_post_items (
  post_id      uuid not null references public.instagram_posts on delete cascade,
  sort         int not null check (sort between 1 and 10),
  media_id     uuid references public.team_media on delete set null,
  container_id text,
  primary key (post_id, sort)
);
create index instagram_post_items_media on public.instagram_post_items (media_id);

-- ───────── 2. RLS ─────────
alter table public.instagram_settings enable row level security;
alter table public.team_instagram enable row level security;
alter table public.instagram_posts enable row level security;
alter table public.instagram_post_items enable row level security;

create policy "liberação visível" on public.instagram_settings for select to authenticated using (true);
create policy "time e admin veem a conta" on public.team_instagram for select to authenticated
  using (public.is_team_member(team_id) or public.is_admin());
create policy "publicações do time" on public.instagram_posts for select to authenticated
  using (public.is_team_manager(team_id) or public.is_admin()
         or (status = 'published' and public.is_team_member(team_id)));
create policy "itens das publicações visíveis" on public.instagram_post_items for select to authenticated
  using (exists (select 1 from public.instagram_posts p where p.id = post_id));

do $$
declare t text;
begin
  foreach t in array array['instagram_settings', 'team_instagram', 'instagram_posts', 'instagram_post_items'] loop
    execute format('create policy "conta bloqueada" on public.%I as restrictive for all to authenticated using ((select not public.is_blocked()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

-- ───────── 3. A foto ajustada ao feed (ig.jpg) ─────────
-- Foto fora de 4:5 a 1,91:1 ganha uma versão com faixas, guardada ao lado da original.
alter table public.team_media add column ig_bytes bigint not null default 0;

create or replace function public.media_path_id(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/(full\.jpg|thumb\.jpg|ig\.jpg|video\.(mp4|mov))$'
              then split_part(p_name, '/', 2)::uuid end;
$$;

create function public.media_can_fit(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_media m
     where m.id = public.media_path_id(p_name) and m.team_id::text = split_part(p_name, '/', 1)
       and split_part(p_name, '/', 3) = 'ig.jpg' and m.kind = 'photo' and m.status = 'ready'
       and (public.is_team_manager(m.team_id) or public.is_admin()));
$$;
revoke execute on function public.media_can_fit(text) from public, anon;
grant execute on function public.media_can_fit(text) to authenticated;

create policy "álbum: ajuste do instagram" on storage.objects for insert to authenticated
  with check (bucket_id = 'team-media' and public.media_can_fit(name));
create policy "álbum: trocar ajuste do instagram" on storage.objects for update to authenticated
  using (bucket_id = 'team-media' and public.media_can_fit(name))
  with check (bucket_id = 'team-media' and public.media_can_fit(name));

create or replace function public.trash_team_media() returns trigger
language plpgsql security definer set search_path = '' as $$
declare base text := old.team_id::text || '/' || old.id::text || '/';
begin
  insert into public.media_trash (path, team_id, deleted_by)
  select base || f, old.team_id, public.active_uid()
    from unnest(array[case when old.kind = 'photo' then 'full.jpg' else 'video.' || old.ext end, 'thumb.jpg']
                || array(select 'ig.jpg' from storage.objects o
                          where o.bucket_id = 'team-media' and o.name = base || 'ig.jpg')) f
  on conflict (path) do nothing;
  return old;
end $$;

-- Depois de subir o ig.jpg, soma o tamanho dele ao espaço do time (o número é o que o Storage diz).
create function public.set_instagram_image(p_media uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.team_media;
  v_size bigint;
begin
  select * into m from public.team_media where id = p_media;
  if public.active_uid() is null or m.id is null or not (public.is_team_manager(m.team_id) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.teams where id = m.team_id for update;
  select * into m from public.team_media where id = p_media for update;
  select (o.metadata ->> 'size')::bigint into v_size from storage.objects o
   where o.bucket_id = 'team-media' and o.name = m.team_id::text || '/' || m.id::text || '/ig.jpg';
  if m.kind <> 'photo' or m.status <> 'ready' or v_size is null or v_size > 8388608 then
    raise exception 'bad_file' using errcode = 'PT409';
  end if;
  update public.team_media set bytes = bytes - ig_bytes + v_size, ig_bytes = v_size where id = p_media;
end $$;

-- Item de publicação em andamento não se apaga (até 1 hora; depois a publicação é dada como perdida).
create or replace function public.delete_team_media(p_media uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_team uuid;
begin
  if public.active_uid() is null or not public.can_edit_media(p_media) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select team_id into v_team from public.team_media where id = p_media;
  perform 1 from public.teams where id = v_team for update;
  if exists (select 1 from public.instagram_post_items i join public.instagram_posts p on p.id = i.post_id
              where i.media_id = p_media and p.status in ('queued', 'processing', 'publishing')
                and p.queued_at > now() - interval '1 hour') then
    raise exception 'publishing' using errcode = 'PT409';
  end if;
  delete from public.team_media where id = p_media;
end $$;

-- ───────── 4. Quem está logado ─────────
-- Conectar é do dono (D-04), num time liberado pelo admin ou com a liberação geral.
create function public.can_connect_instagram(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.active_uid() is not null and public.is_team_owner(p_team)
     and (coalesce((select s.open_to_all from public.instagram_settings s), false)
          or exists (select 1 from public.team_instagram t where t.team_id = p_team and t.allowed));
$$;

create function public.disconnect_instagram(p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.active_uid() is null or not (public.is_team_owner(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.teams where id = p_team for update;
  delete from private.instagram_tokens where team_id = p_team;
  update public.team_instagram
     set status = 'off', ig_user_id = null, username = null, connected_by = null, connected_at = null
   where team_id = p_team;
  update public.instagram_posts set status = 'failed', error = 'desconectado', claimed_until = null, updated_at = now()
   where team_id = p_team and status in ('queued', 'processing', 'publishing');
end $$;

create function public.create_instagram_post(p_team uuid, p_media uuid[], p_caption text, p_consent boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_caption text := btrim(coalesce(p_caption, ''));
  v_n int := coalesce(cardinality(p_media), 0);
  v_ok int;
  v_videos int;
  v_short int;
  v_id uuid;
begin
  if public.active_uid() is null or not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.team_instagram where team_id = p_team and status = 'active') then
    raise exception 'disconnected' using errcode = 'PT412';
  end if;
  if p_consent is not true or v_n not between 1 and 10 or array_ndims(p_media) <> 1
     or (select count(distinct m) from unnest(p_media) m) <> v_n
     or char_length(v_caption) > 2200
     or (select count(*) from regexp_matches(v_caption, '#[[:alnum:]_]+', 'g')) > 30 then
    raise exception 'invalid' using errcode = '22023';
  end if;

  perform 1 from public.team_media where id = any (p_media) and team_id = p_team for share;
  select count(*), count(*) filter (where kind = 'video'), count(*) filter (where kind = 'video' and seconds < 3)
    into v_ok, v_videos, v_short
    from public.team_media where id = any (p_media) and team_id = p_team and status = 'ready';
  if v_ok <> v_n or v_short > 0 then raise exception 'invalid' using errcode = '22023'; end if;

  if exists (select 1 from public.instagram_post_items i join public.instagram_posts p on p.id = i.post_id
              where i.media_id = any (p_media) and p.status in ('queued', 'processing', 'publishing')) then
    raise exception 'busy' using errcode = 'PT409';
  end if;

  insert into public.instagram_posts (team_id, kind, caption, created_by)
    values (p_team, case when v_n > 1 then 'carousel' when v_videos = 1 then 'reel' else 'photo' end, v_caption, public.active_uid())
    returning id into v_id;
  insert into public.instagram_post_items (post_id, sort, media_id)
    select v_id, u.ord, u.media from unnest(p_media) with ordinality u(media, ord);
  return v_id;
end $$;

create function public.retry_instagram_post(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.instagram_posts;
begin
  select * into v from public.instagram_posts where id = p_post;
  if public.active_uid() is null or v.id is null or not (public.is_team_manager(v.team_id) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.teams where id = v.team_id for update;
  select * into v from public.instagram_posts where id = p_post for update;
  if not exists (select 1 from public.team_instagram where team_id = v.team_id and status = 'active') then
    raise exception 'disconnected' using errcode = 'PT412';
  end if;
  if v.status <> 'failed' or exists (select 1 from public.instagram_post_items where post_id = p_post and media_id is null) then
    raise exception 'invalid' using errcode = '22023';
  end if;
  if exists (select 1 from public.instagram_post_items i
              join public.instagram_post_items o on o.media_id = i.media_id and o.post_id <> i.post_id
              join public.instagram_posts p on p.id = o.post_id
             where i.post_id = p_post and p.status in ('queued', 'processing', 'publishing')) then
    raise exception 'busy' using errcode = 'PT409';
  end if;
  update public.instagram_post_items set container_id = null where post_id = p_post;
  update public.instagram_posts
     set status = 'queued', container_id = null, error = null, attempts = 0, claimed_until = null,
         queued_at = now(), updated_at = now()
   where id = p_post;
end $$;

create function public.admin_set_instagram(p_team uuid, p_allowed boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_allowed is null then raise exception 'invalid' using errcode = '22023'; end if;
  insert into public.team_instagram (team_id, allowed) values (p_team, p_allowed)
    on conflict (team_id) do update set allowed = excluded.allowed;
end $$;

create function public.admin_set_instagram_open(p_open boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_open is null then raise exception 'invalid' using errcode = '22023'; end if;
  update public.instagram_settings set open_to_all = p_open where id;
end $$;

-- ───────── 5. Só as Edge Functions (service_role) ─────────
-- Elas conferem o login e a permissão com o login da pessoa antes de chamar.
create function public.ig_start_state(p_team uuid, p_user uuid, p_hash text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.instagram_states where expires_at < now();
  insert into private.instagram_states (state_hash, team_id, user_id, expires_at)
    values (p_hash, p_team, p_user, now() + interval '10 minutes');
end $$;

-- Uso único.
create function public.ig_take_state(p_hash text) returns table (team_id uuid, user_id uuid)
language sql security definer set search_path = '' as $$
  delete from private.instagram_states s where s.state_hash = p_hash and s.expires_at > now()
  returning s.team_id, s.user_id;
$$;

create function public.ig_save_account(p_team uuid, p_user uuid, p_ig_user text, p_username text, p_token text, p_expires timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_secret uuid;
begin
  perform 1 from public.teams where id = p_team and owner_id = p_user for update;
  if not found or exists (select 1 from public.blocked_users b where b.user_id = p_user) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_ig_user, '') = '' or coalesce(p_username, '') = '' or coalesce(p_token, '') = '' then
    raise exception 'invalid' using errcode = '22023';
  end if;
  delete from private.instagram_tokens t where t.team_id = p_team;
  v_secret := vault.create_secret(p_token, 'instagram:' || p_team || ':' || gen_random_uuid());
  insert into private.instagram_tokens (team_id, secret_id, expires_at) values (p_team, v_secret, p_expires);
  insert into public.team_instagram (team_id, ig_user_id, username, status, connected_by, connected_at)
    values (p_team, p_ig_user, p_username, 'active', p_user, now())
    on conflict (team_id) do update set ig_user_id = excluded.ig_user_id, username = excluded.username,
      status = 'active', connected_by = excluded.connected_by, connected_at = excluded.connected_at;
end $$;

create function public.ig_token(p_team uuid) returns text
language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret
    from private.instagram_tokens t
    join public.team_instagram i on i.team_id = t.team_id and i.status = 'active'
    join vault.decrypted_secrets s on s.id = t.secret_id
   where t.team_id = p_team and (t.expires_at is null or t.expires_at > now());
$$;

-- A Meta recusou o token (erro 190): a conta pede para reconectar.
create function public.ig_expire_account(p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.instagram_tokens t where t.team_id = p_team;
  update public.team_instagram set status = 'expired' where team_id = p_team and status = 'active';
  update public.instagram_posts set status = 'failed', error = 'reconectar', claimed_until = null, updated_at = now()
   where team_id = p_team and status in ('queued', 'processing', 'publishing');
end $$;

-- Publicação parada há mais de 30 minutos ou com mais de 40 passos, antes de chegar a publicar, é dada como falha.
-- Em 'publishing' não: só a função, depois de perguntar à Meta, decide.
create function public.ig_expire_stale() returns void
language sql security definer set search_path = '' as $$
  update public.instagram_posts set status = 'failed', error = 'tempo', claimed_until = null, updated_at = now()
   where status in ('queued', 'processing') and (queued_at < now() - interval '30 minutes' or attempts >= 40)
     and (claimed_until is null or claimed_until < now());
$$;

create function public.ig_claim(p_post uuid) returns setof public.instagram_posts
language plpgsql security definer set search_path = '' as $$
begin
  perform public.ig_expire_stale();
  return query
    update public.instagram_posts set claimed_until = now() + interval '2 minutes', attempts = attempts + 1
     where id = p_post and status in ('queued', 'processing', 'publishing')
       and (claimed_until is null or claimed_until < now())
    returning *;
end $$;

create function public.ig_claim_due(p_limit int) returns setof public.instagram_posts
language plpgsql security definer set search_path = '' as $$
begin
  perform public.ig_expire_stale();
  return query
    update public.instagram_posts p set claimed_until = now() + interval '2 minutes', attempts = p.attempts + 1
     where p.id in (select d.id from public.instagram_posts d
                     where d.status in ('queued', 'processing', 'publishing')
                       and (d.claimed_until is null or d.claimed_until < now())
                     order by d.updated_at limit least(greatest(coalesce(p_limit, 0), 0), 10)
                     for update skip locked)
    returning p.*;
end $$;

-- Grava um passo. Só as chaves conhecidas; publicada ou falha não muda mais. "hold" mantém a vez (antes de publicar).
create function public.ig_step(p_post uuid, p_patch jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v public.instagram_posts;
  v_status text := p_patch ->> 'status';
  e jsonb;
begin
  select * into v from public.instagram_posts where id = p_post for update;
  if v.id is null or v.status not in ('queued', 'processing', 'publishing') then return false; end if;
  if v_status is not null and v_status not in ('processing', 'publishing', 'published', 'failed') then
    raise exception 'invalid' using errcode = '22023';
  end if;
  for e in select * from jsonb_array_elements(coalesce(p_patch -> 'items', '[]'::jsonb)) loop
    update public.instagram_post_items set container_id = e ->> 'container_id'
     where post_id = p_post and sort = (e ->> 'sort')::int;
  end loop;
  update public.instagram_posts set
      status       = coalesce(v_status, status),
      container_id = coalesce(p_patch ->> 'container_id', container_id),
      ig_media_id  = coalesce(p_patch ->> 'ig_media_id', ig_media_id),
      permalink    = coalesce(p_patch ->> 'permalink', permalink),
      error        = coalesce(p_patch ->> 'error', error),
      claimed_until = case when coalesce((p_patch ->> 'hold')::boolean, false) then now() + interval '2 minutes' end,
      updated_at   = now()
   where id = p_post;
  return true;
end $$;

-- ───────── 6. Quem executa o quê ─────────
do $$
declare f text;
begin
  foreach f in array array[
    'set_instagram_image(uuid)', 'can_connect_instagram(uuid)', 'disconnect_instagram(uuid)',
    'create_instagram_post(uuid,uuid[],text,boolean)', 'retry_instagram_post(uuid)',
    'admin_set_instagram(uuid,boolean)', 'admin_set_instagram_open(boolean)']
  loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array[
    'ig_start_state(uuid,uuid,text)', 'ig_take_state(text)', 'ig_save_account(uuid,uuid,text,text,text,timestamptz)',
    'ig_token(uuid)', 'ig_expire_account(uuid)', 'ig_expire_stale()', 'ig_claim(uuid)', 'ig_claim_due(int)', 'ig_step(uuid,jsonb)']
  loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';
