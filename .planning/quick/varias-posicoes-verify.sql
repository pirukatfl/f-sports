-- F-sports · Várias posições por jogador: SQL de conferência da migration 20261226000000_varias_posicoes.sql.
--
-- Como usar (SQL Editor do Supabase, projeto usado pelo app):
--   * O editor mostra só o resultado da ÚLTIMA consulta: rode UM bloco por vez.
--   * Bloco 0 (ANTES de aplicar o arquivo): diz o que fazer agora. Só lê; não muda nada. A primeira linha do resultado
--     é a resposta. Rode de novo depois de colar o arquivo.
--   * Bloco 1 (DEPOIS do arquivo): tem de responder TUDO CERTO. Se vier uma lista, cada linha diz o que falta.
--     Também só lê. Ele serve de novo no futuro: toda tabela ou função nova tem de passar por ele.
--   * Nenhum resultado mostra e-mail de ninguém.


-- 0. Pré-voo, ANTES de aplicar o arquivo · só lê · esperado: a primeira linha diz "PODE APLICAR a 20261226000000_varias_posicoes.sql"
--    (qualquer outra primeira linha diz o que fazer antes)
with estado as (
  select current_setting('server_version_num')::int >= 150000 as versao,
         to_regprocedure('public.settle_game_mvp(uuid)') is not null as mvp,
         to_regprocedure('public.mvp_pending_games(uuid)') is not null as congelado,
         to_regclass('public.team_member_positions') is not null as posicoes
)
select 1 as ordem, 'O que fazer agora' as item,
       case when posicoes then 'JÁ APLICADA: rode o bloco 1'
            when not versao then 'PARE. Mande este resultado antes de aplicar o arquivo.'
            when not mvp then 'Aplique primeiro 20261223000000_mvp_da_partida.sql (e depois 20261224000000_mvp_congelado.sql) e rode este bloco de novo.'
            when not congelado then 'Aplique primeiro 20261224000000_mvp_congelado.sql e rode este bloco de novo.'
            else 'PODE APLICAR a 20261226000000_varias_posicoes.sql' end as resultado
  from estado
union all select 2, '20261223000000_mvp_da_partida.sql', case when mvp then 'aplicada' else 'FALTA APLICAR' end from estado
union all select 3, '20261224000000_mvp_congelado.sql', case when congelado then 'aplicada' else 'FALTA APLICAR' end from estado
union all select 4, '20261226000000_varias_posicoes.sql', case when posicoes then 'aplicada' else 'ainda não aplicada' end from estado
union all select 5, 'Versão do Postgres (15 ou mais)', case when versao then 'ok' else 'PARE' end from estado
order by ordem;


-- 1. Conferência, DEPOIS do arquivo · só lê · esperado: uma linha só, "TUDO CERTO"
--    (toda outra linha é um problema: tabela sem a regra "conta bloqueada", função que não confere bloqueio,
--    função aberta a quem não entrou na conta; e das posições: tabela gravável direto, regra de leitura aberta demais,
--    função ou gatilho que falta, gatilho aberto, principal repetida nas outras, sigla de outro esporte)
with funcoes as (
  select p.oid, p.prosecdef, p.prosrc, p.proname::text as nome, p.oid::regprocedure::text as assinatura
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
), problemas as (
  select 1 as ordem, 'tabela sem a regra de conta bloqueada: ' || t.tablename as problema
    from pg_tables t
   where t.schemaname = 'public' and not exists (
         select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename
            and p.policyname = 'conta bloqueada' and p.permissive = 'RESTRICTIVE')
  union all
  select 2, 'função que não confere bloqueio: ' || assinatura from funcoes
   where prosecdef and has_function_privilege('authenticated', oid, 'execute') and nome <> 'is_admin'
     and prosrc !~ '(active_uid|is_blocked|is_admin|is_team_owner|is_team_manager|is_team_member|lock_managed_game)\('
  union all
  select 3, 'função aberta para quem não entrou na conta: ' || assinatura from funcoes
   where prosecdef and has_function_privilege('anon', oid, 'execute')
     and nome not in ('is_team_member', 'is_team_owner', 'invite_preview')
  union all
  select 4, 'posições: falta a tabela team_member_positions (aplique 20261226000000_varias_posicoes.sql)'
   where to_regclass('public.team_member_positions') is null
  union all
  select 5, 'posições: falta a função set_member_positions(uuid,uuid,text,text[])'
   where to_regprocedure('public.set_member_positions(uuid,uuid,text,text[])') is null
  union all
  select 6, 'posições: set_member_positions aberta para quem não entrou na conta'
   where to_regprocedure('public.set_member_positions(uuid,uuid,text,text[])') is not null
     and (has_function_privilege('anon', 'public.set_member_positions(uuid,uuid,text,text[])', 'execute')
          or not has_function_privilege('authenticated', 'public.set_member_positions(uuid,uuid,text,text[])', 'execute'))
  union all
  select 7, 'posições: tabela gravável direto ou aberta a quem não entrou'
   where to_regclass('public.team_member_positions') is not null
     and (has_table_privilege('authenticated', 'public.team_member_positions', 'insert')
          or has_table_privilege('authenticated', 'public.team_member_positions', 'update')
          or has_table_privilege('authenticated', 'public.team_member_positions', 'delete')
          or has_table_privilege('anon', 'public.team_member_positions', 'select')
          or has_table_privilege('anon', 'public.team_member_positions', 'insert'))
  union all
  -- Só a leitura "do time ou admin". Tira da regra os pedaços permitidos; se sobrar algo, é outra regra.
  select 8, 'posições: regra fora do combinado: ' || p.policyname
    from pg_policies p
   where p.schemaname = 'public' and p.tablename = 'team_member_positions' and p.permissive = 'PERMISSIVE'
     and (p.cmd <> 'SELECT' or p.qual is null
          or regexp_replace(p.qual, 'is_team_member\(team_id\)|is_admin\(\)|public\.|or|[() ]', '', 'gi') <> '')
  union all
  select 9, 'posições: falta o gatilho drop_main_from_extras'
   where not exists (select 1 from pg_trigger t where t.tgname = 'drop_main_from_extras' and not t.tgisinternal)
  union all
  select 10, 'posições: função do gatilho aberta: drop_main_from_extras()'
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = 'drop_main_from_extras'
     and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
  union all
  select 11, 'posições: a principal também está nas outras (' || count(*) || ' jogadores)'
    from public.team_member_positions x
    join public.team_members m on m.team_id = x.team_id and m.user_id = x.user_id and m.position = x.position
  having count(*) > 0
  union all
  select 12, 'posições: sigla de outro esporte (' || count(*) || ' linhas)'
    from public.team_member_positions x
    join public.team_members m on m.team_id = x.team_id and m.user_id = x.user_id and m.sport <> x.sport
  having count(*) > 0
)
select ordem, problema as resultado from problemas
union all
select 0, 'TUDO CERTO' where not exists (select 1 from problemas)
order by ordem;
