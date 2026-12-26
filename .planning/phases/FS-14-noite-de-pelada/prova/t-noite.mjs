// Prova local da fase 14 (noite de pelada) num PostgreSQL 16. Nada daqui roda no banco hospedado.
//   PGPORT=<porta> PG_MODULE=<pasta do driver pg> node .planning/phases/FS-14-noite-de-pelada/prova/t-noite.mjs
// Usa o stub do Supabase da fase 7 e aplica todas as migrations em ordem. O driver não é dependência do projeto.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const pg = createRequire(import.meta.url)(process.env.PG_MODULE ?? 'pg');
const read = (u) => fs.readFileSync(new URL(u, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const MIG = '../../../../supabase/migrations/';
const NEW = '20270115000000_noite.sql';
// Instagram (20270108) precisa do Vault do Supabase e não toca em jogo nenhum.
const files = fs.readdirSync(new URL(MIG, import.meta.url)).filter((f) => f.endsWith('.sql') && !f.includes('instagram')).sort();
const stub = read('../../FS-07-mvp-da-partida/prova/stub.sql').replace(/create role (\w+) ([^;]*);/g,
  (_, r, o) => `do $r$ begin if not exists (select 1 from pg_roles where rolname='${r}') then create role ${r} ${o}; end if; end $r$;`);

const connect = async (database) => {
  const c = new pg.Client({ host: '127.0.0.1', port: Number(process.env.PGPORT), user: 'postgres', database });
  await c.connect();
  return c;
};
const U = (n) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const T = '10000000-0000-4000-8000-000000000001';
const root = (c) => c.query('reset role');
const as = async (c, n) => {
  await root(c);
  await c.query('set role authenticated');
  await c.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: U(n), role: 'authenticated' })]);
};
const anon = async (c) => {
  await root(c);
  await c.query('set role anon');
  await c.query("select set_config('request.jwt.claims', '', false)");
};
const rows = async (c, sql, args) => (await c.query(sql, args)).rows;
const one = async (c, sql, args) => (await rows(c, sql, args))[0];
const code = async (p) => { try { await p; return 'ok'; } catch (e) { return e.code; } };

let done = 0, failed = 0;
const eq = (name, got, want) => {
  done++;
  const a = JSON.stringify(got), b = JSON.stringify(want);
  if (a !== b) { failed++; console.log(`FALHOU ${name}: veio ${a}, esperado ${b}`); }
};

// Time de futsal (8 vagas de linha e 2 de gol, mais reservas); 1 = dono, 2..14 = jogadores, 16 = de fora, 20 = admin.
async function fresh(name, { upTo } = {}) {
  const r = await connect('postgres');
  await r.query(`drop database if exists ${name} with (force)`);
  await r.query(`create database ${name}`);
  await r.end();
  const c = await connect(name);
  await c.query(stub);
  for (const f of files) {
    if (upTo && f >= upTo) break;
    try { await c.query(read(MIG + f)); } catch (e) { throw new Error(f + ': ' + e.message); }
  }
  for (let i = 1; i <= 20; i++) {
    await c.query('insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,$3)', [U(i), `u${i}@x.test`, { name: `P${i}` }]);
  }
  await c.query('insert into public.admins (user_id) values ($1)', [U(20)]);
  await as(c, 1);
  await c.query("insert into public.teams (id,name,owner_id,sport) values ($1,'Time A',$2,'futsal')", [T, U(1)]);
  await root(c);
  for (let i = 2; i <= 14; i++) await c.query('insert into public.team_members (team_id,user_id) values ($1,$2)', [T, U(i)]);
  return c;
}
const openGame = async (c, reserves = 2, weekly = false) => {
  await as(c, 1);
  const r = await one(c, `select public.open_team_game($1, ((now() + interval '2 days') at time zone 'America/Sao_Paulo')::timestamp,
    'Quadra', $2, $3) as id`, [T, reserves, weekly]);
  return r.id;
};
const confirm = async (c, game, n, answer = 'line') => {
  await as(c, n);
  return one(c, 'select * from public.set_game_presence($1,$2,$3)', [game, U(n), answer]);
};
const startedAgo = async (c, game, ago) => {
  await root(c);
  await c.query('alter table public.team_games disable trigger team_games_reset_mvp');
  await c.query(`update public.team_games set starts_at = now() - $2::interval where id = $1`, [game, ago]);
  await c.query('alter table public.team_games enable trigger team_games_reset_mvp');
};
const summary = async (c, n = 1) => {
  await as(c, n);
  return one(c, 'select line_spots, line_in, goal_spots, goal_in, my_wait from public.team_game_summary($1)', [T]);
};

