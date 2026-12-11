-- F-sports: habilidades. Esportes, notas inteiras de 40 a 99, notas dos colegas anônimas
-- e regras de quem avalia quem.
-- Aplicar colando no SQL Editor do Supabase (ou supabase db push).
-- Antes de aplicar, rode o pré-voo de .planning/phases/03-habilidades/03-verify.sql.
--
-- Ordem (tudo em uma transação):
--   1. tabela de esportes (só futsal por enquanto); habilidades e times passam a ter esporte,
--      habilidades ganham código curto e o dono só pode renomear o time;
--   2. notas passam para a escala 40-99 (notas antigas de 1 a 10 são convertidas) e somem as
--      notas de habilidade que não é do esporte do time;
--   3. cada um lê só as notas que deu; as médias por time saem de uma função que só agrega
--      para membros do time; gravar e editar nota exigem autor, colega do time e habilidade
--      do esporte do time.

begin;

-- ───────── 1. Esportes ─────────
-- sports.key e skills.key são chaves estáveis: nunca renomear (as notas referenciam skills.key).
create table public.sports (
  key    text primary key check (key ~ '^[a-z][a-z0-9_]{1,29}$'),
  label  text not null check (char_length(label) between 2 and 40),
  sort   smallint not null default 0
);
insert into public.sports (key, label, sort) values ('futsal', 'Futsal', 1);
alter table public.sports enable row level security;
create policy "esportes públicos" on public.sports for select to authenticated using (true);
grant select on public.sports to authenticated;

-- As 7 habilidades existentes ficam no futsal; novas habilidades precisam dizer o esporte.
alter table public.skills add column sport text not null default 'futsal' references public.sports;
alter table public.skills alter column sport drop default;
alter table public.skills add column short text check (short ~ '^[A-Z]{2,4}$');
update public.skills s set short = v.short
  from (values ('chute','CHU'), ('passe','PAS'), ('drible','DRI'), ('marcacao','MAR'),
               ('velocidade','VEL'), ('fisico','FIS'), ('goleiro','GOL')) as v(key, short)
 where s.key = v.key;

-- Todo time é de futsal; o dono continua renomeando, mas não troca o esporte.
alter table public.teams add column sport text not null default 'futsal' references public.sports;
revoke update on public.teams from anon, authenticated;
grant update (name) on public.teams to authenticated;

-- ───────── 2. Escala 40-99 ─────────
-- Os checks antigos saem antes da conversão (senão o update falha); 9.0 evita divisão inteira.
-- 1 -> 40, 5 -> 66, 10 -> 99.
alter table public.self_ratings drop constraint self_ratings_score_check;
alter table public.peer_ratings drop constraint peer_ratings_score_check;
update public.self_ratings set score = 40 + round((score - 1) * 59 / 9.0);
update public.peer_ratings set score = 40 + round((score - 1) * 59 / 9.0);
alter table public.self_ratings add constraint self_ratings_score_check check (score between 40 and 99);
alter table public.peer_ratings add constraint peer_ratings_score_check check (score between 40 and 99);

-- Apaga notas de habilidade que não é do esporte do time (normalmente nenhuma).
delete from public.peer_ratings r
 where not exists (select 1 from public.teams t join public.skills k on k.sport = t.sport
                    where t.id = r.team_id and k.key = r.skill);

-- ───────── 3. Notas anônimas ─────────
-- Cada um lê só as notas que deu (para poder editar).
drop policy "notas visíveis ao time" on public.peer_ratings;
create policy "vejo as notas que dei" on public.peer_ratings for select to authenticated
  using (rater_id = auth.uid());

-- Gravar e editar: autor é quem chama, os dois são do time e a habilidade é do esporte do time.
drop policy "avalia colega do time" on public.peer_ratings;
create policy "avalia colega do time" on public.peer_ratings for insert to authenticated
  with check (
    rater_id = auth.uid()
    and public.is_team_member(peer_ratings.team_id)
    and exists (select 1 from public.team_members m
                 where m.team_id = peer_ratings.team_id and m.user_id = peer_ratings.rated_id)
    and exists (select 1 from public.teams t join public.skills k on k.sport = t.sport
                 where t.id = peer_ratings.team_id and k.key = peer_ratings.skill)
  );

drop policy "edita a própria nota" on public.peer_ratings;
create policy "edita a própria nota" on public.peer_ratings for update to authenticated
  using (rater_id = auth.uid())
  with check (
    rater_id = auth.uid()
    and public.is_team_member(peer_ratings.team_id)
    and exists (select 1 from public.team_members m
                 where m.team_id = peer_ratings.team_id and m.user_id = peer_ratings.rated_id)
    and exists (select 1 from public.teams t join public.skills k on k.sport = t.sport
                 where t.id = peer_ratings.team_id and k.key = peer_ratings.skill)
  );

-- Médias e votos de todas as notas, só dos times de quem chama; nenhuma nota individual sai daqui.
-- A média não é arredondada: o app arredonda uma vez na exibição.
-- O linter do Supabase lista esta função como "security definer function executable" (WARN)
-- de propósito, como is_team_member.
drop view public.team_skill_averages;
create function public.team_skill_stats()
returns table (team_id uuid, user_id uuid, skill text, avg_score numeric, votes int)
language sql stable security definer set search_path = '' as $$
  select r.team_id, r.rated_id, r.skill, avg(r.score), count(*)::int
    from public.peer_ratings r
   where exists (select 1 from public.team_members m
                  where m.team_id = r.team_id and m.user_id = auth.uid())
   group by r.team_id, r.rated_id, r.skill;
$$;
revoke execute on function public.team_skill_stats() from public, anon;
grant execute on function public.team_skill_stats() to authenticated;

-- Mesmo nome e colunas de antes; roda com os direitos de quem consulta.
create view public.team_skill_averages with (security_invoker = true) as
  select team_id, user_id, skill, avg_score, votes from public.team_skill_stats();
revoke all on public.team_skill_averages from anon, authenticated;
grant select on public.team_skill_averages to authenticated;

commit;

-- Fora da transação: faz o PostgREST enxergar a tabela, as colunas e a view novas na hora.
notify pgrst, 'reload schema';
