// Corrida do MVP: voto, presença, apuração, virada da semana, cancelar, sair do time e apagar o time ao mesmo tempo.
// Uso: PGPORT=<porta> node race-mvp.mjs [rodadas, padrão 400]. Imprime "40P01: N em M chamadas" e o resto dos códigos.
// Cada rodada monta um time novo (jogo semanal que começou há um minuto, jogo de ontem com votos e, quando dá, um
// jogo que começou antes da meia-noite e ainda aceita correção de presença) e solta 10 chamadas em 10 conexões.
import { fresh, as, root, client, waitForSafeClock } from './lib.mjs';
import { seed, U } from './seed.mjs';

const rounds = Number(process.argv[2] ?? 400);
const R = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[R(a.length)];
const c = await fresh('mvprace');
await seed(c);
await waitForSafeClock(c);
const conns = await Promise.all(Array.from({ length: 11 }, () => client('mvprace')));
const BRT = `(now() at time zone 'America/Sao_Paulo')`;
const brt = (await c.query(`select (extract(hour from ${BRT}) * 60 + extract(minute from ${BRT}))::int m`)).rows[0].m;
const lateGame = brt <= 11 * 60; // há como ter um jogo "depois da meia-noite" ainda corrigível
const codes = {};
let calls = 0, deadlocks = 0;

async function run(k, user, sql, params) {
  calls++;
  try {
    await k.query('reset role');
    await k.query('set role authenticated');
    await k.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: user, role: 'authenticated' })]);
    await k.query(sql, params);
    codes.ok = (codes.ok || 0) + 1;
  } catch (e) {
    if (e.code === '40P01') deadlocks++;
    codes[e.code] = (codes[e.code] || 0) + 1;
    if (e.code === '23503') { const k2 = e.constraint + ' <- ' + sql.slice(0, 48); (codes['23503:' + k2] = (codes['23503:' + k2] || 0) + 1); }
    if (e.code === '40P01') console.log('DEADLOCK:', sql.slice(0, 60), e.message.split('\n')[0]);
  }
}

let tn = 5000;
async function setup() {
  const id = `10000000-0000-4000-8000-${String(++tn).padStart(12, '0')}`;
  await root(c);
  await c.query(`insert into public.teams (id, name, owner_id, sport) values ($1, 'Corrida', $2, 'futsal')`, [id, U(1)]);
  for (let i = 2; i <= 9; i++) await c.query('insert into public.team_members (team_id, user_id) values ($1,$2)', [id, U(i)]);
  await c.query(`update public.team_members set role = 'manager' where team_id = $1 and user_id = $2`, [id, U(5)]);
  const g = (await c.query(`insert into public.team_games (team_id, starts_at, place, reserves, status, weekly, created_by)
                            values ($1, now() - interval '1 minute', 'Quadra', 4, 'open', true, $2) returning id`, [id, U(1)])).rows[0].id;
  const gp = (await c.query(`insert into public.team_games (team_id, starts_at, place, reserves, status, created_by)
                             values ($1, (((${BRT})::date - 1) + time '20:00') at time zone 'America/Sao_Paulo', 'Quadra', 4, 'closed', $2) returning id`, [id, U(1)])).rows[0].id;
  for (let i = 2; i <= 8; i++) await c.query(`insert into public.team_game_players (game_id, team_id, user_id, answer) values ($1,$2,$3,'line')`, [g, id, U(i)]);
  for (let i = 2; i <= 6; i++) await c.query(`insert into public.team_game_players (game_id, team_id, user_id, answer) values ($1,$2,$3,'line')`, [gp, id, U(i)]);
  for (const [a, b] of [[2, 3], [4, 3], [5, 2], [6, 2]]) await c.query('insert into public.game_mvp_votes (game_id, team_id, voter_id, voted_id) values ($1,$2,$3,$4)', [gp, id, U(a), U(b)]);
  let late = null;
  if (lateGame) {
    const idB = `10000000-0000-4000-8000-${String(++tn).padStart(12, '0')}`;
    await c.query(`insert into public.teams (id, name, owner_id, sport) values ($1, 'Corrida B', $2, 'futsal')`, [idB, U(1)]);
    for (let i = 2; i <= 6; i++) await c.query('insert into public.team_members (team_id, user_id) values ($1,$2)', [idB, U(i)]);
    const gq = (await c.query(`insert into public.team_games (team_id, starts_at, place, reserves, status, created_by)
                               values ($1, ((((${BRT})::date - 1) + time '20:00') at time zone 'America/Sao_Paulo') + interval '4 hours' - interval '30 minutes', 'Quadra', 4, 'open', $2) returning id`, [idB, U(1)])).rows[0].id;
    for (let i = 2; i <= 5; i++) await c.query(`insert into public.team_game_players (game_id, team_id, user_id, answer) values ($1,$2,$3,'line')`, [gq, idB, U(i)]);
    for (const [a, b] of [[2, 3], [4, 3], [5, 2]]) await c.query('insert into public.game_mvp_votes (game_id, team_id, voter_id, voted_id) values ($1,$2,$3,$4)', [gq, idB, U(a), U(b)]);
    late = { id: idB, gq };
  }
  return { id, g, gp, late };
}

