// Prova local de 20261224000000_mvp_congelado.sql. Uso: PGPORT=<porta> node t-congelado.mjs
// Um jogo de ontem com votos e sem apuração; depois muda a lista (saída, reservas, formação do time, do esporte)
// e confere que o MVP usou a lista de antes da mudança. Imprime "ok" ou "FALHOU" por caso.
import { fresh, root, code } from './lib.mjs';
import { seed, U, T } from './seed.mjs';

let fails = 0;
const check = (nome, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) fails++;
  console.log(`${pass ? 'ok    ' : 'FALHOU'} ${nome}${pass ? '' : ' -> ' + JSON.stringify(got) + ' esperado ' + JSON.stringify(want)}`);
};

const c = await fresh('mvpcongelado');
await seed(c, 16);
await root(c);
const YESTERDAY_20 = `((((now() at time zone 'America/Sao_Paulo')::date - 1) + time '20:00') at time zone 'America/Sao_Paulo')`;
const one = async (q, p) => (await c.query(q, p)).rows[0];

// Jogo de ontem com quem tem vaga = exatamente os n primeiros; o último da lista recebe 2 votos, U2 recebe 1.
async function setup(n) {
  await root(c);
  await c.query('delete from public.team_games where team_id = $1', [T]);
  await c.query('update public.teams set formation = null where id = $1', [T]);
  const g = (await one(`insert into public.team_games (team_id, starts_at, place, reserves, status, created_by)
                        values ($1, ${YESTERDAY_20}, 'Quadra', 0, 'closed', $2) returning id`, [T, U(1)])).id;
  const { line } = await one('select line from public.game_spots($1)', [g]);
  await c.query('update public.team_games set reserves = $2 where id = $1', [g, n - line]);
  const users = Array.from({ length: n }, (_, i) => U(i + 2));
  for (const u of users) await c.query(`insert into public.team_game_players (game_id, team_id, user_id, answer) values ($1,$2,$3,'line')`, [g, T, u]);
  const last = users[n - 1];
  for (const [a, b] of [[users[0], last], [users[1], last], [users[2], users[0]]]) {
    await c.query('insert into public.game_mvp_votes (game_id, team_id, voter_id, voted_id) values ($1,$2,$3,$4)', [g, T, a, b]);
  }
  check('preparo: sem apuração', (await one('select count(*)::int n from public.game_mvp_results where game_id = $1', [g])).n, 0);
  return { g, last, users };
}
const outcome = async (g) => {
  await root(c);
  const r = await one('select eligible, voters from public.game_mvp_results where game_id = $1', [g]);
  const top = await c.query(`select user_id, votes from public.game_mvp_tally where game_id = $1
                              and votes = (select max(votes) from public.game_mvp_tally where game_id = $1)`, [g]);
  return { eligible: r?.eligible ?? null, voters: r?.voters ?? null, mvp: top.rows.map((x) => x.user_id), votes: top.rows[0]?.votes ?? null };
};

// 1. O MVP sai do time: a apuração vem antes e ele continua MVP com 2 votos.
{
  const { g, last } = await setup(9);
  await c.query('delete from public.team_members where team_id = $1 and user_id = $2', [T, last]);
  check('saída do time: MVP é quem saiu, lista de 9', await outcome(g), { eligible: 9, voters: 3, mvp: [last], votes: 2 });
  await c.query('insert into public.team_members (team_id, user_id) values ($1,$2)', [T, last]);
}
// 2. Quem não respondeu sai do time: nada é apurado por isso.
{
  const { g } = await setup(9);
  await c.query('delete from public.team_members where team_id = $1 and user_id = $2', [T, U(15)]);
  check('saída de quem não jogou: não apura', (await one('select count(*)::int n from public.game_mvp_results where game_id = $1', [g])).n, 0);
  await c.query('insert into public.team_members (team_id, user_id) values ($1,$2)', [T, U(15)]);
}
// 3. Reservas diminuem: o último da lista iria para a espera, mas a apuração vem antes.
{
  const { g, last } = await setup(9);
  await c.query('update public.team_games set reserves = reserves - 1 where id = $1', [g]);
  check('reservas: MVP é o último da lista antiga', await outcome(g), { eligible: 9, voters: 3, mvp: [last], votes: 2 });
  check('reservas: a troca gravou', (await one('select count(*)::int n from public.team_games where id = $1', [g])).n, 1);
}
// 4. Formação do time muda para uma menor.
{
  const { g, last } = await setup(9);
  await c.query(`update public.teams set formation = '1-1-1' where id = $1`, [T]);
  check('formação do time: lista antiga', await outcome(g), { eligible: 9, voters: 3, mvp: [last], votes: 2 });
}
// 5. Formação do esporte muda (o time segue o esporte).
{
  const { g, last } = await setup(9);
  const old = (await one(`select formation from public.sports where key = 'futsal'`)).formation;
  await c.query(`update public.sports set formation = '1-1-1' where key = 'futsal'`);
  check('formação do esporte: lista antiga', await outcome(g), { eligible: 9, voters: 3, mvp: [last], votes: 2 });
  await c.query(`update public.sports set formation = $1 where key = 'futsal'`, [old]);
}
// 6. Mudar o horário ainda apaga votos e resultado (a regra da 20261223 continua).
{
  const { g } = await setup(9);
  await c.query(`update public.team_games set starts_at = starts_at - interval '1 hour', reserves = reserves + 1 where id = $1`, [g]);
  check('remarcar: sem votos e sem resultado', await one(`select (select count(*)::int from public.game_mvp_votes where game_id = $1) v,
                                                                 (select count(*)::int from public.game_mvp_results where game_id = $1) r`, [g]), { v: 0, r: 0 });
}
// 7. Apagar o time inteiro com jogo pendente: sem erro, tudo some.
{
  await setup(9);
  check('apagar o time com jogo pendente', await code(c.query('delete from public.teams where id = $1', [T])), 'ok');
}
// 8. As funções novas não ficam abertas a quem entrou na conta.
{
  const r = await c.query(`select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
     and p.proname in ('mvp_pending_games','settle_mvp_before_leave','settle_mvp_before_reserves','settle_mvp_before_team_formation','settle_mvp_before_sport')
     and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))`);
  check('funções internas fechadas', r.rows.length, 0);
}

await c.end();
console.log(fails ? `${fails} FALHOU` : 'TUDO OK');
process.exit(fails ? 1 : 0);
