// Dois ou três jogadores que se avaliaram saem do time ao mesmo tempo. Sem a trava, o apagar em cascata das notas dá 40P01.
// Uso: node race.mjs [rodadas] [com]  (o segundo argumento 'com' pula a rodada sem a trava, que é lenta: cada impasse espera 1 s). Roda duas vezes: só com a admin e a 20261218 (sem a trava) e com a 20261219 (com a trava).
import { fresh, files, as, root, client, applyBase, applyNew } from './lib.mjs'; import { seed, U, T } from './seed.mjs';
const rounds = Number(process.argv[2] ?? 700);
for (const [titulo, apply, db] of [['SEM a trava (admin + 20261218)', applyBase, 'race0'], ['COM a trava (+ 20261219)', applyNew, 'race1']].filter((x) => process.argv[3] !== 'com' || x[2] === 'race1')) {
  const c = await fresh(db, files); await seed(c); await apply(c);
  const sk = (await c.query("select key from public.skills where sport = 'futsal' and active order by sort, key")).rows.map((r) => r.key);
  const ks = await Promise.all([2, 3, 4].map(async () => client(db)));
  await Promise.all(ks.map((k, i) => as(k, U(2 + i))));
  let deletes = 0, deadlocks = 0, other = {}, ok = 0;
  const t0 = Date.now();
  for (let i = 0; i < rounds; i++) {
    // Rodadas pares: U2 e U3 (cada um deu nota ao outro). Ímpares: U2, U3 e U4, todos com todos.
    const who = i % 2 === 0 ? [0, 1] : [0, 1, 2];
    await root(c);
    await c.query(`insert into public.team_members (team_id, user_id) select $1, u from unnest($2::uuid[]) u on conflict do nothing`, [T, [U(2), U(3), U(4)]]);
    await c.query('delete from public.peer_ratings where team_id = $1', [T]);
    for (const r of who) for (const d of who) if (r !== d) for (const k of sk)
      await c.query('insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score) values ($1,$2,$3,$4,70)', [T, U(2 + r), U(2 + d), k]);
    await Promise.all(who.map(async (w) => { deletes++; try { await ks[w].query('delete from public.team_members where team_id = $1 and user_id = $2', [T, U(2 + w)]); ok++; }
      catch (e) { if (e.code === '40P01') deadlocks++; else other[e.code] = (other[e.code] || 0) + 1; } }));
  }
  await root(c);
  const orfas = (await c.query('select count(*)::int n from public.peer_ratings')).rows[0].n;
  console.log(`${titulo}: ${rounds} rodadas, ${deletes} apagares, ${ok} ok, ${deadlocks} deadlocks (40P01), outros ${JSON.stringify(other)}, notas que sobraram ${orfas}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const k of ks) await k.end(); await c.end();
}
