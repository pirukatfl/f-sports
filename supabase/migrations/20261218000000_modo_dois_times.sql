-- F-sports: o modo "2 times" da escalação passa a ficar guardado no time (antes só existia no aparelho de quem clicava).
-- Dono, administradores do time ou admin mudam. Não deixa voltar para 1 time enquanto houver titular no Time B.
-- Vem depois de 20261217100000_admin.sql. Pode ser colada de novo: quem aplicou a primeira versão deste arquivo
-- antes da admin cola esta depois dela, e nada se perde.

begin;

do $$ begin
  if to_regprocedure('public.is_team_manager(uuid)') is null then
    raise exception 'Falta aplicar antes o arquivo 20261217100000_admin.sql. Nada foi alterado.';
  end if;
end $$;

alter table public.teams add column if not exists lineup_two boolean not null default false;

-- Trava o time antes de olhar o Time B, na ordem de sempre (esporte, time, jogo, elenco): quem escala alguém no Time B
-- ao mesmo tempo espera, e a conferência vale até a gravação.
create or replace function public.set_lineup_two(p_team uuid, p_two boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not p_two and exists (
       select 1 from public.team_members where team_id = p_team and side = 2 and slot is not null) then
    raise exception 'second_team_busy' using errcode = '23514';
  end if;
  update public.teams set lineup_two = p_two where id = p_team;
end $$;
revoke execute on function public.set_lineup_two(uuid, boolean) from public, anon;
grant execute on function public.set_lineup_two(uuid, boolean) to authenticated;

-- O painel do admin lê o modo pelo admin_team (o admin não lê teams). O tipo de retorno muda: drop + create.
drop function public.admin_team(uuid);
create function public.admin_team(p_team uuid)
returns table (id uuid, name text, sport text, owner_id uuid, owner_name text, formation text,
               starters int, members int, created_at timestamptz, ratings_visible boolean, lineup_two boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, t.sport, t.owner_id, p.name, t.formation, public.team_starters(t.id),
         (select count(*)::int from public.team_members m where m.team_id = t.id),
         t.created_at, t.ratings_visible, t.lineup_two
    from public.teams t join public.profiles p on p.id = t.owner_id
   where t.id = p_team and public.is_admin();
$$;
revoke execute on function public.admin_team(uuid) from public, anon;
grant execute on function public.admin_team(uuid) to authenticated;

commit;

notify pgrst, 'reload schema';
