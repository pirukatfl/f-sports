-- F-sports: quem administra pode encerrar a cobrança de um jogo que já aconteceu. Encerrada, ninguém marca nem desmarca
-- "pagou" naquele jogo (a trava é do banco); quem não pagou continua registrado como não pago. O jogo seguinte nasce com
-- a cobrança aberta. Aplicar colando no SQL Editor do Supabase, depois de 20270110000000_pix_visivel_ao_time.sql
-- (e de 20261229000000_pagamentos.sql). Pode ser colada de novo sem efeito.

begin;

alter table public.team_games add column if not exists billing_closed_at timestamptz;

-- Encerra (p_closed = true) ou reabre (false) a cobrança de um jogo que já começou e não foi cancelado.
-- Mesma ordem de travas de set_game_paid: time, depois jogo.
create or replace function public.set_game_billing_closed(p_game uuid, p_closed boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games;
begin
  select * into g from public.team_games x where x.id = p_game;
  if g.id is null or not (public.is_team_manager(g.team_id) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_closed is null then raise exception 'invalid' using errcode = '22023'; end if;
  perform 1 from public.teams where id = g.team_id for update;
  select * into g from public.team_games x where x.id = p_game for update;
  if g.id is null or g.status = 'cancelled' or g.starts_at > now() then
    raise exception 'game_not_past' using errcode = 'PT410';
  end if;
  update public.team_games
     set billing_closed_at = case when p_closed then coalesce(g.billing_closed_at, now()) else null end
   where id = p_game;
end $$;
revoke execute on function public.set_game_billing_closed(uuid, boolean) from public, anon;
grant execute on function public.set_game_billing_closed(uuid, boolean) to authenticated;

-- set_game_paid como era, com a trava nova: cobrança encerrada recusa com PT414.
create or replace function public.set_game_paid(p_game uuid, p_user uuid, p_paid boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.team_games;
begin
  select * into g from public.team_games x where x.id = p_game;
  if g.id is null or not (public.is_team_manager(g.team_id) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_paid is null then raise exception 'invalid' using errcode = '22023'; end if;
  perform 1 from public.teams where id = g.team_id for update;
  select * into g from public.team_games x where x.id = p_game for share;
  if g.id is null or g.status = 'cancelled' or g.starts_at > now() then
    raise exception 'game_not_past' using errcode = 'PT410';
  end if;
  if g.billing_closed_at is not null then
    raise exception 'billing_closed' using errcode = 'PT414';
  end if;
  if not exists (select 1 from public.team_members m where m.team_id = g.team_id and m.user_id = p_user) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_paid then
    insert into public.game_payments (game_id, team_id, user_id, marked_by)
      values (p_game, g.team_id, p_user, public.active_uid())
    on conflict do nothing;
  else
    delete from public.game_payments where game_id = p_game and user_id = p_user;
  end if;
end $$;
revoke execute on function public.set_game_paid(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_game_paid(uuid, uuid, boolean) to authenticated;

commit;

notify pgrst, 'reload schema';
