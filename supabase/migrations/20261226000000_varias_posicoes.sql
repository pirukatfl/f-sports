-- F-sports: o jogador pode ter mais de uma posição.
-- Aplicar colando no SQL Editor do Supabase, depois de 20261224000000_mvp_congelado.sql. Não precisa colar duas vezes.
--
-- A posição principal continua em team_members.position (a que aparece no elenco e na ficha). As outras ("também
-- joga") ficam em team_member_positions, uma linha por sigla. Só set_member_positions grava as duas juntas:
--   * o próprio jogador, nas posições dele;
--   * o dono e os administradores do time (is_team_manager), nas de qualquer jogador do time;
--   * o admin do app, em qualquer time.
-- A sigla tem de ser do esporte do time e estar ativa; quem já tem uma posição desativada continua com ela.
-- O sorteio usa todas: a vaga do gol é de quem tem a sigla do goleiro entre as posições (regra só no app).
-- Ordem das travas: esporte, time, elenco (sem jogo).

begin;

do $$
begin
  if to_regprocedure('public.mvp_pending_games(uuid)') is null then
    raise exception 'Aplique primeiro 20261224000000_mvp_congelado.sql e cole este arquivo de novo.';
  end if;
end $$;

-- As outras posições do jogador no time. A principal nunca se repete aqui (set_member_positions e o gatilho abaixo).
-- Sair do time leva as linhas junto (cascade). A sigla aponta para positions como team_members.position.
create table public.team_member_positions (
  team_id  uuid not null,
  user_id  uuid not null,
  sport    text not null,
  position text not null,
  primary key (team_id, user_id, position),
  foreign key (team_id, user_id) references public.team_members (team_id, user_id) on delete cascade,
  foreign key (sport, position) references public.positions (sport, key)
);

alter table public.team_member_positions enable row level security;
-- O time lê (elenco, ficha, sorteio); o admin lê qualquer time. Ninguém grava direto: só set_member_positions.
create policy "time e admin veem as posições" on public.team_member_positions for select to authenticated
  using (public.is_team_member(team_id) or public.is_admin());
create policy "conta bloqueada" on public.team_member_positions as restrictive for all to authenticated
  using ((select not public.is_blocked()));
revoke insert, update, delete on public.team_member_positions from anon, authenticated;
revoke select on public.team_member_positions from anon;

-- Principal + outras, de uma vez. p_extra = as outras (null = nenhuma; a principal e repetidas são ignoradas).
-- 42501 = quem chama não é o jogador, nem quem administra o time, nem admin; P0002 = time ou jogador não existe mais;
-- 22023 = sem principal, sigla vazia ou posições demais; 23503 = sigla fora do esporte do time ou desativada (como a FK).
create function public.set_member_positions(p_team uuid, p_user uuid, p_main text, p_extra text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_sport text;
  v_main text;
  v_had text[];
  v_extra text[];
begin
  if not (coalesce(p_user = public.active_uid(), false) and public.is_team_member(p_team)
          or public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_main is null or p_main = '' or cardinality(coalesce(p_extra, '{}')) > 15
     or exists (select 1 from unnest(coalesce(p_extra, '{}')) x where x is null or x = '') then
    raise exception 'invalid_position' using errcode = '22023';
  end if;
  perform 1 from public.sports s where s.key = (select t.sport from public.teams t where t.id = p_team) for share;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  select m.sport, m.position into v_sport, v_main from public.team_members m
   where m.team_id = p_team and m.user_id = p_user for update;
  if not found then raise exception 'not_member' using errcode = 'P0002'; end if;

  v_had := array_append(array(select x.position from public.team_member_positions x
                                where x.team_id = p_team and x.user_id = p_user), v_main);
  v_extra := array(select distinct e from unnest(coalesce(p_extra, '{}')) e where e <> p_main order by e);
  -- Posição nova só se ativa no esporte; a que o jogador já tinha pode continuar mesmo desativada.
  if exists (select 1 from unnest(array_append(v_extra, p_main)) k
              where not exists (select 1 from public.positions p
                                 where p.sport = v_sport and p.key = k and (p.active or k = any (v_had)))) then
    raise exception 'invalid_position' using errcode = '23503';
  end if;

  update public.team_members set position = p_main where team_id = p_team and user_id = p_user;
  delete from public.team_member_positions
   where team_id = p_team and user_id = p_user and position <> all (v_extra);
  insert into public.team_member_positions (team_id, user_id, sport, position)
  select p_team, p_user, v_sport, e from unnest(v_extra) e
  on conflict do nothing;
end $$;
revoke execute on function public.set_member_positions(uuid, uuid, text, text[]) from public, anon;
grant execute on function public.set_member_positions(uuid, uuid, text, text[]) to authenticated;

-- A principal muda por outro caminho (set_lineup_slot preenche a vaga, ou o update direto de quem administra): se ela
-- era uma das outras, sai de lá. Gatilho não decide acesso: quem muda a principal é decidido em team_members.
create function public.drop_main_from_extras() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.position is not null then
    delete from public.team_member_positions
     where team_id = new.team_id and user_id = new.user_id and position = new.position;
  end if;
  return new;
end $$;
revoke execute on function public.drop_main_from_extras() from public, anon, authenticated;
create trigger drop_main_from_extras after update of position on public.team_members
  for each row when (new.position is distinct from old.position) execute function public.drop_main_from_extras();

commit;

notify pgrst, 'reload schema';
