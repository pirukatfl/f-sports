-- F-sports: "Notas abertas no time" passa a valer para quem administra o time. Ligado, o dono e os administradores do
-- time veem quem deu cada nota a cada jogador; o jogador comum deixa de ver quem o avaliou. Desligado, o time vê só as
-- médias. Aplicar colando no SQL Editor do Supabase, depois de 20261220000000_jogo_semanal.sql. Pode ser colada de novo.

begin;

do $$ begin
  if to_regprocedure('public.roll_team_games(uuid)') is null then
    raise exception 'Falta aplicar antes o arquivo 20261220000000_jogo_semanal.sql. Nada foi alterado.';
  end if;
end $$;

-- Mesmo formato de admin_player_ratings. Nada com o time fechado, para quem não administra o time (conta bloqueada não
-- conta) ou para quem não está no elenco.
create or replace function public.team_player_ratings(p_team uuid, p_rated uuid)
returns table (rater_id uuid, rater_name text, updated_at timestamptz, scores jsonb)
language sql stable security definer set search_path = '' as $$
  select r.rater_id, p.name, max(r.updated_at), jsonb_object_agg(r.skill, r.score)
    from public.teams t
    join public.peer_ratings r on r.team_id = t.id and r.rated_id = p_rated
    join public.profiles p on p.id = r.rater_id
   where t.id = p_team and t.ratings_visible and public.is_team_manager(p_team)
   group by r.rater_id, p.name
   order by p.name, r.rater_id;
$$;
revoke execute on function public.team_player_ratings(uuid, uuid) from public, anon;
grant execute on function public.team_player_ratings(uuid, uuid) to authenticated;

-- A leitura antiga (cada jogador via quem o avaliou) deixa de devolver notas. Fica vazia, e não apagada, para o app
-- antigo não quebrar enquanto a página nova não chega a todo mundo.
create or replace function public.my_team_ratings(p_team uuid)
returns table (rater_id uuid, rater_name text, updated_at timestamptz, scores jsonb)
language sql stable security definer set search_path = '' as $$
  select null::uuid, null::text, null::timestamptz, null::jsonb where false and public.is_team_member(p_team);
$$;

commit;

notify pgrst, 'reload schema';
