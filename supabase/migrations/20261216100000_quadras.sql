-- F-sports: quadras por esporte. O desenho do campinho (sports.shape) passa de 2 para 8 valores:
-- quadra (futsal, azul), campo (futebol, verde), society, volei, areia (vôlei de areia), basquete,
-- handebol e futebol_areia. Só o check muda: futsal continua 'quadra' e ganha a cor azul pelo CSS do app.
-- Aplicar colando no SQL Editor do Supabase.
--
-- Ordem (tudo em uma transação):
--   1. troca o check de sports.shape (nome do check do esporte: sports_shape_check) pelos 8 valores.
--
-- Depois de aplicar, rode supabase/scripts/adicionar-esportes.sql se quiser cadastrar os esportes novos.
-- Antes de aplicar, o app já funciona (só quadra e campo existem no banco): escolher no /admin um desenho
-- novo é recusado pelo banco e o painel avisa que falta aplicar esta migration.

begin;

alter table public.sports drop constraint sports_shape_check;
alter table public.sports add constraint sports_shape_check check (
  shape in ('quadra', 'campo', 'society', 'volei', 'areia', 'basquete', 'handebol', 'futebol_areia')
);

commit;

-- Fora da transação: faz o PostgREST enxergar o schema na hora.
notify pgrst, 'reload schema';
