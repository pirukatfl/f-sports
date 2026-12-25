-- Bandeira (ou brasão) do time, enviada por quem administra e mostrada no cartão do jogador.
-- Arquivo no bucket público `team-flags` (<time>/flag.webp); o endereço fica em teams.flag_url, que só set_team_flag grava.
alter table public.teams
  add column flag_url text check (flag_url is null or flag_url like 'https://%'),
  add column card_show_flag boolean not null default true;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('team-flags', 'team-flags', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Quem administra o time (dono, administrador do time) e o admin mexem nos arquivos da pasta do time; todos leem (bucket público).
-- is_team_manager já recusa conta bloqueada. O case evita converter para uuid um nome que não é uuid.
create policy "bandeira pública" on storage.objects for select using (bucket_id = 'team-flags');
create policy "bandeira grava" on storage.objects for insert to authenticated
  with check (bucket_id = 'team-flags' and case
    when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then (public.is_team_manager(((storage.foldername(name))[1])::uuid) or public.is_admin()) else false end);
create policy "bandeira troca" on storage.objects for update to authenticated
  using (bucket_id = 'team-flags' and case
    when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then (public.is_team_manager(((storage.foldername(name))[1])::uuid) or public.is_admin()) else false end);
create policy "bandeira apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'team-flags' and case
    when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then (public.is_team_manager(((storage.foldername(name))[1])::uuid) or public.is_admin()) else false end);

-- Grava o endereço (null = sem bandeira) e se ela aparece no cartão. O endereço tem de apontar para a pasta do próprio time.
create function public.set_team_flag(p_team uuid, p_url text, p_show boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_show is null or (p_url is not null and position('/team-flags/' || p_team::text || '/' in p_url) = 0) then
    raise exception 'invalid' using errcode = '23514';
  end if;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  update public.teams set flag_url = p_url, card_show_flag = p_show where id = p_team;
end $$;
revoke execute on function public.set_team_flag(uuid, text, boolean) from public, anon;
grant execute on function public.set_team_flag(uuid, text, boolean) to authenticated;

-- A leitura do estilo do cartão (20270112) passa a trazer a bandeira.
create or replace function public.team_card_style(p_team uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('shape', t.card_shape, 'fill', t.card_fill, 'edge', t.card_edge, 'text', t.card_text,
                            'flag_url', t.flag_url, 'show_flag', t.card_show_flag)
    from public.teams t
   where t.id = p_team and (public.is_team_member(p_team) or public.is_admin());
$$;

notify pgrst, 'reload schema';
