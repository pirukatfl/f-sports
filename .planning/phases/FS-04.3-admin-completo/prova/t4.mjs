// Bloco 1 antes, depois, e sabotado de cada jeito que ele precisa apontar (tabela, função, notas).
import { fresh, files, read, applyNew } from './lib.mjs'; import { seed } from './seed.mjs';
const c = await fresh('p4', files); await seed(c); const q = read('after.sql');
const show = async (t) => { const r = (await c.query(q)).rows; console.log(t, r.length, r.slice(0, 6).map((x) => x.resultado)); };
await c.query("create function public.rls_auto() returns event_trigger language plpgsql security definer as 'begin end'");
await show('antes'); await applyNew(c); await show('depois');
console.log('regras de peer_ratings:', (await c.query("select policyname, permissive, cmd, qual from pg_policies where tablename='peer_ratings' order by 1")).rows.map((r) => `${r.policyname}|${r.permissive}|${r.cmd}|${r.qual}`));
const sab = async (t, sql, undo) => { await c.query('begin'); await c.query(sql); await show(t); await c.query('rollback'); };
await sab('tabela e função novas', "create table public.nova (id int); create function public.nova_fn() returns int language sql security definer as 'select 1'");
await sab('notas visíveis ao time', 'create policy "notas do time" on public.peer_ratings for select to authenticated using (public.is_team_member(team_id))');
await sab('notas recebidas sem chave', 'create policy "notas recebidas" on public.peer_ratings for select to authenticated using (rated_id = auth.uid())');
await sab('my_team_ratings sem a chave', `create or replace function public.my_team_ratings(p_team uuid)
returns table (rater_id uuid, rater_name text, updated_at timestamptz, scores jsonb)
language sql stable security definer set search_path = '' as $$
  select r.rater_id, p.name, max(r.updated_at), jsonb_object_agg(r.skill, r.score)
    from public.peer_ratings r join public.profiles p on p.id = r.rater_id
   where r.team_id = p_team and r.rated_id = (select public.active_uid()) and public.is_team_member(p_team)
   group by r.rater_id, p.name; $$`);
await sab('my_team_ratings de qualquer pessoa', `create or replace function public.my_team_ratings(p_team uuid)
returns table (rater_id uuid, rater_name text, updated_at timestamptz, scores jsonb)
language sql stable security definer set search_path = '' as $$
  select r.rater_id, p.name, max(r.updated_at), jsonb_object_agg(r.skill, r.score)
    from public.teams t join public.peer_ratings r on r.team_id = t.id join public.profiles p on p.id = r.rater_id
   where t.id = p_team and t.ratings_visible and public.is_team_member(p_team)
   group by r.rater_id, p.name; $$`);
await sab('prévia do convite sem bloqueio', `create or replace function public.invite_preview(invite uuid)
returns table (team_name text, sport_label text, inviter_name text, inviter_avatar text, members int)
language sql stable security definer set search_path = '' as $$ select null::text, null::text, null::text, null::text, 0 $$`);
await c.end();
