import { fresh, files, read, as, root, code, applyNew } from './lib.mjs'; import { seed, U, T } from './seed.mjs';
const a = await fresh('dold', files), b = await fresh('dnew', files);
await a.query(read('20261218000000_primeira_versao.sql')); await seed(a); await seed(b); await applyNew(b);
const st = async (c) => { await root(c); return JSON.stringify((await c.query("select user_id,replace(role,'manager','member') role,side,slot,position,number from public.team_members order by user_id")).rows); };
let seedN = 7; const rnd = (n) => (seedN = (seedN * 48271) % 2147483647) % n;
let diffs = 0, errs = {}, n = 3000;
// D-14: na segunda metade, no banco novo quem escala é U3, administrador do time; no antigo continua o dono. O resultado tem de ser o mesmo.
const run = async (from, to) => { for (let k = from; k < to; k++) {
  const boss = k >= n / 2;
  const pick = rnd(30) === 0 ? U(4 + rnd(3)) : null;
  const user = rnd(25) === 0 ? U(17) : U(1 + rnd(14));
  const slot = rnd(5) === 0 ? null : rnd(30) === 0 ? 9 : 1 + rnd(5);
  const side = rnd(30) === 0 ? 3 : 1 + rnd(2);
  const three = side === 1 && rnd(2) === 0;
  const q = three ? ['select public.set_lineup_slot(p_team=>$1,p_user=>$2,p_slot=>$3)', [T, user, slot]] : ['select public.set_lineup_slot(p_team=>$1,p_user=>$2,p_slot=>$3,p_side=>$4)', [T, user, slot, side]];
  const r = [];
  for (const c of [a, b]) { await as(c, pick ?? (boss && c === b ? U(3) : U(1))); r.push((await code(c.query(...q)))); }
  const s = [await st(a), await st(b)];
  if (r[0] !== r[1] || s[0] !== s[1]) { diffs++; if (diffs < 8) console.log('DIFF', pick ? 'membro' : boss ? 'administrador do time' : 'dono', user.slice(-2), slot, side, r); }
  errs[r[1]] = (errs[r[1]] || 0) + 1;
  if (k % 97 === 0) for (const c of [a, b]) await c.query('update public.team_members set position=null where user_id=$1', [U(1 + (k % 14))]);
  if (k % 251 === 0) for (const c of [a, b]) await c.query('update public.teams set formation=$1', [['2-2', '1-2-1', '3-1'][k % 3]]);
} };
await run(0, n / 2);
await as(b, U(1)); await b.query('select public.set_team_manager($1,$2,true)', [T, U(3)]); await root(b);
await run(n / 2, n);
console.log('chamadas', n, '(metade com o administrador do time)', 'diferenças', diffs, errs);
console.log('guarda:', (await b.query(read('guard.sql'))).rows, 'assinaturas:', (await b.query("select oid::regprocedure::text as f from pg_proc where proname in ('set_lineup_slot','save_team_draw')")).rows.map((x) => x.f));
console.log('guarda antes da migration (amostra):', (await a.query(read('guard.sql'))).rows.length);
// admin escala
await as(b, U(20)); console.log('admin escala:', await code(b.query('select public.set_lineup_slot($1,$2,2,2)', [T, U(5)])), 'null side', await code(b.query('select public.set_lineup_slot($1,$2,2,null)', [T, U(5)])));
console.log('admin em teams:', (await b.query('select count(*)::int n from public.teams')).rows[0].n);
await a.end(); await b.end();
