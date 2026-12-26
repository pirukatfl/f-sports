-- F-sports · Fase 17 (Temporada): conferência ANTES de construir. Só leitura, pode rodar quantas vezes quiser.
-- A retrospectiva só aparece para time com 8 jogos ou mais; sem nenhum time assim, a fase espera.
select count(*) filter (where jogos >= 8) as times_com_8_jogos_ou_mais,
       count(*)                           as times_com_algum_jogo,
       coalesce(max(jogos), 0)            as maior_numero_de_jogos
  from (select team_id, count(*) as jogos
          from public.team_games
         where status <> 'cancelled' and starts_at <= now()
         group by team_id) t;
