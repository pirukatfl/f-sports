// Pré-voo (bloco 0) e trava do topo da admin e da nova 20261218000000, em cada estado do banco.
import { fresh, files, read, code } from './lib.mjs';
import { seed, U, T } from './seed.mjs';
const A = read('04.3-admin.sql'), M = read('04.3-modo_dois_times.sql'), O = read('20261218000000_primeira_versao.sql'), P = read('preflight.sql');
const pre = async (c, t) => { const r = await c.query(P); console.log(`[${t}]`, r.rows.map((x) => x.resultado).join(' | ')); };
const nothing = async (c) => (await c.query(`select to_regclass('public.blocked_users') is null as sem_admin,
  not exists (select 1 from information_schema.columns where table_name = 'teams' and column_name = 'ratings_visible') as sem_coluna`)).rows[0];
const quiet = async (c) => { try { await c.query('rollback'); } catch { /* nada aberto */ } };
const without = (re) => files.filter((f) => !re.test(f));
for (const [t, l] of [['sem dois_times e quadras', without(/dois_times|quadras/)], ['sem quadras', without(/quadras/)],
  ['sem dois_times', without(/dois_times/)], ['sem convite_preview', without(/convite_preview/)]]) {
  const c = await fresh('p1', l); await pre(c, t);
  const r = await code(c.query(A)); await quiet(c); console.log('  colar a admin:', r, JSON.stringify(await nothing(c))); await c.end();
}
{
  const c = await fresh('p1', files); await seed(c);
  await pre(c, 'pronto');
  { const r = await code(c.query(M)); await quiet(c); console.log('  colar a 20261218 antes da admin:', r, JSON.stringify(await nothing(c))); }
  console.log('  colar a admin:', await code(c.query(A))); await quiet(c);
  await pre(c, 'depois da admin');
  console.log('  colar a admin de novo:', await code(c.query(A))); await quiet(c);
  console.log('  colar a 20261218:', await code(c.query(M))); await quiet(c);
  await pre(c, 'depois das duas');
  console.log('  colar a 20261218 de novo:', await code(c.query(M))); await quiet(c);
  await pre(c, 'de novo');
  await c.end();
}
{
  // A primeira versão da 20261218000000 aplicada antes da admin (o app no main já lê teams.lineup_two).
  const c = await fresh('p1', files); await seed(c); await c.query(O);
  await c.query('update public.teams set lineup_two = true where id = $1', [T]);
  await pre(c, 'versão anterior da 20261218 antes da admin');
  console.log('  colar a admin:', await code(c.query(A))); await quiet(c);
  await pre(c, 'depois da admin');
  console.log('  colar a nova 20261218:', await code(c.query(M))); await quiet(c);
  await pre(c, 'depois');
  const r = (await c.query(`select (select lineup_two from public.teams where id = $1) as modo_guardado,
    (select prosrc ~ 'is_team_manager' from pg_proc where oid = 'public.set_lineup_two(uuid,boolean)'::regprocedure) as aceita_administrador`, [T])).rows[0];
  console.log('  ', JSON.stringify(r), 'bloco 1:', (await c.query(read('after.sql'))).rows.map((x) => x.resultado).join(' | '));
  await c.end();
}
