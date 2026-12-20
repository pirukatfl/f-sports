-- F-sports: corrige a leitura dos pagamentos (erro 42501 em team_member_billing, monthly_payments e game_payments).
-- Aplicar colando no SQL Editor do Supabase, depois de 20261229000000_pagamentos.sql. Pode ser colado de novo sem efeito.
--
-- As policies de leitura da 20261229000000 chamavam active_uid(), que não tem execute para authenticated (só funções
-- security definer a usam). Dentro de uma policy isso vira "permission denied" (42501). Aqui elas passam a usar
-- (select auth.uid()), só para dizer "é a minha linha": conta bloqueada continua valendo pela policy restritiva
-- "conta bloqueada" de cada tabela, e is_team_member()/is_team_manager() já são as chamadas pelas outras policies.

begin;

drop policy if exists "cada um e quem administra veem o plano" on public.team_member_billing;
create policy "cada um e quem administra veem o plano" on public.team_member_billing for select to authenticated
  using ((user_id = (select auth.uid()) and public.is_team_member(team_id)) or public.is_team_manager(team_id) or public.is_admin());

drop policy if exists "cada um e quem administra veem a mensalidade" on public.monthly_payments;
create policy "cada um e quem administra veem a mensalidade" on public.monthly_payments for select to authenticated
  using ((user_id = (select auth.uid()) and public.is_team_member(team_id)) or public.is_team_manager(team_id) or public.is_admin());

drop policy if exists "cada um e quem administra veem o pagamento do jogo" on public.game_payments;
create policy "cada um e quem administra veem o pagamento do jogo" on public.game_payments for select to authenticated
  using ((user_id = (select auth.uid()) and public.is_team_member(team_id)) or public.is_team_manager(team_id) or public.is_admin());

commit;

notify pgrst, 'reload schema';
