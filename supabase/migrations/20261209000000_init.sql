-- F-sports: schema inicial (perfis, times, convites, habilidades).
-- Aplicar com `supabase db push` ou colando no SQL Editor do Supabase.

-- ───────── Perfis ─────────
create table public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  name        text not null default '',
  avatar_url  text,
  created_at  timestamptz not null default now()
);

-- Cria o perfil no cadastro (email/senha ou Google).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────── Times ─────────
create table public.teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 40),
  owner_id    uuid not null references public.profiles on delete cascade default auth.uid(),
  created_at  timestamptz not null default now()
);

-- Futsal: 5 titulares (slot 1 = goleiro … 5), demais no banco (slot null).
create table public.team_members (
  team_id     uuid not null references public.teams on delete cascade,
  user_id     uuid not null references public.profiles on delete cascade,
  role        text not null default 'member' check (role in ('owner', 'member')),
  position    text check (position in ('GOL', 'FIX', 'ALA', 'PIV')),
  number      smallint check (number between 1 and 99),
  slot        smallint check (slot between 1 and 5),
  joined_at   timestamptz not null default now(),
  primary key (team_id, user_id),
  unique (team_id, slot)
);

create function public.is_team_member(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members where team_id = t and user_id = auth.uid());
$$;

create function public.is_team_owner(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams where id = t and owner_id = auth.uid());
$$;

-- Dono entra no time automaticamente.
create function public.handle_new_team() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.team_members (team_id, user_id, role) values (new.id, new.owner_id, 'owner');
  return new;
end $$;

create trigger on_team_created after insert on public.teams
  for each row execute function public.handle_new_team();

-- ───────── Convites por link ─────────
create table public.team_invites (
  token       uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams on delete cascade,
  created_by  uuid not null references public.profiles on delete cascade default auth.uid(),
  expires_at  timestamptz not null default now() + interval '7 days',
  created_at  timestamptz not null default now()
);

-- Quem tem o link (e está logado) entra no time.
create function public.accept_invite(invite uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select team_id into t from public.team_invites where token = invite and expires_at > now();
  if t is null then raise exception 'invalid_invite'; end if;
  insert into public.team_members (team_id, user_id) values (t, auth.uid()) on conflict do nothing;
  return t;
end $$;

-- Nome do time do convite, visível antes de aceitar.
create function public.invite_team_name(invite uuid) returns text
language sql stable security definer set search_path = '' as $$
  select tm.name from public.team_invites i join public.teams tm on tm.id = i.team_id
  where i.token = invite and i.expires_at > now();
$$;

-- ───────── Habilidades ─────────
-- Duas pontuações por habilidade: autoavaliação e média dos colegas de time.
create table public.skills (
  key    text primary key,
  label  text not null,
  sort   smallint not null
);
insert into public.skills (key, label, sort) values
  ('chute', 'Chute', 1), ('passe', 'Passe', 2), ('drible', 'Drible', 3),
  ('marcacao', 'Marcação', 4), ('velocidade', 'Velocidade', 5), ('fisico', 'Físico', 6),
  ('goleiro', 'Goleiro', 7);

create table public.self_ratings (
  user_id  uuid not null references public.profiles on delete cascade default auth.uid(),
  skill    text not null references public.skills,
  score    smallint not null check (score between 1 and 10),
  primary key (user_id, skill)
);

create table public.peer_ratings (
  team_id   uuid not null references public.teams on delete cascade,
  rater_id  uuid not null references public.profiles on delete cascade default auth.uid(),
  rated_id  uuid not null references public.profiles on delete cascade,
  skill     text not null references public.skills,
  score     smallint not null check (score between 1 and 10),
  updated_at timestamptz not null default now(),
  primary key (team_id, rater_id, rated_id, skill),
  check (rater_id <> rated_id)
);

-- Média por jogador/habilidade dentro de cada time (respeita RLS de quem consulta).
create view public.team_skill_averages with (security_invoker = true) as
  select team_id, rated_id as user_id, skill,
         round(avg(score)::numeric, 1) as avg_score, count(*)::int as votes
  from public.peer_ratings group by team_id, rated_id, skill;

-- ───────── RLS ─────────
alter table public.profiles      enable row level security;
alter table public.teams         enable row level security;
alter table public.team_members  enable row level security;
alter table public.team_invites  enable row level security;
alter table public.skills        enable row level security;
alter table public.self_ratings  enable row level security;
alter table public.peer_ratings  enable row level security;

create policy "perfis visíveis para logados" on public.profiles for select to authenticated using (true);
create policy "edita o próprio perfil" on public.profiles for update to authenticated using (id = auth.uid());

create policy "membros veem o time" on public.teams for select to authenticated using (public.is_team_member(id) or owner_id = auth.uid());
create policy "cria time próprio" on public.teams for insert to authenticated with check (owner_id = auth.uid());
create policy "dono edita" on public.teams for update to authenticated using (owner_id = auth.uid());
create policy "dono apaga" on public.teams for delete to authenticated using (owner_id = auth.uid());

create policy "membros veem elenco" on public.team_members for select to authenticated using (public.is_team_member(team_id));
create policy "dono escala" on public.team_members for update to authenticated using (public.is_team_owner(team_id));
create policy "dono remove ou jogador sai" on public.team_members for delete to authenticated
  using (public.is_team_owner(team_id) or (user_id = auth.uid() and role <> 'owner'));

create policy "membros veem convites" on public.team_invites for select to authenticated using (public.is_team_member(team_id));
create policy "membros criam convites" on public.team_invites for insert to authenticated
  with check (public.is_team_member(team_id) and created_by = auth.uid());

create policy "habilidades públicas" on public.skills for select to authenticated using (true);

create policy "autoavaliação visível" on public.self_ratings for select to authenticated using (true);
create policy "autoavaliação própria" on public.self_ratings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "notas visíveis ao time" on public.peer_ratings for select to authenticated using (public.is_team_member(team_id));
create policy "avalia colega do time" on public.peer_ratings for insert to authenticated
  with check (rater_id = auth.uid() and public.is_team_member(team_id)
              and exists (select 1 from public.team_members m where m.team_id = peer_ratings.team_id and m.user_id = rated_id));
create policy "edita a própria nota" on public.peer_ratings for update to authenticated using (rater_id = auth.uid());
create policy "apaga a própria nota" on public.peer_ratings for delete to authenticated using (rater_id = auth.uid());

-- ───────── Storage: fotos de perfil ─────────
-- Caminho: avatars/<user_id>/<arquivo>
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true)
  on conflict (id) do nothing;

create policy "avatar público" on storage.objects for select using (bucket_id = 'avatars');
create policy "sobe o próprio avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "troca o próprio avatar" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "apaga o próprio avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
