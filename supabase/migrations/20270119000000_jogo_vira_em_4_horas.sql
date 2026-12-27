-- F-sports: o jogo passa a "passado" 4 horas depois do horário (antes eram 12).
-- Aplicar colando no SQL Editor do Supabase, depois de 20270118000000_cancelar_recorrencia.sql. Pode colar de novo sem dano.
--
-- Um jogo às 20:00 só virava passado às 08:00 do dia seguinte: até lá a tela seguia mostrando o jogo que já acabou
-- ("Jogo de agora") e o jogo semanal só abria o da semana seguinte de manhã. game_phase é o único lugar dessa regra
-- (CLAUDE.md), então mudar aqui muda tudo junto:
--   * a virada do jogo semanal (roll_one_team_game, roll_team_games e o agendador de avisos) abre o próximo 4 h depois;
--   * dono, administradores do time e admin corrigem presença e placar, e cancelam, até 4 h depois do horário;
--   * o que tem prazo próprio não muda: voto de MVP (24 h, mvp_phase), noite de pelada, gols e passes (48 h), faltas e
--     chegada de quem administra (48 h, em set_arrival/set_no_show) e a nota rápida.
-- Sem tabela nem coluna nova; só o corpo da função. Jogo que já passou de 4 h mas não de 12 vira passado na hora, e o
-- semanal abre o da semana seguinte na próxima leitura ou no próximo ciclo de 5 minutos do agendador.

begin;

do $$
begin
  if to_regprocedure('public.game_phase(text,timestamptz)') is null then
    raise exception 'Aplique primeiro as migrations anteriores e cole este arquivo de novo.';
  end if;
end $$;

create or replace function public.game_phase(p_status text, p_starts_at timestamptz) returns text
language sql stable set search_path = '' as $$
  select case when p_status = 'closed' or now() >= p_starts_at + interval '4 hours' then 'past'
              when p_status = 'cancelled' then 'cancelled'
              when now() >= p_starts_at then 'started'
              else 'open' end;
$$;
revoke execute on function public.game_phase(text, timestamptz) from public, anon, authenticated;

commit;