const uuid = () => crypto.randomUUID();
const sides = (a, b, c) => [a, b, c].filter(Boolean).map((players, i) => ({
  name: ['Preto', 'Branco', 'Verde'][i], color: ['#111111', '#ffffff', '#0a7a3a'][i], players }));
const P = (n, keeper = false) => ({ user_id: U(n), keeper });
const key = (ns) => ns.map((n) => `${U(n)}:l`).sort().join(',');
const apply = async (c, game, events, n = 1) => {
  await as(c, n);
  return (await one(c, 'select public.night_apply($1, $2) as r', [game, JSON.stringify(events)])).r;
};
const state = async (c, game, n = 1) => { await as(c, n); return (await one(c, 'select public.night_state($1) as s', [game])).s; };

const c = await fresh('t_noite');
const game = await openGame(c);
for (let i = 1; i <= 6; i++) await confirm(c, game, i);
await startedAgo(c, game, '1 hour');
const t = (min) => new Date(Date.now() - (50 - min) * 60000).toISOString();

// ── montar a noite ──
await as(c, 1);
const start = (s, presence = key([1, 2, 3, 4, 5, 6]), g = game) =>
  code(c.query('select public.start_night($1,$2,$3)', [g, JSON.stringify(s), presence]));
const three = sides([P(1, true), P(2)], [P(3), P(4)], [P(5), P(6)]);
eq('um time só', await start(sides([P(1)])), '22023');
eq('presença mudada', await start(three, key([1, 2])), 'PT412');
eq('jogador sem vaga', await start(sides([P(1)], [P(9)])), '22023');
eq('pessoa em dois times', await start(sides([P(1)], [P(1)])), '22023');
await as(c, 2);
eq('jogador comum não monta', await start(three), '42501');
await as(c, 16);
eq('de fora não monta', await start(three), '42501');
await as(c, 1);
eq('monta 3 times', await start(three), 'ok');
eq('refaz antes da 1ª partida', await start(three), 'ok');
let s = await state(c, game);
eq('regras padrão', s.rules, { tie: 'both', goals: 2, minutes: 10, scorers: 'managers', max_wins: 0 });
eq('3 times com 2', s.sides.map((x) => x.players.length), [2, 2, 2]);
eq('operador é quem montou', s.operator_id, U(1));
eq('elenco lê', (await state(c, game, 3)).can_score, false);
eq('de fora não lê', await state(c, game, 16), null);
await as(c, 3);
eq('tabela não se lê direto', await code(c.query('select * from public.game_nights')), '42501');
eq('tabela não se grava direto', await code(c.query('delete from public.night_events')), '42501');

// ── eventos ──
const m1 = uuid(), g1 = uuid(), g2 = uuid(), g3 = uuid();
const first = [
  { id: uuid(), kind: 'start', match_id: m1, side: 1, other: 2, at: t(1) },
  { id: g1, kind: 'goal', match_id: m1, side: 1, at: t(2) },
];
let r = await apply(c, game, first);
eq('lote aceito', [r.done.length, r.rejected], [2, []]);
r = await apply(c, game, first);
eq('lote repetido conta uma vez', [r.done.length, r.state.matches[0].score_a], [2, 1]);
r = await apply(c, game, [first[1], { id: g2, kind: 'goal', match_id: m1, side: 2, at: t(3) }]);
eq('lote pela metade reenviado', [r.state.matches[0].score_a, r.state.matches[0].score_b], [1, 1]);
// desfazer chega antes do gol
r = await apply(c, game, [{ id: uuid(), kind: 'void', ref: g3, at: t(4) }, { id: g3, kind: 'goal', match_id: m1, side: 1, at: t(4) }]);
eq('desfazer antes do gol', [r.state.matches[0].score_a, r.state.matches[0].goals.length], [1, 2]);
r = await apply(c, game, [
  { id: uuid(), kind: 'pause', match_id: m1, at: t(5) },
  { id: uuid(), kind: 'resume', match_id: m1, at: t(7) },
]);
eq('pausa de 2 minutos', [r.state.matches[0].paused_ms, r.state.matches[0].paused_at], [120000, null]);
r = await apply(c, game, [{ id: uuid(), kind: 'start', match_id: uuid(), side: 3, other: 1, at: t(8) }]);
eq('segunda partida aberta', r.rejected.map((x) => x.why), ['open_match']);
r = await apply(c, game, [
  { id: uuid(), kind: 'goal', match_id: m1, side: 3, at: t(8) },
  { id: uuid(), kind: 'goal', match_id: m1, side: 1, at: new Date(Date.now() + 600000).toISOString() },
]);
eq('gol de time que não joga e hora no futuro', r.rejected.map((x) => x.why), ['invalid', 'time']);
r = await apply(c, game, [{ id: uuid(), kind: 'end', match_id: m1, reason: 'manual', at: t(9) }]);
eq('empate não tem vencedor', [r.state.matches[0].winner, r.state.matches[0].reason], [null, 'manual']);
r = await apply(c, game, [{ id: uuid(), kind: 'void', ref: g2, at: t(10) }]);
eq('corrigir depois do fim muda o vencedor', [r.state.matches[0].score_b, r.state.matches[0].winner], [0, 1]);
eq('refazer depois da partida', await (as(c, 1), start(three)), 'PT409');

