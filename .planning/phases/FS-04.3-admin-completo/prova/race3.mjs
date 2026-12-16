// Determinístico (a chave do time é conferida por último, o caso ruim): uma função que trava o time e depois o elenco (como set_team_manager) contra uma nota nova, com a
// função segurando o time por uns 60 ms. Sem o gatilho lock_rating_team a nota trava o elenco antes de pedir o time e
// o Postgres derruba uma das duas (40P01); com ele a nota espera o time primeiro e nada trava. Uso: node race3.mjs [rodadas].
import { fresh, files, as, root, client, applyBase, applyNew } from './lib.mjs'; import { seed, U, T } from './seed.mjs';
const rounds = Number(process.argv[2] ?? 40);
for (const [titulo, apply, db] of [['SEM o gatilho lock_rating_team', applyBase, 'race30'], ['COM o gatilho lock_rating_team', applyNew, 'race31']]) {
  const c = await fresh(db, files); await seed(c); await apply(c);
  // A ordem em que o Postgres confere as chaves estrangeiras é a do NOME dos gatilhos internos (RI_ConstraintTrigger_c_<oid>,
  // comparado como texto): num banco em que o oid passa de 99999 para 100000 no meio das migrations, a chave do elenco é conferida
  // antes da do time. Aqui isso é forçado recriando a chave do time (oid maior = conferida por último).
  await c.query('alter table public.peer_ratings drop constraint peer_ratings_team_id_fkey');
  await c.query('alter table public.peer_ratings add constraint peer_ratings_team_id_fkey foreign key (team_id) references public.teams (id) on delete cascade');
  const order = (await c.query(`select tgname from pg_trigger where tgrelid = 'public.peer_ratings'::regclass and tgisinternal order by tgname`)).rows.map((r) => r.tgname);
  const fk = (await c.query(`select conname, confrelid::regclass::text as para from pg_constraint where conrelid = 'public.peer_ratings'::regclass and contype = 'f'`)).rows;
  const fn = await client(db), ins = await client(db); await as(ins, U(3));
  let dead = 0, other = {}, done = 0;
  for (let i = 0; i < rounds; i++) {
    await root(c); await c.query('delete from public.peer_ratings');
    await fn.query('begin'); await fn.query('select 1 from public.teams where id = $1 for update', [T]);   // a função segura o time
    const nota = ins.query(`insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score) values ($1,$2,$3,'chute',70)`, [T, U(3), U(4)]).then(() => 'ok', (e) => e.code);
    await new Promise((r) => setTimeout(r, 60));                                                                // ...e só depois pede o elenco
    const f = fn.query('select 1 from public.team_members where team_id = $1 and user_id = $2 for update', [T, U(3)]).then(() => fn.query('commit')).then(() => 'ok', async (e) => { await fn.query('rollback'); return e.code; });
    for (const r of await Promise.all([nota, f])) { if (r === '40P01') dead++; else if (r === 'ok') done++; else other[r] = (other[r] || 0) + 1; }
  }
  console.log(`${titulo}: ${rounds} rodadas, ${dead} deadlocks (40P01), ${done} de ${rounds * 2} ok, outros ${JSON.stringify(other)}`);
  console.log('  gatilhos internos de peer_ratings (ordem de disparo, pelo nome):', order.join(', '), '| chaves:', fk.map((x) => x.conname + '->' + x.para).join(', '));
  await fn.end(); await ins.end(); await c.end();
}
