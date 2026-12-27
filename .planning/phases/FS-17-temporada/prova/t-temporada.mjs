// Prova local da fase 17 (temporada) num PostgreSQL 16. Nada daqui roda no banco hospedado.
//   PGPORT=<porta> PG_MODULE=<pasta do driver pg> node .planning/phases/FS-17-temporada/prova/t-temporada.mjs
// Usa o stub do Supabase da fase 7 e aplica todas as migrations em ordem. O driver não é dependência do projeto.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const pg = createRequire(import.meta.url)(process.env.PG_MODULE ?? 'pg');
const read = (u) => fs.readFileSync(new URL(u, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const MIG = '../../../../supabase/migrations/';
const NEW = '20270120000000_temporada.sql';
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
  await c.query('alter table public.team_games disable trigger user');
  await c.query(`update public.team_games set starts_at = now() - $2::interval where id = $1`, [game, ago]);
  await c.query('alter table public.team_games enable trigger team_games_reset_mvp');
  await c.query('alter table public.team_games enable trigger team_games_reset_vibes');
  await c.query('alter table public.team_games enable trigger user');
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



// Jogo encerrado há `days` dias, com quem jogou (na ordem em que confirmou).
const played = async (c, days, ns, { reserves = 2, keepers = [], guests = 0 } = {}) => {
  const game = await openGame(c, reserves);
  for (const n of ns) await confirm(c, game, n, keepers.includes(n) ? 'goal' : 'line');
  await as(c, 1);
  for (let i = 0; i < guests; i++) await c.query("select public.add_guest($1,$2,'line')", [game, `Conv ${i + 1}`]);
  await startedAgo(c, game, `${days} days`);
  await root(c);
  await c.query("update public.team_games set status = 'closed' where id = $1", [game]);
  return game;
};
const badges = async (c, n, caller = n) => {
  await as(c, caller);
  return Object.fromEntries((await rows(c, 'select badge, earned_at is not null as has, progress from public.player_badges($1)', [U(n)]))
    .map((b) => [b.badge, [b.has, b.progress]]));
};
const absent = async (c, game, n) => {
  await root(c);
  await c.query('insert into public.game_marks (game_id, team_id, user_id, no_show) values ($1,$2,$3,true) on conflict (game_id, user_id) do update set no_show = true', [game, T, U(n)]);
};
const period = "now() - interval '3 years', now()";

{
  const c = await fresh('t_temporada');
  eq('sem jogo, nada', await badges(c, 2), { seguidos: [false, 0], primeiro: [false, 0], fechou: [false, 0], paredao: [false, 0], trouxe: [false, 0], cinquenta: [false, 0] });
  // 4 jogos com semanas vazias no meio; 3 chega primeiro em todos
  for (const d of [70, 63, 35, 28]) await played(c, d, [3, 2, 4]);
  eq('4 seguidos ainda não', (await badges(c, 2)).seguidos, [false, 4]);
  eq('primeiro a confirmar', (await badges(c, 3)).primeiro, [true, 1]);
  eq('quem não foi o primeiro', (await badges(c, 2)).primeiro, [false, 0]);

  // cancelado no meio não quebra; jogo de ontem ainda não conta (falta pode ser marcada)
  const gone = await openGame(c);
  await startedAgo(c, gone, '21 days');
  await root(c);
  await c.query('alter table public.team_games disable trigger user');
  await c.query("update public.team_games set status = 'cancelled' where id = $1", [gone]);
  await c.query('alter table public.team_games enable trigger user');
  await played(c, 1, [3, 2]);
  eq('jogo recente ainda não conta', (await badges(c, 2)).seguidos, [false, 4]);
  await root(c);
  await c.query("update public.team_games set starts_at = starts_at - interval '13 days' where starts_at > now() - interval '2 days'");
  eq('5 seguidos com semana vazia e cancelado no meio', (await badges(c, 2)).seguidos, [true, 5]);
  eq('5 seguidos para quem também foi', (await badges(c, 3)).seguidos, [true, 5]);
  eq('quem faltou um não tem', (await badges(c, 4)).seguidos, [false, 0]);

  // falta marcada depois não tira o que já foi ganho, mas zera a sequência atual
  await root(c);
  const last = (await one(c, "select id from public.team_games where status = 'closed' order by starts_at desc limit 1")).id;
  await absent(c, last, 2);
  eq('conquista nunca some', (await badges(c, 2)).seguidos, [true, 0]);
  await c.end();
}
{
  // pausa
  const c = await fresh('t_temporada_pausa');
  for (const d of [60, 53]) await played(c, d, [2, 3]);
  await played(c, 46, [3, 4]); // 2 estava machucado
  await root(c);
  await c.query("insert into public.member_breaks (user_id, starts, ends) values ($1, current_date - 50, current_date - 40)", [U(2)]);
  for (const d of [32, 25, 18]) await played(c, d, [2, 4]);
  eq('pausa não quebra a sequência', (await badges(c, 2)).seguidos, [true, 5]);
  eq('sem pausa quebra', (await badges(c, 3)).seguidos, [false, 0]);
  await as(c, 3);
  await c.query('select public.set_injured(true)');
  await c.query('select public.set_injured(true)');
  eq('pausa ligada', (await one(c, 'select public.my_break() is not null as on')).on, true);
  await c.query('select public.set_injured(false)');
  eq('pausa desligada', (await one(c, 'select public.my_break() as d')).d, null);
  eq('ninguém lê a pausa direto', await code(c.query('select * from public.member_breaks')), '42501');
  eq('ninguém grava conquista', await code(c.query("insert into public.badge_awards values ($1,$2,'trouxe',now())", [U(3), T])), '42501');
  eq('conta interna fechada', await code(c.query('select * from public.badge_progress($1)', [T])), '42501');
  await c.end();
}
{
  // sair e voltar, fechou o time, trouxe gente, 50 jogos
  const c = await fresh('t_temporada_saida');
  // 0 reservas: 8 vagas de linha
  await played(c, 90, [2, 3, 4, 5, 6, 7, 8, 9, 10], { reserves: 0 });
  eq('pegou a última vaga', (await badges(c, 9)).fechou, [true, 1]);
  eq('quem ficou na espera não', (await badges(c, 10)).fechou, [false, 0]);
  eq('o penúltimo não', (await badges(c, 8)).fechou, [false, 0]);
  for (const d of [80, 73, 66, 59]) await played(c, d, [2, 3]);
  // 3 sai sem ninguém ter lido as conquistas: o gatilho grava antes
  await root(c);
  await c.query('delete from public.badge_awards');
  await c.query('delete from public.team_members where team_id = $1 and user_id = $2', [T, U(3)]);
  eq('gravou antes de sair', (await badges(c, 3)).seguidos, [true, 0]);
  await root(c);
  await c.query('insert into public.team_members (team_id,user_id) values ($1,$2)', [T, U(3)]);
  eq('voltou e continua tendo', (await badges(c, 3)).seguidos, [true, 0]);

  // convite aceito guarda quem convidou
  await as(c, 1);
  const token = (await one(c, 'insert into public.team_invites (team_id) values ($1) returning token', [T])).token;
  eq('dono sem convidado ainda', (await badges(c, 1)).trouxe, [false, 0]);
  await as(c, 16);
  await c.query('select public.accept_invite($1)', [token]);
  await root(c);
  eq('quem convidou ficou', (await one(c, 'select invited_by from public.team_members where user_id = $1', [U(16)])).invited_by, U(1));
  eq('trouxe por convite', (await badges(c, 1)).trouxe, [true, 1]);
  await played(c, 45, [2, 4], { guests: 1 });
  eq('a lista de conquistas do time', (await (async () => { await as(c, 5); return rows(c, "select count(*)::int as n from public.team_badges($1) where badge = 'trouxe'", [T]); })())[0].n, 1);
  eq('de fora não lê o time', await code((async () => { await as(c, 17); await c.query('select * from public.team_badges($1)', [T]); })()), '42501');
  eq('não lê a de outra pessoa', await code((async () => { await as(c, 4); await c.query('select * from public.player_badges($1)', [U(2)]); })()), '42501');
  eq('admin lê', (await badges(c, 2, 20)).seguidos[0], true);
  eq('anon não chama', await code((async () => { await anon(c); await c.query('select * from public.player_badges($1)', [U(2)]); })()), '42501');

  // convidado que jogou conta para quem levou (dono adicionou) mesmo sem convite
  await root(c);
  await c.query('update public.team_members set invited_by = null');
  await c.query('delete from public.badge_awards');
  eq('trouxe por convidado que jogou', (await badges(c, 1)).trouxe, [true, 1]);

  for (let i = 0; i < 44; i++) await played(c, 400 - i, [2, 4]);
  eq('50 jogos', (await badges(c, 2)).cinquenta, [true, 50]);
  eq('menos de 50', (await badges(c, 4)).cinquenta, [false, 46]);

  // retrospectiva
  await as(c, 2);
  const me = await one(c, `select games, goals, assists, clean_sheets, mvps, 'seguidos' = any(badges) as seg from public.season_recap($1, ${period})`, [T]);
  eq('meus números', [me.games, me.goals, me.mvps, me.seg], [50, 0, 0, true]);
  const team = await one(c, `select games, players, matches, top_name, top_games from public.team_recap($1, ${period})`, [T]);
  eq('números do time', [team.games, team.players, team.matches, team.top_name, team.top_games], [50, 8, 0, 'P2', 50]);
  const before = (await one(c, `select games from public.season_recap($1, ${period})`, [T])).games;
  await root(c);
  await absent(c, (await one(c, 'select id from public.team_games order by starts_at desc limit 1')).id, 2);
  await as(c, 2);
  eq('falta só tira o jogo', (await one(c, `select games from public.season_recap($1, ${period})`, [T])).games, before - 1);
  eq('leitura não fala de falta', Object.keys(await one(c, `select * from public.season_recap($1, ${period})`, [T])).sort(),
    ['assists', 'badges', 'clean_sheets', 'games', 'goals', 'mvps']);
  eq('de fora não lê retrospectiva', await code((async () => { await as(c, 17); await c.query(`select * from public.team_recap($1, ${period})`, [T]); })()), '42501');

  // apagar o time não apaga o que foi ganho
  await root(c);
  await c.query('delete from public.teams where id = $1', [T]);
  eq('time apagado, conquista fica', (await badges(c, 2)).seguidos[0], true);
  // apagar a conta apaga tudo dela
  await root(c);
  await c.query('delete from auth.users where id = $1', [U(2)]);
  eq('conta apagada', (await one(c, 'select count(*)::int as n from public.badge_awards where user_id = $1', [U(2)])).n, 0);
  await c.end();
}
{
  // paredão e conta apagada com o time de pé
  const c = await fresh('t_temporada_gol');
  const game = await openGame(c);
  for (const n of [2, 3, 4, 5]) await confirm(c, game, n);
  await as(c, 1);
  await c.query('select public.start_night($1,$2,$3)', [game, JSON.stringify(sides([P(2, true), P(3)], [P(4, true), P(5)])), key([2, 3, 4, 5])]);
  await startedAgo(c, game, '1 hour');
  await as(c, 1);
  await c.query('select public.take_board($1)', [game]);
  for (let i = 0; i < 5; i++) {
    const m = uuid();
    await apply(c, game, [
      { id: uuid(), kind: 'start', match_id: m, side: 1, other: 2, at: new Date(Date.now() - (10 - i) * 60000).toISOString() },
      { id: uuid(), kind: 'end', match_id: m, reason: 'manual', at: new Date(Date.now() - (10 - i) * 60000 + 30000).toISOString() },
    ]);
  }
  await startedAgo(c, game, '3 days');
  eq('paredão com 5 sem levar gol', (await badges(c, 2)).paredao, [true, 5]);
  eq('linha não é paredão', (await badges(c, 3)).paredao, [false, 0]);
  eq('5 partidas no time', (await (async () => { await as(c, 2); return one(c, `select matches from public.team_recap($1, ${period})`, [T]); })()).matches, 5);
  await root(c);
  eq('apaga a conta com o time de pé', await code(c.query('delete from auth.users where id = $1', [U(3)])), 'ok');

  eq('não cola duas vezes', await code(c.query(read(MIG + NEW))), 'P0001');
  await c.query('rollback');
  const v = read('../17-verify.sql');
  eq('17-verify', (await rows(c, v.slice(v.indexOf('-- 1. Conferência')))).map((x) => x.resultado), ['TUDO CERTO']);
  await c.end();
}

console.log(`${done - failed}/${done} conferências passaram`);
process.exit(failed ? 1 : 0);
