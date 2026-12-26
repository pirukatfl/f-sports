// Prova local da fase 15 (resenha) num PostgreSQL 16. Nada daqui roda no banco hospedado.
//   PGPORT=<porta> PG_MODULE=<pasta do driver pg> node .planning/phases/FS-15-resenha/prova/t-resenha.mjs
// Usa o stub do Supabase da fase 7 e aplica todas as migrations em ordem. O driver não é dependência do projeto.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const pg = createRequire(import.meta.url)(process.env.PG_MODULE ?? 'pg');
const read = (u) => fs.readFileSync(new URL(u, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const MIG = '../../../../supabase/migrations/';
const NEW = '20270116000000_resenha.sql';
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
  await c.query('alter table public.team_games disable trigger team_games_reset_vibes');
  await c.query(`update public.team_games set starts_at = now() - $2::interval where id = $1`, [game, ago]);
  await c.query('alter table public.team_games enable trigger team_games_reset_mvp');
  await c.query('alter table public.team_games enable trigger team_games_reset_vibes');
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

const c = await fresh('t_resenha');
const game = await openGame(c);
for (let i = 1; i <= 6; i++) await confirm(c, game, i);
await as(c, 1);
const gid = (await one(c, "select public.add_guest($1,'Beto','line') as id", [game])).id;
const G = `g:${gid}`;
await startedAgo(c, game, '1 hour');
const t = (min) => new Date(Date.now() - (50 - min) * 60000).toISOString();
await as(c, 1);
const presence = [...[1, 2, 3, 4, 5, 6].map((n) => `${U(n)}:l`), `${G}:l`].sort().join(',');
await c.query('select public.start_night($1,$2,$3)', [game,
  JSON.stringify(sides([P(1, true), P(2), { guest_id: gid }], [P(3, true), P(4)], [P(5), P(6)])), presence]);

const m1 = uuid(), g1 = uuid(), g2 = uuid(), g3 = uuid(), g4 = uuid();
const author = (ref, scorer, assist = null, at = t(5), own = false) =>
  ({ id: uuid(), kind: 'author', ref, scorer, assist, own_goal: own, at });
const goals = (r) => r.state.matches[0].goals.map((g) => [g.scorer, g.assist, g.own_goal]);
const scorers = async (n = 1, from = '2000-01-01', to = '2100-01-01') => {
  await as(c, n);
  return rows(c, 'select * from public.team_scorers($1,$2,$3)', [T, from, to]);
};
const line = (list, n) => { const x = list.find((r) => r.user_id === U(n)); return x && [x.games, x.goals, x.assists, x.keeper_matches, x.clean_sheets]; };

let r = await apply(c, game, [
  { id: uuid(), kind: 'start', match_id: m1, side: 1, other: 2, at: t(1) },
  { id: g1, kind: 'goal', match_id: m1, side: 1, at: t(2) },
  author(g1, U(2), U(1)),
  { id: g2, kind: 'goal', match_id: m1, side: 1, at: t(3) },
  author(g2, G, U(2)),
  { id: g3, kind: 'goal', match_id: m1, side: 1, at: t(4) },
  author(g3, U(4), null, t(5), true),
  { id: g4, kind: 'goal', match_id: m1, side: 1, at: t(4.5) },
]);
eq('tudo aceito', r.rejected, []);
eq('placar conta com e sem autor', [r.state.matches[0].score_a, r.state.matches[0].score_b], [4, 0]);
eq('autores', goals(r), [[U(2), U(1), false], [G, U(2), false], [U(4), null, true], [null, null, false]]);
r = await apply(c, game, [
  author(g1, U(2), U(2)), author(g1, null, U(1)), author(g3, U(4), U(1), t(6), true),
  author(uuid(), U(2)), author(g4, U(9)), author(g4, U(1), U(9)),
]);
eq('recusas', r.rejected.map((x) => x.why), ['invalid', 'invalid', 'invalid', 'invalid', 'player', 'player']);
let s = await scorers();
eq('autor: 1 gol, 1 passe', line(s, 2), [1, 1, 1, 0, 0]);
eq('passe e goleiro antes do fim', line(s, 1), [1, 0, 1, 0, 0]);
eq('gol contra não conta', line(s, 4), [1, 0, 0, 0, 0]);
eq('convidado fora da artilharia', s.length, 6);
r = await apply(c, game, [author(g1, U(1), null, t(7))]);
eq('troca de autor: vale o último', goals(r)[0], [U(1), null, false]);
r = await apply(c, game, [author(g1, U(2), U(1), t(6))]);
eq('autor atrasado não passa por cima', goals(r)[0], [U(1), null, false]);
r = await apply(c, game, [{ id: uuid(), kind: 'void', ref: g1, at: t(8) }]);
eq('gol desfeito com autor', [r.state.matches[0].score_a, line(await scorers(), 1)], [3, [1, 0, 0, 0, 0]]);
r = await apply(c, game, [
  { id: uuid(), kind: 'swap', side: 3, ref: U(3), at: t(8.5) },
  { id: uuid(), kind: 'end', match_id: m1, reason: 'manual', at: t(9) },
]);
s = await scorers();
eq('Paredão fica com quem estava no gol', [line(s, 1).slice(3), line(s, 3).slice(3)], [[1, 1], [1, 0]]);

// saída do time e convidado apagado: o gol fica
await root(c);
await c.query('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(2)]);
eq('saiu do time, segue na artilharia', line(await scorers(), 2), [1, 0, 1, 0, 0]);
await as(c, 1);
await c.query('select public.remove_guest($1)', [gid]);
s = await state(c, game);
eq('convidado apagado: gol fica sem nome', [s.matches[0].score_a, s.matches[0].goals.map((g) => g.scorer)], [3, [null, U(4), null]]);
eq('fora do período não conta', (await scorers(1, '2000-01-01', '2000-02-01')).length, 0);
await as(c, 16);
eq('de fora não lê a artilharia', await code(c.query('select * from public.team_scorers($1,now(),now())', [T])), '42501');

// quem administra corrige sem tomar o placar; jogador comum não
await as(c, 1);
await c.query('select public.set_team_manager($1,$2,true)', [T, U(3)]);
r = await apply(c, game, [author(g4, U(3), null, new Date().toISOString())], 3);
eq('administrador corrige o autor sem ser operador', [r.rejected, goals(r).at(-1)], [[], [U(3), null, false]]);
await as(c, 4);
eq('jogador comum não corrige', await code(c.query('select public.night_apply($1,$2)', [game, '[]'])), '42501');
await startedAgo(c, game, '47 hours');
r = await apply(c, game, [author(g4, U(4), null, new Date().toISOString())]);
eq('47 h: ainda corrige', r.rejected.filter((x) => x.why === 'time').length + r.done.length, 1);
await startedAgo(c, game, '49 hours');
await as(c, 1);
eq('49 h recusa', await code(c.query('select public.night_apply($1,$2)', [game, '[]'])), 'PT410');
await c.end();

// ── nota rápida ──
{
  const c = await fresh('t_resenha2', {});
  const game = await openGame(c);
  for (let i = 1; i <= 5; i++) await confirm(c, game, i);
  const vibe = async (n, rated, v) => { await as(c, n); return code(c.query('select public.set_game_vibe($1,$2,$3)', [game, U(rated), v])); };
  const mine = async (n) => { await as(c, n); return rows(c, 'select votes, average::float as average from public.my_game_vibes($1)', [game]); };
  eq('antes do jogo', await vibe(1, 2, 3), 'PT423');
  await startedAgo(c, game, '1 hour');
  eq('nota', await vibe(1, 2, 3), 'ok');
  eq('em si', await vibe(1, 1, 3), '22023');
  eq('em quem não jogou', await vibe(1, 9, 3), '22023');
  eq('fora da faixa', await vibe(1, 2, 4), '22023');
  eq('quem não jogou não dá', await vibe(9, 2, 3), '42501');
  eq('de fora não dá', await vibe(16, 2, 3), '42501');
  await vibe(3, 2, 2);
  await as(c, 1);
  eq('vejo o que dei', (await rows(c, 'select vibe from public.my_given_vibes($1)', [game])), [{ vibe: 3 }]);
  await as(c, 2);
  eq('não vejo o que os outros deram', (await rows(c, 'select * from public.my_given_vibes($1)', [game])), []);
  eq('tabela não se lê', await code(c.query('select * from public.game_vibes')), '42501');
  eq('moderação é só do admin', await code(c.query('select * from public.admin_game_vibes($1)', [game])), '42501');
  await as(c, 1);
  eq('nem o dono', await code(c.query('select * from public.admin_game_vibes($1)', [game])), '42501');
  await vibe(4, 2, 3);
  eq('aberta: média escondida', await mine(2), []);
  await startedAgo(c, game, '25 hours');
  eq('fechada não vota', await vibe(5, 2, 1), 'PT410');
  eq('3 votos: média', await mine(2), [{ votes: 3, average: 2.7 }]);
  eq('outro não vê a minha', await mine(3), []);
  await as(c, 20);
  eq('admin modera', (await rows(c, 'select * from public.admin_game_vibes($1)', [game])).length, 3);
  await c.query('select public.admin_delete_vibe($1,$2,$3)', [game, U(1), U(2)]);
  eq('2 votos: nada', await mine(2), []);
  await as(c, 1);
  await root(c);
  await c.query("update public.team_games set status = 'cancelled' where id = $1", [game]);
  eq('cancelado apaga', (await one(c, 'select count(*)::int as n from public.game_vibes')).n, 0);
  eq('não cola duas vezes', await code(c.query(read(MIG + NEW))), 'P0001');
  await c.query('rollback');
  const v = read('../15-verify.sql');
  const block1 = v.slice(v.indexOf('-- 1. Conferência'));
  eq('15-verify', (await rows(c, block1)).map((x) => x.resultado), ['TUDO CERTO']);
  await c.end();
}

console.log(`${done - failed}/${done} conferências passaram`);
process.exit(failed ? 1 : 0);
