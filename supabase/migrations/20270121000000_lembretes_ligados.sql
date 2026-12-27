-- F-sports: lembretes de jogo ligados por padrão em todos os times.
-- Aplicar colando no SQL Editor do Supabase, depois de 20270120000000_temporada.sql. Pode colar de novo sem dano
-- (colar de novo religa os times que desligaram).
--
-- Antes: time sem regra salva não mandava lembrete. Agora: manda, a não ser que quem administra desligue em "Regras".
-- Cada pessoa continua podendo parar os lembretes de um time no perfil. Os times que já tinham regra salva ficam ligados.

begin;

do $$
begin
  if to_regprocedure('public.queue_due_notices()') is null then
    raise exception 'Aplique primeiro as migrations anteriores (até 20270117000000). Nada foi alterado.';
  end if;
end $$;

alter table public.team_rules alter column reminders set default true;
update public.team_rules set reminders = true, updated_at = now() where not reminders;

-- O corpo é o de 20270117000000_regras_da_pelada.sql; só muda quem tem lembrete: sem linha em team_rules, tem.
create or replace function public.queue_due_notices() returns int
language plpgsql security definer set search_path = '' as $$
declare
  t uuid;
  v_at timestamptz := public.notice_send_at(now());
  v_n int;
  v_total int;
begin
  for t in select x.team_id from (select distinct on (g.team_id) g.team_id, g.weekly, g.status, g.starts_at
                                    from public.team_games g order by g.team_id, g.created_at desc) x
            where x.weekly and public.game_phase(x.status, x.starts_at) = 'past' order by 1
  loop
    perform public.roll_one_team_game(t);
  end loop;

  -- 24 horas antes: quem ainda não respondeu.
  insert into public.push_outbox (user_id, game_id, kind, send_after)
  select m.user_id, g.id, 'lembrete24', v_at
    from public.team_games g
    left join public.team_rules r on r.team_id = g.team_id
    join public.team_members m on m.team_id = g.team_id
   where coalesce(r.reminders, true) and g.status = 'open' and now() >= g.starts_at - interval '24 hours' and now() < g.starts_at - interval '3 hours'
     and v_at < g.starts_at
     and not exists (select 1 from public.team_game_players p where p.game_id = g.id and p.user_id = m.user_id)
     and not exists (select 1 from public.notice_prefs n where n.user_id = m.user_id and n.team_id = g.team_id and n.off)
  on conflict do nothing;
  get diagnostics v_total = row_count;

  -- 24 horas antes: quem administra (e já respondeu) recebe o lembrete de mandar a lista no grupo.
  insert into public.push_outbox (user_id, game_id, kind, send_after)
  select m.user_id, g.id, 'grupo', v_at
    from public.team_games g
    left join public.team_rules r on r.team_id = g.team_id
    join public.team_members m on m.team_id = g.team_id and m.role in ('owner', 'manager')
   where coalesce(r.reminders, true) and g.status = 'open' and now() >= g.starts_at - interval '24 hours' and now() < g.starts_at - interval '3 hours'
     and v_at < g.starts_at
     and exists (select 1 from public.team_game_players p where p.game_id = g.id and p.user_id = m.user_id)
     and not exists (select 1 from public.push_outbox o
                      where o.game_id = g.id and o.user_id = m.user_id and o.kind = 'lembrete24')
     and not exists (select 1 from public.notice_prefs n where n.user_id = m.user_id and n.team_id = g.team_id and n.off)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- 3 horas antes: quem tem vaga.
  insert into public.push_outbox (user_id, game_id, kind, send_after)
  select q.user_id, g.id, 'lembrete3', v_at
    from public.team_games g
    left join public.team_rules r on r.team_id = g.team_id
    cross join lateral public.game_queue(g.id) q
   where coalesce(r.reminders, true) and g.status = 'open' and now() >= g.starts_at - interval '3 hours' and v_at < g.starts_at
     and q.wait = 0
     and not exists (select 1 from public.notice_prefs n where n.user_id = q.user_id and n.team_id = g.team_id and n.off)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- Passou o prazo da prioridade: quem estava esperando e ganhou vaga fica sabendo.
  insert into public.push_outbox (user_id, game_id, kind, send_after)
  select p.user_id, g.id, 'vaga', v_at
    from public.team_games g
    cross join lateral public.game_queue(g.id) q
    join public.team_game_players p on p.game_id = g.id and p.user_id = q.user_id
   where g.status = 'open' and g.priority_until <= now() and g.priority_until > now() - interval '12 hours' and not p.regular
     and v_at < g.starts_at and q.wait = 0
     and p.answered_at < g.priority_until
     and not exists (select 1 from public.notice_prefs n where n.user_id = p.user_id and n.team_id = g.team_id and n.off)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_total + v_n;
end $$;
revoke execute on function public.queue_due_notices() from public, anon, authenticated;
grant execute on function public.queue_due_notices() to service_role;

commit;
