import { fresh, files, read, as, root, client } from './lib.mjs'; import { seed, U, T } from './seed.mjs';
const db = 'dteam'; const c = await fresh(db, files); await seed(c); await c.query(read('admin.sql'));
const E = {}; const run = async (k, n, p) => { try { const r = await k.query(n, p); E['ok'] = (E.ok || 0) + 1; return r; } catch (e) { E[e.code] = (E[e.code] || 0) + 1; } };
const ks = await Promise.all(Array.from({ length: 11 }, () => client(db)));
for (let i = 2; i <= 8; i++) await as(ks[i - 2], U(i)); await as(ks[7], U(20)); await as(ks[8], U(1));
// D-14: U9 e U10 são administradores do time em cada rodada e agem durante o apagar.
await as(ks[9], U(9)); await as(ks[10], U(10));
const end = Date.now() + 25000; let rounds = 0;
while (Date.now() < end) {
  const t = `3000${String(rounds).padStart(4, '0')}-0000-4000-8000-000000000001`; rounds++;
  await root(c);
  await c.query(`insert into public.teams (id,name,owner_id,sport) values ($1,'Time',$2,'futsal')`, [t, U(1)]);
  await c.query(`insert into public.team_members (team_id,user_id) select $1, id from public.profiles where id <> $2 and id <> $3 on conflict do nothing`, [t, U(1), U(20)]);
  await as(c, U(1)); for (const i of [9, 10]) await c.query('select public.set_team_manager($1,$2,true)', [t, U(i)]);
  const picks = JSON.stringify([...Array(5)].flatMap((_, i) => [{ user_id: U(1 + i), side: 1, slot: i + 1 }, { user_id: U(6 + i), side: 2, slot: i + 1 }]));
  await c.query(`select public.save_team_draw($1,'aleatorio',$2)`, [t, picks]);
  const g = (await c.query(`select public.open_team_game($1,(now() at time zone 'America/Sao_Paulo')+interval '3 days','Quadra',0) n`, [t])).rows[0].n;
  for (let i = 2; i <= 8; i++) { await as(c, U(i)); await c.query('select * from public.set_game_presence($1,$2,$3)', [g, U(i), 'line']); }
  await Promise.all([...Array(7)].map((_, i) => run(ks[i], 'delete from public.team_members where team_id=$1 and user_id=$2', [t, U(i + 2)]))
    .concat(run(ks[7], 'select public.admin_delete_team($1)', [t]), run(ks[8], `select public.save_team_draw($1,'aleatorio',$2)`, [t, picks]),
      run(ks[9], `select public.set_team_formation($1,'2-2')`, [t]), run(ks[10], 'select * from public.set_game_presence($1,$2,$3)', [g, U(11), 'out'])));
}
await root(c); const left = (await c.query('select (select count(*) from public.teams)::int t, (select count(*) from public.team_members)::int m, (select count(*) from public.team_games)::int g')).rows[0];
console.log('rodadas', rounds, E, 'restos', left); for (const k of ks) await k.end(); await c.end();
