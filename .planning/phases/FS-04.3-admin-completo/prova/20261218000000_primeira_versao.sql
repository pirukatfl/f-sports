-- F-sports: o modo "2 times" da escalação passa a ficar guardado no time (antes só existia no aparelho de quem clicava).
-- Só o dono (ou o admin) muda. Não deixa voltar para 1 time enquanto houver titular no Time B.

alter table public.teams add column lineup_two boolean not null default false;

create function public.set_lineup_two(p_team uuid, p_two boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_owner(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not p_two and exists (
       select 1 from public.team_members where team_id = p_team and side = 2 and slot is not null) then
    raise exception 'second_team_busy' using errcode = '23514';
  end if;
  update public.teams set lineup_two = p_two where id = p_team;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end $$;
revoke execute on function public.set_lineup_two(uuid, boolean) from public, anon;
grant execute on function public.set_lineup_two(uuid, boolean) to authenticated;
