-- F-sports: fotos e vídeos do time (fase 10).
-- Aplicar colando no SQL Editor do Supabase, depois de 20261231600000_escudos_football_logos.sql. Não cole duas vezes.
--
-- Cada time tem um álbum. Só o elenco e o admin veem. Qualquer membro envia; apagam quem enviou, o dono, o
-- administrador do time e o admin. Os arquivos ficam no bucket privado team-media.
-- Envio em duas etapas: reserve_team_media (confere permissão e espaço), o arquivo sobe, confirm_team_media.
-- Apagar a linha não apaga o arquivo: um gatilho anota o caminho em media_trash e o app remove pela API do Storage.
-- Nunca apagar linha de storage.objects por SQL (o arquivo ficaria órfão).
-- Ordem das travas: time, depois media_settings.

begin;

do $$
begin
  if to_regprocedure('public.is_team_manager(uuid)') is null or to_regclass('public.team_games') is null then
    raise exception 'Aplique primeiro as migrations anteriores. Nada foi alterado.';
  end if;
  if to_regclass('public.team_media') is not null then
    raise exception 'Este arquivo já foi aplicado. Não cole de novo. Nada foi alterado.';
  end if;
end $$;

-- ───────── 1. Tabelas ─────────
create table public.media_settings (
  id            boolean primary key default true check (id),
  team_mb       int not null default 200 check (team_mb between 0 and 100000),
  total_mb      int not null default 900 check (total_mb between 0 and 1000000),
  video_mb      int not null default 50 check (video_mb between 1 and 50),
  video_seconds int not null default 60 check (video_seconds between 3 and 60)
);
insert into public.media_settings default values;

create table public.team_media (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams on delete cascade,
  game_id     uuid,
  kind        text not null check (kind in ('photo', 'video')),
  ext         text not null,
  status      text not null default 'pending' check (status in ('pending', 'ready')),
  caption     text not null default '' check (char_length(caption) <= 140),
  bytes       bigint not null check (bytes > 0),
  width       int not null check (width between 1 and 20000),
  height      int not null check (height between 1 and 20000),
  seconds     numeric(6, 1),
  has_thumb   boolean not null default false,
  created_by  uuid references public.profiles on delete set null,
  created_at  timestamptz not null default now(),
  check ((kind = 'photo' and ext = 'jpg' and seconds is null)
      or (kind = 'video' and ext in ('mp4', 'mov') and seconds is not null)),
  foreign key (game_id, team_id) references public.team_games (id, team_id) on delete set null (game_id)
);
create index team_media_team on public.team_media (team_id, created_at desc);

-- Arquivos a remover do Storage. Sem FK de time: a linha sobrevive ao time apagado.
create table public.media_trash (
  path        text primary key,
  team_id     uuid not null,
  deleted_by  uuid,
  deleted_at  timestamptz not null default now()
);

-- ───────── 2. RLS ─────────
alter table public.media_settings enable row level security;
alter table public.team_media enable row level security;
alter table public.media_trash enable row level security;

create policy "limites visíveis" on public.media_settings for select to authenticated using (true);
create policy "time e admin veem o álbum" on public.team_media for select to authenticated
  using ((public.is_team_member(team_id) and (status = 'ready' or created_by = (select auth.uid()))) or public.is_admin());

create policy "conta bloqueada" on public.media_settings as restrictive for all to authenticated
  using ((select not public.is_blocked()));
create policy "conta bloqueada" on public.team_media as restrictive for all to authenticated
  using ((select not public.is_blocked()));
create policy "conta bloqueada" on public.media_trash as restrictive for all to authenticated
  using ((select not public.is_blocked()));

revoke all on public.media_settings, public.team_media, public.media_trash from anon, authenticated;
grant select on public.media_settings, public.team_media to authenticated;

