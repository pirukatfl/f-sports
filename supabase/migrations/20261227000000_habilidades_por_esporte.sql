-- F-sports: habilidades por esporte, com grupo (linha, goleiro, líbero) e 8 principais.
-- Cada esporte ganha um conjunto de 8 habilidades principais por grupo (entram na nota geral)
-- e extras opcionais (média própria). O goleiro e o líbero são avaliados no conjunto do grupo.
-- Aplicar colando no SQL Editor do Supabase (ou supabase db push).
--
-- Seguro para dados existentes:
--   - habilidade que já existe (mesma chave, ex. futsal "chute") só ganha grupo e principal; rótulo, sigla e notas não mudam;
--   - a habilidade única de goleiro antiga (<esporte>_goleiro, "goleiro" no futsal) é desativada, não apagada;
--   - esporte que ainda não está cadastrado é ignorado (rode de novo depois de cadastrá-lo).
-- Quem é goleiro/líbero (posição) continua sendo decidido no app; o banco não confere o grupo.

begin;

alter table public.skills
  add column kind text not null default 'linha' check (kind in ('linha', 'goleiro', 'libero')),
  add column core boolean not null default false;

-- Habilidades por esporte: (esporte, grupo, chave, nome, sigla, principal, ordem).
with novas (sport, kind, key, label, short, core, sort) as (values
  ('futsal', 'linha', 'chute', 'Chute', 'CHU', true, 1),
  ('futsal', 'linha', 'passe', 'Passe', 'PAS', true, 2),
  ('futsal', 'linha', 'futsal_visao_de_jogo', 'Visão de jogo', 'VIS', true, 3),
  ('futsal', 'linha', 'drible', 'Drible', 'DRI', true, 4),
  ('futsal', 'linha', 'marcacao', 'Marcação', 'MAR', true, 5),
  ('futsal', 'linha', 'futsal_posicionamento', 'Posicionamento', 'POS', true, 6),
  ('futsal', 'linha', 'velocidade', 'Velocidade', 'VEL', true, 7),
  ('futsal', 'linha', 'fisico', 'Físico', 'FIS', true, 8),
  ('futsal', 'linha', 'futsal_folego', 'Fôlego', 'FOL', false, 9),
  ('futsal', 'linha', 'futsal_chute_de_longe', 'Chute de longe', 'CHL', false, 10),
  ('futsal', 'linha', 'futsal_bola_parada', 'Bola parada', 'BOP', false, 11),
  ('futsal', 'linha', 'futsal_jogo_curto', 'Jogo curto', 'JCU', false, 12),
  ('futsal', 'goleiro', 'futsal_gk_reflexo', 'Reflexo', 'REF', true, 1),
  ('futsal', 'goleiro', 'futsal_gk_alcance_e_mergulho', 'Alcance e mergulho', 'ALC', true, 2),
  ('futsal', 'goleiro', 'futsal_encaixe', 'Encaixe', 'ENC', true, 3),
  ('futsal', 'goleiro', 'futsal_gk_posicionamento', 'Posicionamento', 'PGO', true, 4),
  ('futsal', 'goleiro', 'futsal_saida_do_gol', 'Saída do gol', 'SAI', true, 5),
  ('futsal', 'goleiro', 'futsal_reposicao_com_os_pes', 'Reposição com os pés', 'RPE', true, 6),
  ('futsal', 'goleiro', 'futsal_reposicao_com_as_maos', 'Reposição com as mãos', 'RMA', true, 7),
  ('futsal', 'goleiro', 'futsal_defesa_de_penalti', 'Defesa de pênalti', 'PEN', true, 8),
  ('futsal', 'goleiro', 'futsal_jogo_aereo', 'Jogo aéreo', 'AER', false, 9),
  ('futsal', 'goleiro', 'futsal_jogo_com_os_pes', 'Jogo com os pés', 'JPE', false, 10),
  ('futebol', 'linha', 'futebol_chute', 'Chute', 'CHU', true, 1),
  ('futebol', 'linha', 'futebol_passe', 'Passe', 'PAS', true, 2),
  ('futebol', 'linha', 'futebol_visao_de_jogo', 'Visão de jogo', 'VIS', true, 3),
  ('futebol', 'linha', 'futebol_drible', 'Drible', 'DRI', true, 4),
  ('futebol', 'linha', 'futebol_marcacao', 'Marcação', 'MAR', true, 5),
  ('futebol', 'linha', 'futebol_posicionamento', 'Posicionamento', 'POS', true, 6),
  ('futebol', 'linha', 'futebol_velocidade', 'Velocidade', 'VEL', true, 7),
  ('futebol', 'linha', 'futebol_fisico', 'Físico', 'FIS', true, 8),
  ('futebol', 'linha', 'futebol_folego', 'Fôlego', 'FOL', false, 9),
  ('futebol', 'linha', 'futebol_chute_de_longe', 'Chute de longe', 'CHL', false, 10),
  ('futebol', 'linha', 'futebol_bola_parada', 'Bola parada', 'BOP', false, 11),
  ('futebol', 'linha', 'futebol_cabeceio', 'Cabeceio', 'CAB', false, 12),
  ('futebol', 'goleiro', 'futebol_gk_reflexo', 'Reflexo', 'REF', true, 1),
  ('futebol', 'goleiro', 'futebol_gk_alcance_e_mergulho', 'Alcance e mergulho', 'ALC', true, 2),
  ('futebol', 'goleiro', 'futebol_encaixe', 'Encaixe', 'ENC', true, 3),
  ('futebol', 'goleiro', 'futebol_gk_posicionamento', 'Posicionamento', 'PGO', true, 4),
  ('futebol', 'goleiro', 'futebol_saida_do_gol', 'Saída do gol', 'SAI', true, 5),
  ('futebol', 'goleiro', 'futebol_reposicao_com_os_pes', 'Reposição com os pés', 'RPE', true, 6),
  ('futebol', 'goleiro', 'futebol_reposicao_com_as_maos', 'Reposição com as mãos', 'RMA', true, 7),
  ('futebol', 'goleiro', 'futebol_defesa_de_penalti', 'Defesa de pênalti', 'PEN', true, 8),
  ('futebol', 'goleiro', 'futebol_jogo_aereo', 'Jogo aéreo', 'AER', false, 9),
  ('society', 'linha', 'society_chute', 'Chute', 'CHU', true, 1),
  ('society', 'linha', 'society_passe', 'Passe', 'PAS', true, 2),
  ('society', 'linha', 'society_visao_de_jogo', 'Visão de jogo', 'VIS', true, 3),
  ('society', 'linha', 'society_drible', 'Drible', 'DRI', true, 4),
  ('society', 'linha', 'society_marcacao', 'Marcação', 'MAR', true, 5),
  ('society', 'linha', 'society_posicionamento', 'Posicionamento', 'POS', true, 6),
  ('society', 'linha', 'society_velocidade', 'Velocidade', 'VEL', true, 7),
  ('society', 'linha', 'society_fisico', 'Físico', 'FIS', true, 8),
  ('society', 'linha', 'society_folego', 'Fôlego', 'FOL', false, 9),
  ('society', 'linha', 'society_chute_de_longe', 'Chute de longe', 'CHL', false, 10),
  ('society', 'linha', 'society_bola_parada', 'Bola parada', 'BOP', false, 11),
  ('society', 'linha', 'society_cabeceio', 'Cabeceio', 'CAB', false, 12),
  ('society', 'goleiro', 'society_gk_reflexo', 'Reflexo', 'REF', true, 1),
  ('society', 'goleiro', 'society_gk_alcance_e_mergulho', 'Alcance e mergulho', 'ALC', true, 2),
  ('society', 'goleiro', 'society_encaixe', 'Encaixe', 'ENC', true, 3),
  ('society', 'goleiro', 'society_gk_posicionamento', 'Posicionamento', 'PGO', true, 4),
  ('society', 'goleiro', 'society_saida_do_gol', 'Saída do gol', 'SAI', true, 5),
  ('society', 'goleiro', 'society_reposicao_com_os_pes', 'Reposição com os pés', 'RPE', true, 6),
  ('society', 'goleiro', 'society_reposicao_com_as_maos', 'Reposição com as mãos', 'RMA', true, 7),
  ('society', 'goleiro', 'society_defesa_de_penalti', 'Defesa de pênalti', 'PEN', true, 8),
  ('society', 'goleiro', 'society_jogo_aereo', 'Jogo aéreo', 'AER', false, 9),
  ('futebol_areia', 'linha', 'futebol_areia_chute', 'Chute', 'CHU', true, 1),
  ('futebol_areia', 'linha', 'futebol_areia_passe', 'Passe', 'PAS', true, 2),
  ('futebol_areia', 'linha', 'futebol_areia_visao_de_jogo', 'Visão de jogo', 'VIS', true, 3),
  ('futebol_areia', 'linha', 'futebol_areia_drible', 'Drible', 'DRI', true, 4),
  ('futebol_areia', 'linha', 'futebol_areia_marcacao', 'Marcação', 'MAR', true, 5),
  ('futebol_areia', 'linha', 'futebol_areia_posicionamento', 'Posicionamento', 'POS', true, 6),
  ('futebol_areia', 'linha', 'futebol_areia_velocidade', 'Velocidade', 'VEL', true, 7),
  ('futebol_areia', 'linha', 'futebol_areia_fisico', 'Físico', 'FIS', true, 8),
  ('futebol_areia', 'linha', 'futebol_areia_folego', 'Fôlego', 'FOL', false, 9),
  ('futebol_areia', 'linha', 'futebol_areia_chute_de_longe', 'Chute de longe', 'CHL', false, 10),
  ('futebol_areia', 'linha', 'futebol_areia_bola_parada', 'Bola parada', 'BOP', false, 11),
  ('futebol_areia', 'linha', 'futebol_areia_cabeceio', 'Cabeceio', 'CAB', false, 12),
  ('futebol_areia', 'goleiro', 'futebol_areia_gk_reflexo', 'Reflexo', 'REF', true, 1),
  ('futebol_areia', 'goleiro', 'futebol_areia_gk_alcance_e_mergulho', 'Alcance e mergulho', 'ALC', true, 2),
  ('futebol_areia', 'goleiro', 'futebol_areia_encaixe', 'Encaixe', 'ENC', true, 3),
  ('futebol_areia', 'goleiro', 'futebol_areia_gk_posicionamento', 'Posicionamento', 'PGO', true, 4),
  ('futebol_areia', 'goleiro', 'futebol_areia_saida_do_gol', 'Saída do gol', 'SAI', true, 5),
  ('futebol_areia', 'goleiro', 'futebol_areia_reposicao_com_os_pes', 'Reposição com os pés', 'RPE', true, 6),
  ('futebol_areia', 'goleiro', 'futebol_areia_reposicao_com_as_maos', 'Reposição com as mãos', 'RMA', true, 7),
  ('futebol_areia', 'goleiro', 'futebol_areia_defesa_de_penalti', 'Defesa de pênalti', 'PEN', true, 8),
  ('futebol_areia', 'goleiro', 'futebol_areia_jogo_aereo', 'Jogo aéreo', 'AER', false, 9),
  ('handebol', 'linha', 'handebol_arremesso', 'Arremesso', 'ARR', true, 1),
  ('handebol', 'linha', 'handebol_arremesso_de_7_m', 'Arremesso de 7 m', 'ASE', true, 2),
  ('handebol', 'linha', 'handebol_passe', 'Passe', 'PAS', true, 3),
  ('handebol', 'linha', 'handebol_finta', 'Finta', 'FIN', true, 4),
  ('handebol', 'linha', 'handebol_bloqueio', 'Bloqueio', 'BLO', true, 5),
  ('handebol', 'linha', 'handebol_velocidade', 'Velocidade', 'VEL', true, 6),
  ('handebol', 'linha', 'handebol_salto', 'Salto', 'SAL', true, 7),
  ('handebol', 'linha', 'handebol_forca', 'Força', 'FOR', true, 8),
  ('handebol', 'linha', 'handebol_folego', 'Fôlego', 'FOL', false, 9),
  ('handebol', 'linha', 'handebol_visao_de_jogo', 'Visão de jogo', 'VIS', false, 10),
  ('handebol', 'goleiro', 'handebol_gk_reflexo', 'Reflexo', 'REF', true, 1),
  ('handebol', 'goleiro', 'handebol_gk_alcance', 'Alcance', 'ALC', true, 2),
  ('handebol', 'goleiro', 'handebol_defesa_de_longe', 'Defesa de longe', 'DLO', true, 3),
  ('handebol', 'goleiro', 'handebol_defesa_de_ponta', 'Defesa de ponta', 'DPO', true, 4),
  ('handebol', 'goleiro', 'handebol_defesa_de_7_m', 'Defesa de 7 m', 'DSE', true, 5),
  ('handebol', 'goleiro', 'handebol_gk_posicionamento', 'Posicionamento', 'PGO', true, 6),
  ('handebol', 'goleiro', 'handebol_saida_e_antecipacao', 'Saída e antecipação', 'SAI', true, 7),
  ('handebol', 'goleiro', 'handebol_reposicao_rapida', 'Reposição rápida', 'REP', true, 8),
  ('volei', 'linha', 'volei_saque', 'Saque', 'SAQ', true, 1),
  ('volei', 'linha', 'volei_ataque', 'Ataque', 'ATA', true, 2),
  ('volei', 'linha', 'volei_bloqueio', 'Bloqueio', 'BLO', true, 3),
  ('volei', 'linha', 'volei_recepcao', 'Recepção', 'REC', true, 4),
  ('volei', 'linha', 'volei_levantamento', 'Levantamento', 'LEV', true, 5),
  ('volei', 'linha', 'volei_defesa', 'Defesa', 'DEF', true, 6),
  ('volei', 'linha', 'volei_salto', 'Salto', 'SAL', true, 7),
  ('volei', 'linha', 'volei_visao_de_jogo', 'Visão de jogo', 'VIS', true, 8),
  ('volei', 'linha', 'volei_folego', 'Fôlego', 'FOL', false, 9),
  ('volei', 'libero', 'volei_lib_recepcao', 'Recepção', 'REC', true, 1),
  ('volei', 'libero', 'volei_lib_defesa', 'Defesa', 'DEF', true, 2),
  ('volei', 'libero', 'volei_lib_levantamento', 'Levantamento', 'LEV', true, 3),
  ('volei', 'libero', 'volei_lib_reflexo', 'Reflexo', 'REF', true, 4),
  ('volei', 'libero', 'volei_lib_posicionamento', 'Posicionamento', 'POS', true, 5),
  ('volei', 'libero', 'volei_lib_agilidade', 'Agilidade', 'AGI', true, 6),
  ('volei', 'libero', 'volei_lib_visao_de_jogo', 'Visão de jogo', 'VIS', true, 7),
  ('volei', 'libero', 'volei_lib_comunicacao', 'Comunicação', 'COM', true, 8),
  ('volei_areia', 'linha', 'volei_areia_saque', 'Saque', 'SAQ', true, 1),
  ('volei_areia', 'linha', 'volei_areia_ataque', 'Ataque', 'ATA', true, 2),
  ('volei_areia', 'linha', 'volei_areia_bloqueio', 'Bloqueio', 'BLO', true, 3),
  ('volei_areia', 'linha', 'volei_areia_recepcao', 'Recepção', 'REC', true, 4),
  ('volei_areia', 'linha', 'volei_areia_levantamento', 'Levantamento', 'LEV', true, 5),
  ('volei_areia', 'linha', 'volei_areia_defesa', 'Defesa', 'DEF', true, 6),
  ('volei_areia', 'linha', 'volei_areia_salto', 'Salto', 'SAL', true, 7),
  ('volei_areia', 'linha', 'volei_areia_visao_de_jogo', 'Visão de jogo', 'VIS', true, 8),
  ('volei_areia', 'linha', 'volei_areia_folego', 'Fôlego', 'FOL', false, 9),
  ('volei_areia', 'linha', 'volei_areia_colocacao', 'Colocação', 'COL', false, 10),
  ('basquete', 'linha', 'basquete_arremesso_de_3', 'Arremesso de 3', 'ATR', true, 1),
  ('basquete', 'linha', 'basquete_meia_distancia', 'Meia distância', 'MEI', true, 2),
  ('basquete', 'linha', 'basquete_finalizacao', 'Finalização', 'FIN', true, 3),
  ('basquete', 'linha', 'basquete_passe', 'Passe', 'PAS', true, 4),
  ('basquete', 'linha', 'basquete_controle_de_bola', 'Controle de bola', 'CON', true, 5),
  ('basquete', 'linha', 'basquete_defesa', 'Defesa', 'DEF', true, 6),
  ('basquete', 'linha', 'basquete_rebote', 'Rebote', 'REB', true, 7),
  ('basquete', 'linha', 'basquete_fisico', 'Físico', 'FIS', true, 8),
  ('basquete', 'linha', 'basquete_lance_livre', 'Lance livre', 'LLI', false, 9),
  ('basquete', 'linha', 'basquete_roubo_de_bola', 'Roubo de bola', 'ROU', false, 10),
  ('basquete', 'linha', 'basquete_toco', 'Toco', 'TOC', false, 11),
  ('basquete', 'linha', 'basquete_velocidade', 'Velocidade', 'VEL', false, 12),
  ('basquete', 'linha', 'basquete_salto', 'Salto', 'SAL', false, 13)
)
insert into public.skills (sport, kind, key, label, short, core, sort)
select n.sport, n.kind, n.key, n.label, n.short, n.core, n.sort
  from novas n
 where exists (select 1 from public.sports s where s.key = n.sport)
