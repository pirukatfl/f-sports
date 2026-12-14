import { fresh, files, read, as, root, code } from './lib.mjs'; import { seed, U, T } from './seed.mjs';
const A = read('admin.sql');
const a = await fresh('dold', files), b = await fresh('dnew', files);
await seed(a); await seed(b); await b.query(A);
const st = async (c) => { await root(c); return JSON.stringify((await c.query('select user_id,role,side,slot,position,number from public.team_members order by user_id')).rows); };
let seedN = 7; const rnd = (n) => (seedN = (seedN * 48271) % 2147483647) % n;
let diffs = 0, errs = {}, n = 3000;
for (let k = 0; k < n; k++) {
  const who = rnd(30) === 0 ? U(2 + rnd(5)) : U(1);
  const user = rnd(25) === 0 ? U(17) : U(1 + rnd(14));
  const slot = rnd(5) === 0 ? null : rnd(30) === 0 ? 9 : 1 + rnd(5);
  const side = rnd(30) === 0 ? 3 : 1 + rnd(2);
  const three = side === 1 && rnd(2) === 0;
  const q = three ? ['select public.set_lineup_slot(p_team=>$1,p_user=>$2,p_slot=>$3)', [T, user, slot]] : ['select public.set_lineup_slot(p_team=>$1,p_user=>$2,p_slot=>$3,p_side=>$4)', [T, user, slot, side]];
  const r = [];
  for (const c of [a, b]) { await as(c, who); r.push((await code(c.query(...q)))); }
  const s = [await st(a), await st(b)];
  if (r[0] !== r[1] || s[0] !== s[1]) { diffs++; if (diffs < 8) console.log('DIFF', who === U(1) ? 'dono' : 'membro', user.slice(-2), slot, side, r); }
  errs[r[1]] = (errs[r[1]] || 0) + 1;
  if (k % 97 === 0) for (const c of [a, b]) await c.query('update public.team_members set position=null where user_id=$1', [U(1 + (k % 14))]);
  if (k % 251 === 0) for (const c of [a, b]) await c.query('update public.teams set formation=$1', [['2-2', '1-2-1', '3-1'][k % 3]]);
}
console.log('chamadas', n, 'diferenças', diffs, errs);
console.log('guarda:', (await b.query(read('guard.sql'))).rows, 'assinaturas:', (await b.query("select oid::regprocedure::text as f from pg_proc where proname in ('set_lineup_slot','save_team_draw')")).rows.map((x) => x.f));
console.log('guarda antes da migration (amostra):', (await a.query(read('guard.sql'))).rows.length);
// admin escala
await as(b, U(20)); console.log('admin escala:', await code(b.query('select public.set_lineup_slot($1,$2,2,2)', [T, U(5)])), 'null side', await code(b.query('select public.set_lineup_slot($1,$2,2,null)', [T, U(5)])));
console.log('admin em teams:', (await b.query('select count(*)::int n from public.teams')).rows[0].n);
await a.end(); await b.end();