// ── operadores ──
await as(c, 2);
eq('jogador comum não assume', await code(c.query('select public.take_board($1)', [game])), '42501');
eq('jogador comum não marca', await code(c.query('select public.night_apply($1,$2)', [game, '[]'])), '42501');
await as(c, 1);
await c.query('select public.set_team_manager($1,$2,true)', [T, U(2)]);
const before = new Date().toISOString();
await new Promise((res) => setTimeout(res, 50));
r = await apply(c, game, [{ id: uuid(), kind: 'start', match_id: uuid(), side: 3, other: 1, at: new Date().toISOString() }], 2);
eq('administrador sem assumir', r.rejected.map((x) => x.why), ['operator']);
await as(c, 2);
await c.query('select public.take_board($1)', [game]);
const m2 = uuid();
r = await apply(c, game, [{ id: uuid(), kind: 'start', match_id: m2, side: 3, other: 1, at: new Date().toISOString() }], 2);
eq('novo operador marca', [r.rejected, r.state.operator_id, r.state.matches.length], [[], U(2), 2]);
r = await apply(c, game, [
  { id: uuid(), kind: 'goal', match_id: m1, side: 1, at: before },
  { id: uuid(), kind: 'goal', match_id: m2, side: 3, at: new Date().toISOString() },
], 1);
eq('toque atrasado do operador antigo entra, o novo não', [r.done.length, r.rejected.map((x) => x.why)], [1, ['operator']]);

