-- F-sports: a votação do MVP dura 24 horas, contadas a partir do horário do jogo (antes fechava à meia-noite de Brasília).
-- Aplicar colando no SQL Editor do Supabase, depois de 20261224000000_mvp_congelado.sql. Pode ser colado de novo sem efeito.
--
-- Só muda mvp_vote_end: mvp_phase, vote_mvp, settle_team_mvps, mvp_pending_games e team_mvp já chamam essa função, então
-- a janela, a apuração e os gatilhos acompanham sozinhos. Jogos já apurados não mudam. Um jogo que fechou à meia-noite
-- mas ainda não foi apurado volta a ficar aberto até completar 24 horas.

begin;

do $$ begin
  if to_regprocedure('public.mvp_vote_end(timestamptz)') is null then
    raise exception 'Aplique primeiro 20261223000000_mvp_da_partida.sql. Nada foi alterado.';
  end if;
end $$;

create or replace function public.mvp_vote_end(p_starts_at timestamptz) returns timestamptz
language sql immutable set search_path = '' as $$
  select p_starts_at + interval '24 hours';
$$;

commit;

notify pgrst, 'reload schema';
