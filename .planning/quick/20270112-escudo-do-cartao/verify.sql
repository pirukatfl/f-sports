-- Conferência da 20270112 (escudo do cartão). Rode no SQL Editor; todas as linhas devem dar ok = true.
select 'colunas' as item, count(*) = 4 as ok
  from information_schema.columns
 where table_schema = 'public' and table_name = 'teams' and column_name in ('card_shape', 'card_fill', 'card_edge', 'card_text');
select 'set sem anon' as item, not has_function_privilege('anon', 'public.set_team_card_style(uuid,text,text,text,text)', 'execute') as ok;
select 'leitura sem anon' as item, not has_function_privilege('anon', 'public.team_card_style(uuid)', 'execute') as ok;
select 'padrão' as item, bool_and(card_shape = 'classico' and card_fill ~ '^#[0-9a-f]{6}$') as ok from public.teams;