// ── troca de jogador e quem sai do time ──
r = await apply(c, game, [{ id: uuid(), kind: 'swap', side: 3, ref: U(3), at: new Date().toISOString() }], 2);
eq('troca de time', r.state.sides.map((x) => x.players.length), [2, 1, 3]);
r = await apply(c, game, [{ id: uuid(), kind: 'swap', side: 2, ref: U(9), at: new Date().toISOString() }], 2);
eq('quem não tem vaga não entra', r.rejected.map((x) => x.why), ['player']);
await root(c);
await c.query('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(6)]);
eq('quem saiu do time continua na noite', (await state(c, game)).sides.flatMap((x) => x.players).length, 6);

// ── regras ──
await as(c, 3);
eq('jogador comum não muda regra', await code(c.query("select public.set_night_rules($1,7,1,'champion',2,'members')", [T])), '42501');
await as(c, 1);
eq('regra inválida', await code(c.query("select public.set_night_rules($1,99,1,'champion',2,'members')", [T])), '22023');
await c.query("select public.set_night_rules($1,7,1,'champion',2,'members')", [T]);
eq('noite começada não muda', (await state(c, game)).rules.minutes, 10);
await as(c, 3);
eq('elenco lê a regra do time', (await one(c, 'select minutes, scorers from public.team_night_rules')), { minutes: 7, scorers: 'members' });

// ── encerrar ──
await as(c, 3);
eq('jogador comum não encerra', await code(c.query('select public.end_night($1)', [game])), '42501');
await as(c, 2);
await c.query('select public.end_night($1)', [game]);
s = await state(c, game);
eq('encerra a partida aberta', [s.ended_at !== null, s.matches[1].reason], [true, 'manual']);
r = await apply(c, game, [{ id: uuid(), kind: 'start', match_id: uuid(), side: 1, other: 2, at: new Date().toISOString() }], 2);
eq('depois de encerrada não começa', r.rejected.map((x) => x.why), ['ended']);

r = await apply(c, game, [{ id: uuid(), kind: 'goal', match_id: m2, side: 3, at: new Date().toISOString() }], 2);
eq('quem administra corrige depois de encerrada', r.rejected, []);

// ── regressão com a noite gravada ──
await as(c, 1);
eq('placar único segue', await code(c.query('select public.set_game_score($1,1,0)', [game])), 'ok');
eq('presença segue', await code(c.query('select * from public.set_game_presence($1,$2,$3)', [game, U(7), 'line'])), 'ok');
eq('pagamentos seguem', await code(c.query('select * from public.team_game_payments($1)', [game])), 'ok');
eq('votação do MVP segue', await code(c.query('select * from public.team_mvp($1)', [T])), 'ok');

// ── janela: 13 h aceita, 49 h recusa ──
await startedAgo(c, game, '13 hours');
r = await apply(c, game, [{ id: uuid(), kind: 'goal', match_id: m1, side: 1, at: new Date().toISOString() }], 1);
eq('13 h depois do início ainda corrige', r.rejected.map((x) => x.why), ['operator']);
r = await apply(c, game, [{ id: uuid(), kind: 'goal', match_id: m1, side: 1, at: new Date(Date.now() - 12 * 3600000).toISOString() }], 2);
eq('13 h: operador grava', r.rejected, []);
await startedAgo(c, game, '49 hours');
await as(c, 2);
eq('49 h recusa', await code(c.query('select public.night_apply($1,$2)', [game, '[]'])), 'PT410');
eq('49 h ainda lê', (await state(c, game)).closed, true);
await c.end();

// ── members ligado, duas conexões, cancelado, convidado ──
{
  const c = await fresh('t_noite2');
  const game = await openGame(c);
  for (let i = 1; i <= 4; i++) await confirm(c, game, i);
  await as(c, 1);
  const gid = (await one(c, "select public.add_guest($1,'Beto','line') as id", [game])).id;
  await c.query("select public.set_night_rules($1,10,2,'both',0,'members')", [T]);
  const presence = [`${U(1)}:l`, `${U(2)}:l`, `${U(3)}:l`, `${U(4)}:l`, `g:${gid}:l`].sort().join(',');
  await c.query('select public.start_night($1,$2,$3)', [game,
    JSON.stringify(sides([P(1), P(2), { guest_id: gid }], [P(3), P(4)])), presence]);
  eq('convidado no time', (await state(c, game)).sides[0].players.map((p) => p.name).sort(), ['Beto', 'P1', 'P2']);
  await startedAgo(c, game, '10 minutes');
  await as(c, 3);
  eq('quem tem vaga assume', await code(c.query('select public.take_board($1)', [game])), 'ok');
  await as(c, 9);
  eq('sem vaga não assume', await code(c.query('select public.take_board($1)', [game])), '42501');
  const d = await connect('t_noite2');
  await as(d, 1);
  await as(c, 3);
  const ev = (id) => JSON.stringify([{ id: uuid(), kind: 'start', match_id: id, side: 1, other: 2, at: new Date().toISOString() }]);
  await c.query('begin');
  await c.query('select public.night_apply($1,$2)', [game, ev(uuid())]);
  await d.query('select set_config($1,$2,false)', ['request.jwt.claims', JSON.stringify({ sub: U(20), role: 'authenticated' })]);
  const other = d.query('select public.night_apply($1,$2) as r', [game, ev(uuid())]);
  await new Promise((res) => setTimeout(res, 200));
  await c.query('commit');
  eq('duas conexões abrindo partida: uma só', (await other).rows[0].r.rejected.map((x) => x.why), ['open_match']);
  await d.end();
  await as(c, 1);
  await c.query('select public.remove_guest($1)', [gid]);
  eq('tirar o convidado tira do time', (await state(c, game)).sides[0].players.length, 2);
  await as(c, 1);
  await c.query('select public.cancel_team_game($1)', [game]);
  eq('jogo cancelado não tem noite', await state(c, game), null);
  await as(c, 1);
  eq('nem aceita toque', await code(c.query('select public.night_apply($1,$2)', [game, '[]'])), 'PT410');
  await c.end();
}

// ── virada semanal e segunda aplicação ──
{
  const c = await fresh('t_noite3');
  const game = await openGame(c, 2, true);
  for (let i = 1; i <= 4; i++) await confirm(c, game, i);
  await as(c, 1);
  await c.query('select public.start_night($1,$2,$3)', [game, JSON.stringify(sides([P(1), P(2)], [P(3), P(4)])), key([1, 2, 3, 4])]);
  await startedAgo(c, game, '20 hours');
  await as(c, 1);
  eq('virada semanal com a noite aberta', (await one(c, 'select public.roll_team_games($1) as n', [T])).n, 1);
  eq('a noite do jogo antigo fica', (await state(c, game)).sides.length, 2);
  await root(c);
  eq('não cola duas vezes', await code(c.query(read(MIG + NEW))), 'P0001');
  await c.end();
}

console.log(`${done - failed}/${done} conferências passaram`);
process.exit(failed ? 1 : 0);
