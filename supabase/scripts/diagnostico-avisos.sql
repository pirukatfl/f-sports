-- F-sports: em que etapa o lembrete de um jogo parou. Rodar no SQL Editor do Supabase. Só lê; não mostra chaves nem
-- endereços de aparelho. Olha os jogos dos últimos 3 dias (não cancelados).
--
-- Como ler, de cima para baixo (a primeira linha que estiver errada é a causa):
--   1 agendador  = o job fsports-avisos existe e está ativo, e a última execução.
--   2 função     = respostas das últimas 6 horas: "sent" = aparelhos que aceitaram, "failed" = códigos de recusa.
--   3 jogo       = lembretes ligados no time? (desligados = nada é enviado)
--   4 pessoa     = resposta, lembretes parados por ela, aparelhos com avisos ligados e o que entrou na fila.
-- Aviso que falhou é apagado quando o jogo começa: depois disso ele aparece como "nada na fila".
with g as (
  select x.id, x.team_id, t.name, x.status, x.starts_at, x.created_at, coalesce(r.reminders, false) as reminders
    from public.team_games x
    join public.teams t on t.id = x.team_id
    left join public.team_rules r on r.team_id = x.team_id
   where x.status <> 'cancelled' and x.starts_at between now() - interval '3 days' and now() + interval '2 days'
), br as (
  select 'DD/MM HH24:MI' as f
)
select '1 agendador' as etapa, '' as quem,
       coalesce((select format('job %s, ativo: %s, última execução: %s %s', j.jobname, j.active,
                        coalesce(to_char(d.start_time at time zone 'America/Sao_Paulo', br.f), 'nunca'), coalesce(d.status, ''))
                   from cron.job j
                   left join lateral (select * from cron.job_run_details x where x.jobid = j.jobid order by x.start_time desc limit 1) d on true
                  where j.jobname = 'fsports-avisos'), 'NÃO AGENDADO') as detalhe
  from br
union all
select '2 função', '', format('%s respostas %s: %s', count(*), coalesce(h.status_code::text, 'sem resposta'), coalesce(left(h.content::text, 120), h.error_msg, ''))
  from net._http_response h
 group by h.status_code, left(h.content::text, 120), h.error_msg, h.content::text
union all
select '3 jogo', g.name, format('jogo %s (criado %s), situação %s, lembretes do time: %s',
         to_char(g.starts_at at time zone 'America/Sao_Paulo', br.f), to_char(g.created_at at time zone 'America/Sao_Paulo', br.f),
         g.status, case when g.reminders then 'LIGADOS' else 'DESLIGADOS' end)
  from g, br
union all
select '4 pessoa', format('%s · %s (%s)', g.name, p.name, m.role),
       format('jogo %s: resposta %s; parou lembretes: %s; aparelhos: %s%s; fila: %s',
         to_char(g.starts_at at time zone 'America/Sao_Paulo', br.f),
         coalesce((select a.answer from public.team_game_players a where a.game_id = g.id and a.user_id = m.user_id), 'nenhuma'),
         case when exists (select 1 from public.notice_prefs n where n.user_id = m.user_id and n.team_id = g.team_id and n.off) then 'sim' else 'não' end,
         (select count(*) from public.push_subscriptions s where s.user_id = m.user_id),
         coalesce((select ' (ligado em ' || to_char(min(s.created_at) at time zone 'America/Sao_Paulo', br.f) || ')'
                     from public.push_subscriptions s where s.user_id = m.user_id having count(*) > 0), ''),
         coalesce((select string_agg(format('%s %s', o.kind,
                            case when o.sent_at is not null then 'enviado ' || to_char(o.sent_at at time zone 'America/Sao_Paulo', br.f)
                                 else format('pendente, %s tentativas', o.tries) end), ', ' order by o.id)
                     from public.push_outbox o where o.game_id = g.id and o.user_id = m.user_id), 'nada'))
  from g
  join public.team_members m on m.team_id = g.team_id
  join public.profiles p on p.id = m.user_id
  cross join br
 where m.role in ('owner', 'manager')
    or exists (select 1 from public.push_subscriptions s where s.user_id = m.user_id)
 order by 1, 2, 3;