const started = Date.now();
for (let round = 0; round < rounds; round++) {
  const { id, g, gp, late } = await setup();
  const life = pick(['cancel', 'close', 'roll', 'close+roll', 'none']);
  const leaver = pick([U(4), U(6), U(8)]);
  const ops = [
    () => run(conns[0], U(2), 'select public.vote_mvp($1,$2)', [g, U(3 + R(5))]),
    () => run(conns[1], U(3), 'select public.vote_mvp($1,$2)', [g, pick([U(2), U(4), U(5), U(6)])]),
    () => run(conns[2], U(1), 'select * from public.set_game_presence($1,$2,$3)', [g, U(2 + R(7)), pick(['line', 'goal', 'out', null])]),
    () => run(conns[3], U(5), 'select * from public.set_game_presence($1,$2,$3)', [g, U(2 + R(7)), pick(['line', 'out'])]),
    () => run(conns[4], U(6), 'select public.settle_team_mvps($1)', [id]),
    () => (life === 'cancel' ? run(conns[5], U(1), 'select public.cancel_team_game($1)', [g])
         : life === 'close' ? run(conns[5], U(1), 'select public.close_team_game($1)', [g])
         : life === 'roll' ? run(conns[5], U(7), 'select public.roll_team_games($1)', [id])
         : life === 'close+roll' ? run(conns[5], U(1), 'select public.close_team_game($1)', [g]).then(() => run(conns[5], U(7), 'select public.roll_team_games($1)', [id]))
         : run(conns[5], U(7), 'select * from public.team_mvp($1)', [id])),
    () => run(conns[6], leaver, 'delete from public.team_members where team_id = $1 and user_id = $2', [id, leaver]),
    () => (R(5) === 0 ? run(conns[7], U(20), 'select public.admin_delete_team($1)', [id])
                      : run(conns[7], U(20), 'select public.admin_delete_mvp_vote($1,$2)', [gp, U(4 + R(3))])),
  ];
  // 20261224: mudar a formação do time apura o jogo de ontem antes (time, depois jogo)
  ops.push(() => run(conns[10], U(1), 'select public.set_team_formation($1,$2)', [id, pick(['1-1-1', '2-2', null])]));
  if (late) {
    ops.push(() => run(conns[8], U(1), 'select * from public.set_game_presence($1,$2,$3)', [late.gq, U(2 + R(5)), pick(['line', 'out'])]));
    ops.push(() => run(conns[9], U(3), 'select public.settle_team_mvps($1)', [late.id]));
  }
  await Promise.all(ops.map((f) => f()));
  if (round % 100 === 99) console.log(`... ${round + 1} rodadas, ${deadlocks} deadlocks até agora`);
}

console.log(`40P01: ${deadlocks} em ${calls} chamadas`);
console.log(`rodadas: ${rounds}; conexões por rodada: ${lateGame ? 10 : 8}; jogo depois da meia-noite: ${lateGame ? 'sim' : 'não (fora do horário)'}; ${Math.round((Date.now() - started) / 1000)} s`);
console.log('códigos:', JSON.stringify(codes));
await Promise.all(conns.map((k) => k.end()));
await c.end();
if (deadlocks) process.exit(1);
