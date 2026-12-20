-- F-sports: habilidade de goleiro (e de líbero) só para quem joga nessa posição como PRINCIPAL.
-- Quem não tem GOL como posição principal no time não vê, não se autoavalia e não recebe nota das
-- habilidades de goleiro; "também joga" (team_member_positions) não conta. Mesma regra para o líbero do vôlei.
-- Habilidade de linha vale para todos. Notas já dadas ficam guardadas (só deixam de aparecer e de contar).
-- Aplicar depois da 20261227000000_habilidades_por_esporte.sql.

begin;

-- Sigla da posição de goleiro / líbero de um esporte (null se não houver).
-- Goleiro: a sugestão da vaga 1 (como goalkeeperKey no app), ou a posição cujo nome começa com "goleir".
create function public.role_position(p_sport text, p_kind text) returns text
language sql stable set search_path = '' as $$
  select case p_kind
    when 'goleiro' then
      (select coalesce(
         (select ss.position from public.sport_slots ss where ss.sport = p_sport and ss.slot = 1),
         (select p.key from public.positions p
           where p.sport = p_sport and lower(p.label) like 'goleir%' order by p.sort, p.key limit 1))
        where exists (select 1 from public.sports s where s.key = p_sport and s.has_goalkeeper))
    when 'libero' then
      (select p.key from public.positions p
        where p.sport = p_sport and translate(lower(p.label), 'í', 'i') like 'libero%' order by p.sort, p.key limit 1)
  end;
$$;

-- A habilidade vale para quem tem essa posição principal? Linha vale para todos.
create function public.skill_fits(p_sport text, p_position text, p_skill text) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(
    (select k.kind = 'linha'
         or (p_position is not null and p_position = public.role_position(p_sport, k.kind))
       from public.skills k where k.key = p_skill and k.sport = p_sport),
    false);
$$;

-- Habilidades ativas que valem para cada jogador do time (o app só mostra e só grava essas).
create function public.team_fitting_skills(p_team uuid) returns table (user_id uuid, skill text)
language sql stable set search_path = '' as $$
  select m.user_id, k.key
    from public.team_members m
    join public.teams t on t.id = m.team_id
    join public.skills k on k.sport = t.sport and k.active
   where m.team_id = p_team
     and public.is_team_member(p_team)
     and public.skill_fits(t.sport, m.position, k.key);
$$;
revoke execute on function public.role_position(text, text), public.skill_fits(text, text, text),
  public.team_fitting_skills(uuid) from public, anon;
grant execute on function public.role_position(text, text), public.skill_fits(text, text, text),
  public.team_fitting_skills(uuid) to authenticated;

-- Nota de colega: a habilidade tem de valer para a posição principal de quem recebe.
drop policy "avalia colega do time" on public.peer_ratings;
create policy "avalia colega do time" on public.peer_ratings for insert to authenticated
  with check (
    rater_id = auth.uid()
    and public.is_team_member(peer_ratings.team_id)
    and exists (select 1 from public.team_members m
                  join public.teams t on t.id = m.team_id
                  join public.skills k on k.sport = t.sport and k.active
                 where m.team_id = peer_ratings.team_id and m.user_id = peer_ratings.rated_id
                   and k.key = peer_ratings.skill and public.skill_fits(t.sport, m.position, k.key))
  );
drop policy "edita a própria nota" on public.peer_ratings;
create policy "edita a própria nota" on public.peer_ratings for update to authenticated
  using (rater_id = auth.uid())
  with check (
    rater_id = auth.uid()
    and public.is_team_member(peer_ratings.team_id)
    and exists (select 1 from public.team_members m
                  join public.teams t on t.id = m.team_id
                  join public.skills k on k.sport = t.sport and k.active
                 where m.team_id = peer_ratings.team_id and m.user_id = peer_ratings.rated_id
                   and k.key = peer_ratings.skill and public.skill_fits(t.sport, m.position, k.key))
  );

-- Autoavaliação: habilidade de linha vale sempre; de goleiro/líbero só com a posição principal em algum time do esporte.
drop policy "autoavaliação própria" on public.self_ratings;
create policy "autoavaliação própria" on public.self_ratings for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.skills k
                 where k.key = self_ratings.skill
                   and (k.kind = 'linha'
                        or exists (select 1 from public.team_members m
                                    where m.user_id = auth.uid() and m.sport = k.sport
                                      and public.skill_fits(k.sport, m.position, k.key))))
  );

-- Nota geral: só conta quem recebeu a nota na posição certa (nota de quem deixou de ser goleiro some da conta).
create or replace function public.team_overall()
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
      join public.team_members m on m.team_id = r.team_id and m.user_id = r.rated_id
      join public.skills k on k.key = r.skill and k.sport = t.sport and k.core and k.active
      join core c on c.sport = k.sport and c.kind = k.kind
     where public.active_uid() is not null and public.is_team_member(r.team_id)
       and public.skill_fits(t.sport, m.position, k.key)
     group by r.team_id, r.rated_id, r.rater_id, k.kind, c.n
    having count(*) = c.n
  )
  select team_id, rated_id, kind, avg(score), count(*)::int
    from per_rater group by team_id, rated_id, kind;
$$;

commit;

notify pgrst, 'reload schema';
