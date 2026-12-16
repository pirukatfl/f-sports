// Notas novas contra as funções que travam o time e depois o elenco (set_team_manager, set_lineup_slot, admin_set_team_owner).
// Sem o gatilho lock_rating_team, o estresse de 90 s mostrou 40P01 de vez em quando. Uso: node race2.mjs [segundos].
import { fresh, files, as, client, applyBase, applyNew } from './lib.mjs'; import { seed, U, T } from './seed.mjs';
const secs = Number(process.argv[2] ?? 30);
const R = (n) => Math.floor(Math.random() * n);
for (const [titulo, apply, db] of [['SEM o gatilho lock_rating_team', applyBase, 'race20'], ['COM o gatilho lock_rating_team', applyNew, 'race21']]) {
  const c = await fresh(db, files); await seed(c); await apply(c);
  await as(c, U(1)); for (const i of [2, 3]) await c.query('select public.set_team_manager($1,$2,true)', [T, U(i)]);
  const E = {}; let ops = 0; const end = Date.now() + secs * 1000;
  const work = [
    async (k) => { const r = 2 + R(8); let d = 2 + R(8); if (d === r) d = r === 9 ? 2 : r + 1; await as(k, U(r)); await k.query(`insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score) values ($1,$2,$3,$4,$5) on conflict (team_id, rater_id, rated_id, skill) do update set score = excluded.score`, [T, U(r), U(d), ['chute', 'passe', 'drible'][R(3)], 40 + R(60)]); },
    async (k) => { await as(k, U(20)); await k.query('select public.set_team_manager($1,$2,$3)', [T, U(2 + R(6)), R(2) === 0]); },
    async (k) => { await as(k, U(1)); await k.query('select public.set_team_manager($1,$2,$3)', [T, U(4 + R(5)), R(2) === 0]); },
    async (k) => { await as(k, U(1)); await k.query('select public.set_lineup_slot($1,$2,$3,$4)', [T, U(2 + R(8)), R(4) ? 1 + R(5) : null, 1 + R(2)]); },
    async (k) => { await as(k, U(20)); await k.query('select public.admin_set_team_owner($1,$2)', [T, U(1 + R(8))]); },
  ];
  const weight = [0, 0, 0, 0, 0, 0, 1, 2, 3, 4]; // seis trabalhadores de nota, quatro de função
  await Promise.all(weight.map(async (w) => { const k = await client(db); while (Date.now() < end) { try { await work[w](k); ops++; } catch (e) { E[e.code] = (E[e.code] || 0) + 1; } } await k.end(); }));
  console.log(`${titulo}: ${secs} s, ${ops} chamadas que deram certo, erros ${JSON.stringify(E)}`);
  await c.end();
}
