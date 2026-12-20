// Prova local de 20261225000000_cancelar_semanal.sql. Uso: PGPORT=<porta> node prova-cancelar-semanal.mjs
import { fresh, as, root, sqlstate, client } from '../phases/FS-07-mvp-da-partida/prova/lib.mjs';
import { seed, U, T } from '../phases/FS-07-mvp-da-partida/prova/seed.mjs';
let fails = 0;
const check = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log(`${ok ? 'ok    ' : 'FALHOU'} ${n}${ok ? '' : ' -> ' + JSON.stringify(got) + ' esperado ' + JSON.stringify(want)}`); };
const c = await fresh('cancelsemanal');
await seed(c, 10);
const one = async (q, p) => (await c.query(q, p)).rows[0];
const local = (g) => one(`select to_char(starts_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI') l, status, weekly from public.team_games where id = $1`, [g]);
const latest = () => one(`select id from public.team_games where team_id = $1 order by created_at desc limit 1`, [T]);
async function open(weekly, at = `now() + interval '2 days'`) {
  await root(c);
  await c.query(`update public.team_games set status = 'closed' where team_id = $1 and status = 'open'`, [T]);
  return (await one(`insert into public.team_games (team_id, starts_at, place, reserves, weekly, created_by) values ($1, date_trunc('minute', ${at}), 'Quadra', 4, $2, $3) returning id`, [T, weekly, U(1)])).id;
}
// 1. Semanal cancelado: abre 7 dias depois, mesma hora, lista vazia
const g1 = await open(true);
await root(c); await c.query(`insert into public.team_game_players (game_id, team_id, user_id, answer) values ($1,$2,$3,'line')`, [g1, T, U(2)]);
const before = await local(g1);
await as(c, U(1)); check('dono cancela', await sqlstate(c.query('select public.cancel_team_game($1)', [g1])), 'ok');
await root(c);
check('jogo cancelado', (await local(g1)).status, 'cancelled');
check('presenças apagadas', (await one('select count(*)::int n from public.team_game_players where game_id = $1', [g1])).n, 0);
const g2 = (await latest()).id;
const nx = await local(g2);
const plus7 = (await one(`select to_char(((($1)::timestamp) + interval '7 days'), 'YYYY-MM-DD"T"HH24:MI') l`, [before.l])).l;
check('próximo aberto 7 dias depois', [nx.l, nx.status, nx.weekly], [plus7, 'open', true]);
check('próximo com lista vazia', (await one('select count(*)::int n from public.team_game_players where game_id = $1', [g2])).n, 0);
// 2. Cancelar de novo pula mais uma semana
await as(c, U(1)); await c.query('select public.cancel_team_game($1)', [g2]);
await root(c); const g3 = (await latest()).id;
const plus14 = (await one(`select to_char(((($1)::timestamp) + interval '14 days'), 'YYYY-MM-DD"T"HH24:MI') l`, [before.l])).l;
check('cancelar de novo: 14 dias', (await local(g3)).l, plus14);
// 3. Avulso cancelado não abre outro
const g4 = await open(false);
await as(c, U(1)); await c.query('select public.cancel_team_game($1)', [g4]);
await root(c); check('avulso: nenhum jogo novo', (await latest()).id, g4);
// 4. Jogador comum não cancela
const g5 = await open(true);
await as(c, U(3)); check('jogador comum: 42501', await sqlstate(c.query('select public.cancel_team_game($1)', [g5])), '42501');
// 5. Semanal que já começou (dentro das 12 h): o próximo é daqui a uma semana, no futuro
const g6 = await open(true, `now() - interval '1 hour'`);
await as(c, U(1)); await c.query('select public.cancel_team_game($1)', [g6]);
await root(c); const g7 = (await latest()).id;
check('começado: próximo no futuro', (await one('select starts_at > now() f, starts_at < now() + interval \'8 days\' w from public.team_games where id = $1', [g7])), { f: true, w: true });
// 6. Admin cancela
await as(c, U(20)); check('admin cancela', await sqlstate(c.query('select public.cancel_team_game($1)', [g7])), 'ok');
// 7. Concorrência: cancelar x presença x virada, 200 rodadas, sem 40P01
let dead = 0, calls = 0;
const ks = await Promise.all([1, 2, 3].map(() => client('cancelsemanal')));
const run = async (k, u, q, p) => { calls++; try { await k.query('reset role'); await k.query('set role authenticated'); await k.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: u, role: 'authenticated' })]); await k.query(q, p); } catch (e) { if (e.code === '40P01') dead++; } };
for (let i = 0; i < 200; i++) {
  const g = await open(true);
  await Promise.all([
    run(ks[0], U(1), 'select public.cancel_team_game($1)', [g]),
    run(ks[1], U(4), 'select * from public.set_game_presence($1,$2,$3)', [g, U(4), 'line']),
    run(ks[2], U(5), 'select public.roll_team_games($1)', [T]),
  ]);
}
await Promise.all(ks.map((k) => k.end()));
check(`concorrência: 40P01 em ${calls} chamadas`, dead, 0);
await root(c); check('um jogo aberto no máximo', (await one(`select count(*)::int n from public.team_games where team_id = $1 and status = 'open'`, [T])).n <= 1, true);
await c.end();
console.log(fails ? `${fails} FALHOU` : 'TUDO OK');
process.exit(fails ? 1 : 0);
