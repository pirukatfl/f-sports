-- Escudo e cores do cartão do jogador, escolhidos por time (dono, administrador do time ou admin).
-- Só set_team_card_style grava; team_card_style lê para o elenco, para a rota do cartão e para o admin (que não lê `teams`).
alter table public.teams
  add column card_shape text not null default 'classico'
    check (card_shape in ('classico', 'reto', 'pontudo', 'arredondado', 'carta', 'hexagono', 'brasao', 'ondulado', 'ogival', 'chanfrado')),
  add column card_fill text not null default '#00704a' check (card_fill ~ '^#[0-9a-f]{6}$'),
  add column card_edge text not null default '#a7f3d0' check (card_edge ~ '^#[0-9a-f]{6}$'),
  add column card_text text not null default '#ffffff' check (card_text ~ '^#[0-9a-f]{6}$');

create function public.set_team_card_style(p_team uuid, p_shape text, p_fill text, p_edge text, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  -- Valor fora do formato cai nos checks da coluna (23514).
  update public.teams
     set card_shape = coalesce(p_shape, ''), card_fill = lower(coalesce(p_fill, '')),
         card_edge = lower(coalesce(p_edge, '')), card_text = lower(coalesce(p_text, ''))
   where id = p_team;
end $$;
revoke execute on function public.set_team_card_style(uuid, text, text, text, text) from public, anon;
grant execute on function public.set_team_card_style(uuid, text, text, text, text) to authenticated;

create function public.team_card_style(p_team uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('shape', t.card_shape, 'fill', t.card_fill, 'edge', t.card_edge, 'text', t.card_text)
    from public.teams t
   where t.id = p_team and (public.is_team_member(p_team) or public.is_admin());
$$;
revoke execute on function public.team_card_style(uuid) from public, anon;
grant execute on function public.team_card_style(uuid) to authenticated;

notify pgrst, 'reload schema';
