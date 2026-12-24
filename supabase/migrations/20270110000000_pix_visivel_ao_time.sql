-- F-sports: o elenco lê só a chave Pix do time, para copiar e pagar. Valores, mensalistas e quem deve continuam só de quem
-- administra. Aplicar colando no SQL Editor do Supabase, depois de 20270104000000_pix_do_time.sql. Funciona com ou sem a
-- 20270109000000 (dinheiro só para quem administra): a função é security definer e não depende das policies de team_billing.
-- Pode ser colada de novo sem efeito.

create or replace function public.team_pix(p_team uuid) returns text
language sql stable security definer set search_path = '' as $$
  select b.pix_key
    from public.team_billing b
   where b.team_id = p_team and (public.is_team_member(p_team) or public.is_admin());
$$;
revoke execute on function public.team_pix(uuid) from public, anon;
grant execute on function public.team_pix(uuid) to authenticated;

notify pgrst, 'reload schema';