on conflict (key) do update set kind = excluded.kind, core = excluded.core, sort = excluded.sort, active = true;

-- Habilidade única de goleiro (modelo antigo) sai de uso; as notas já dadas ficam guardadas.
update public.skills set active = false, core = false, kind = 'goleiro'
 where key = 'goleiro' or key ~ '^[a-z0-9_]+_goleiro$';

-- Nota geral por jogador, grupo e time: média só das principais ativas, só de quem avaliou
-- todas as principais do grupo. Só agrega para membros do time (como team_skill_stats);
-- nenhuma nota individual sai daqui.
create function public.team_overall()
returns table (team_id uuid, user_id uuid, kind text, overall numeric, raters int)
language sql stable security definer set search_path = '' as $$
  with core as (
    select k.sport, k.kind, count(*)::int as n
      from public.skills k where k.core and k.active group by k.sport, k.kind
  ),
  per_rater as (
    select r.team_id, r.rated_id, r.rater_id, k.kind, avg(r.score) as score
      from public.peer_ratings r
      join public.teams t on t.id = r.team_id
      join public.skills k on k.key = r.skill and k.sport = t.sport and k.core and k.active
      join core c on c.sport = k.sport and c.kind = k.kind
     where public.active_uid() is not null and public.is_team_member(r.team_id)
     group by r.team_id, r.rated_id, r.rater_id, k.kind, c.n
    having count(*) = c.n
  )
  select team_id, rated_id, kind, avg(score), count(*)::int
    from per_rater group by team_id, rated_id, kind;
$$;
revoke execute on function public.team_overall() from public, anon;
grant execute on function public.team_overall() to authenticated;

commit;

notify pgrst, 'reload schema';