-- ───────── 3. Regras dos arquivos ─────────
-- Caminho: <time>/<item>/(full.jpg | thumb.jpg | video.mp4 | video.mov)
create function public.media_path_id(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/(full\.jpg|thumb\.jpg|video\.(mp4|mov))$'
              then split_part(p_name, '/', 2)::uuid end;
$$;
revoke execute on function public.media_path_id(text) from public, anon;
grant execute on function public.media_path_id(text) to authenticated;

create function public.media_can_read(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_media m
     where m.id = public.media_path_id(p_name) and m.team_id::text = split_part(p_name, '/', 1)
       and (public.is_admin()
            or (public.is_team_member(m.team_id) and (m.status = 'ready' or m.created_by = public.active_uid()))));
$$;

-- Só o dono da reserva, por 2 horas, e só os nomes que aquele item usa.
create function public.media_can_upload(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_media m
     where m.id = public.media_path_id(p_name) and m.team_id::text = split_part(p_name, '/', 1)
       and m.status = 'pending' and m.created_by = public.active_uid() and m.created_at > now() - interval '2 hours'
       and (split_part(p_name, '/', 3) = case when m.kind = 'photo' then 'full.jpg' else 'video.' || m.ext end
            or (m.has_thumb and split_part(p_name, '/', 3) = 'thumb.jpg')));
$$;

create function public.media_trash_mine(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.media_trash t
                  where t.path = p_name and (t.deleted_by = public.active_uid() or public.is_admin()));
$$;

revoke execute on function public.media_can_read(text), public.media_can_upload(text), public.media_trash_mine(text)
  from public, anon;
grant execute on function public.media_can_read(text), public.media_can_upload(text), public.media_trash_mine(text)
  to authenticated;

insert into storage.buckets (id, name, public) values ('team-media', 'team-media', false) on conflict (id) do nothing;
update storage.buckets
   set public = false, file_size_limit = 52428800,
       allowed_mime_types = array['image/jpeg', 'video/mp4', 'video/quicktime']
 where id = 'team-media';

create policy "álbum: ver" on storage.objects for select to authenticated
  using (bucket_id = 'team-media' and (public.media_can_read(name) or public.media_trash_mine(name)));
create policy "álbum: subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'team-media' and public.media_can_upload(name));
create policy "álbum: remover apagado" on storage.objects for delete to authenticated
  using (bucket_id = 'team-media' and public.media_trash_mine(name));

-- ───────── 4. Lixo ─────────
create function public.trash_team_media() returns trigger
language plpgsql security definer set search_path = '' as $$
declare base text := old.team_id::text || '/' || old.id::text || '/';
begin
  insert into public.media_trash (path, team_id, deleted_by)
  select base || f, old.team_id, public.active_uid()
    from unnest(array[case when old.kind = 'photo' then 'full.jpg' else 'video.' || old.ext end, 'thumb.jpg']) f
  on conflict (path) do nothing;
  return old;
end $$;
revoke execute on function public.trash_team_media() from public, anon, authenticated;
create trigger trash_team_media after delete on public.team_media
  for each row execute function public.trash_team_media();

-- ───────── 5. Escritas ─────────
-- Jogo que pode receber fotos: do time, não cancelado e que já começou.
create function public.media_game_ok(p_team uuid, p_game uuid) returns boolean
language sql stable set search_path = '' as $$
  select p_game is null or exists (select 1 from public.team_games g
           where g.id = p_game and g.team_id = p_team and g.status <> 'cancelled' and g.starts_at <= now());
$$;
revoke execute on function public.media_game_ok(uuid, uuid) from public, anon, authenticated;

create function public.reserve_team_media(p_team uuid, p_kind text, p_ext text, p_bytes bigint, p_width int, p_height int,
                                          p_seconds numeric, p_has_thumb boolean, p_game uuid, p_caption text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  s public.media_settings;
  v_caption text := btrim(coalesce(p_caption, ''));
  v_id uuid;
begin
  if public.active_uid() is null or not (public.is_team_member(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  select * into s from public.media_settings for update;

  if p_kind is null or p_kind not in ('photo', 'video')
     or p_ext is null or (p_kind = 'photo' and p_ext <> 'jpg') or (p_kind = 'video' and p_ext not in ('mp4', 'mov'))
     or p_bytes is null or p_bytes <= 0
     or coalesce(p_width, 0) not between 1 and 20000 or coalesce(p_height, 0) not between 1 and 20000
     or (p_kind = 'photo' and (p_bytes > 8388608 or p_seconds is not null))
     or (p_kind = 'video' and (p_bytes > s.video_mb * 1048576::bigint
                               or coalesce(p_seconds, 0) < 1 or p_seconds > s.video_seconds + 0.5))
     or char_length(v_caption) > 140
     or not public.media_game_ok(p_team, p_game) then
    raise exception 'invalid' using errcode = '22023';
  end if;

  -- Reservas abandonadas do time saem (o gatilho anota os arquivos).
  delete from public.team_media where team_id = p_team and status = 'pending' and created_at < now() - interval '2 hours';

  if (select coalesce(sum(bytes), 0) from public.team_media where team_id = p_team) + p_bytes > s.team_mb * 1048576::bigint then
    raise exception 'team_full' using errcode = 'PT413';
  end if;
  if (select coalesce(sum(bytes), 0) from public.team_media) + p_bytes > s.total_mb * 1048576::bigint then
    raise exception 'app_full' using errcode = 'PT507';
  end if;

  insert into public.team_media (team_id, game_id, kind, ext, caption, bytes, width, height, seconds, has_thumb, created_by)
    values (p_team, p_game, p_kind, p_ext, v_caption, p_bytes, p_width, p_height, p_seconds,
            coalesce(p_has_thumb, false), public.active_uid())
    returning id into v_id;
  return v_id;
end $$;

-- Publica depois que os arquivos subiram. O tamanho gravado é o que o Storage diz, não o que o navegador disse.
create function public.confirm_team_media(p_media uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.team_media;
  s public.media_settings;
  v_base text;
  v_main bigint;
  v_thumb bigint;
begin
  select * into m from public.team_media where id = p_media;
  if m.id is null or m.created_by is distinct from public.active_uid()
     or not (public.is_team_member(m.team_id) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.teams where id = m.team_id for update;
  select * into s from public.media_settings for update;
  select * into m from public.team_media where id = p_media for update;
  if m.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if m.status = 'ready' then return; end if;

  v_base := m.team_id::text || '/' || m.id::text || '/';
  select (o.metadata ->> 'size')::bigint into v_main from storage.objects o
   where o.bucket_id = 'team-media' and o.name = v_base || case when m.kind = 'photo' then 'full.jpg' else 'video.' || m.ext end;
  select (o.metadata ->> 'size')::bigint into v_thumb from storage.objects o
   where o.bucket_id = 'team-media' and o.name = v_base || 'thumb.jpg';
  if v_main is null or v_main > m.bytes or coalesce(v_thumb, 0) > 1048576 then
    raise exception 'bad_file' using errcode = 'PT409';
  end if;
  update public.team_media set status = 'ready', bytes = v_main + coalesce(v_thumb, 0), has_thumb = v_thumb is not null
   where id = p_media;
end $$;

-- Quem enviou (se ainda é do time), o dono, o administrador do time e o admin.
create function public.can_edit_media(p_media uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_media m where m.id = p_media
           and (public.is_admin() or public.is_team_manager(m.team_id)
                or (m.created_by = public.active_uid() and public.is_team_member(m.team_id))));
$$;
revoke execute on function public.can_edit_media(uuid) from public, anon, authenticated;

create function public.update_team_media(p_media uuid, p_caption text, p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.team_media;
  v_caption text := btrim(coalesce(p_caption, ''));
begin
  if public.active_uid() is null or not public.can_edit_media(p_media) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into m from public.team_media where id = p_media;
  -- O jogo que o item já tinha continua valendo, mesmo que tenha sido cancelado depois.
  if char_length(v_caption) > 140 or (p_game is distinct from m.game_id and not public.media_game_ok(m.team_id, p_game)) then
    raise exception 'invalid' using errcode = '22023';
  end if;
  update public.team_media set caption = v_caption, game_id = p_game where id = p_media;
end $$;

create function public.delete_team_media(p_media uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.active_uid() is null or not public.can_edit_media(p_media) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.team_media where id = p_media;
end $$;

create function public.team_media_usage(p_team uuid) returns table (used_bytes bigint, limit_bytes bigint)
language sql stable security definer set search_path = '' as $$
  select (select coalesce(sum(m.bytes), 0)::bigint from public.team_media m where m.team_id = p_team),
         s.team_mb * 1048576::bigint
    from public.media_settings s
   where public.is_team_member(p_team) or public.is_admin();
$$;

create function public.my_media_trash() returns setof text
language sql stable security definer set search_path = '' as $$
  select t.path from public.media_trash t
   where t.deleted_by = public.active_uid() or public.is_admin()
   order by t.deleted_at, t.path limit 200;
$$;

-- Só esquece o caminho cujo arquivo já não existe.
create function public.clear_media_trash(p_paths text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.media_trash t
   where t.path = any (p_paths) and (t.deleted_by = public.active_uid() or public.is_admin())
     and not exists (select 1 from storage.objects o where o.bucket_id = 'team-media' and o.name = t.path);
$$;

create function public.admin_media_usage() returns table (team_id uuid, team_name text, items int, bytes bigint)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, count(*)::int, sum(m.bytes)::bigint
    from public.team_media m join public.teams t on t.id = m.team_id
   where public.is_admin()
   group by t.id, t.name
   order by 4 desc, t.name;
$$;

create function public.admin_set_media_settings(p_team_mb int, p_total_mb int, p_video_mb int, p_video_seconds int)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(p_team_mb, -1) not between 0 and 100000 or coalesce(p_total_mb, -1) not between 0 and 1000000
     or coalesce(p_video_mb, 0) not between 1 and 50 or coalesce(p_video_seconds, 0) not between 3 and 60 then
    raise exception 'invalid' using errcode = '22023';
  end if;
  update public.media_settings
     set team_mb = p_team_mb, total_mb = p_total_mb, video_mb = p_video_mb, video_seconds = p_video_seconds
   where id;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'reserve_team_media(uuid,text,text,bigint,int,int,numeric,boolean,uuid,text)', 'confirm_team_media(uuid)',
    'update_team_media(uuid,text,uuid)', 'delete_team_media(uuid)', 'team_media_usage(uuid)', 'my_media_trash()',
    'clear_media_trash(text[])', 'admin_media_usage()', 'admin_set_media_settings(int,int,int,int)']
  loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';
