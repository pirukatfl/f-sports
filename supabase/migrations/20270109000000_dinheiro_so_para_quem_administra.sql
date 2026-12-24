-- F-sports: o dinheiro do time (cobrança, valores, chave Pix, mensalistas, quem pagou) só é lido por quem administra.
-- Aplicar colando no SQL Editor do Supabase, depois de 20270108000000_instagram.sql. Pode ser colado de novo sem efeito.
--
-- Antes, todo o elenco lia team_billing (valor do jogo, da mensalidade e a chave Pix) e cada jogador lia as próprias linhas de
-- team_member_billing, monthly_payments e game_payments, e team_game_payments devolvia a linha do próprio jogador. Agora
-- só o dono, o administrador do time e o admin leem (is_team_manager() / is_admin()). As escritas já eram só deles.
-- O jogador comum deixa de ver a cobrança e se deve; a decisão de devolver isso ao
-- jogador comum fica para depois, e seria uma nova migration.

begin;

drop policy if exists "time e admin veem a cobrança" on public.team_billing;
create policy "time e admin veem a cobrança" on public.team_billing for select to authenticated
  using (public.is_team_manager(team_id) or public.is_admin());

drop policy if exists "cada um e quem administra veem o plano" on public.team_member_billing;
create policy "cada um e quem administra veem o plano" on public.team_member_billing for select to authenticated
  using (public.is_team_manager(team_id) or public.is_admin());

drop policy if exists "cada um e quem administra veem a mensalidade" on public.monthly_payments;
create policy "cada um e quem administra veem a mensalidade" on public.monthly_payments for select to authenticated
  using (public.is_team_manager(team_id) or public.is_admin());

drop policy if exists "cada um e quem administra veem o pagamento do jogo" on public.game_payments;
create policy "cada um e quem administra veem o pagamento do jogo" on public.game_payments for select to authenticated
  using (public.is_team_manager(team_id) or public.is_admin());

-- Quem jogou e quem já pagou: só para quem administra (antes, o jogador recebia a própria linha).
create or replace function public.team_game_payments(p_game uuid) returns table (user_id uuid, played boolean, paid boolean)
language sql stable security definer set search_path = '' as $$
  with g as (select x.id, x.team_id from public.team_games x where x.id = p_game),
       q as (select y.user_id from public.game_queue(p_game) y where y.wait = 0),
       p as (select z.user_id from public.game_payments z where z.game_id = p_game),
       u as (select q.user_id from q union select p.user_id from p)
  select u.user_id, u.user_id in (select q.user_id from q), u.user_id in (select p.user_id from p)
    from u cross join g
   where public.is_team_manager(g.team_id) or public.is_admin();
$$;
revoke execute on function public.team_game_payments(uuid) from public, anon;
grant execute on function public.team_game_payments(uuid) to authenticated;

commit;

notify pgrst, 'reload schema';
