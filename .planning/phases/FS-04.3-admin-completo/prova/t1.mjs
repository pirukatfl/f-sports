import { existsSync } from 'node:fs';
import { fresh, files, read, code } from './lib.mjs';
const A = read('admin.sql'), P = read('preflight.sql');
const pre = async (c, t) => { const r = await c.query(P); console.log(`[${t}]`, r.rows.map((x) => x.resultado).join(' | ')); };
const noSide = files.filter((f) => !/dois_times|quadras/.test(f)), noQuadras = files.filter((f) => !/quadras/.test(f)), noDois = files.filter((f) => !/dois_times/.test(f));
for (const [t, l] of [['sem as duas', noSide], ['sem quadras', noQuadras], ['sem dois_times', noDois], ['todas', files]]) {
  const c = await fresh('p1', l); await pre(c, t); console.log('  aplicar:', await code(c.query(A))); await c.query('rollback');
  if (t === 'todas') { await pre(c, 'depois'); console.log('  colar de novo:', await code(c.query(A))); await c.query('rollback'); }
  await c.end();
}
// admin_research.sql (o rascunho da pesquisa) não fica em prova/: só roda se alguém o copiar para cá.
if (existsSync(new URL('admin_research.sql', import.meta.url))) { const c = await fresh('p1', files); console.log('research puro:', await code(c.query(read('admin_research.sql')))); await c.end(); }
