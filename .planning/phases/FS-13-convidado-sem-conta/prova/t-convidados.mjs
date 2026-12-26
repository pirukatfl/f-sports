// Prova local da fase 13 (convidado sem conta) num PostgreSQL 16. Nada daqui roda no banco hospedado.
//   PGPORT=<porta> PG_MODULE=<pasta do driver pg> node .planning/phases/FS-13-convidado-sem-conta/prova/t-convidados.mjs
// Usa o stub do Supabase da fase 7 e aplica todas as migrations em ordem. O driver não é dependência do projeto.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const pg = createRequire(import.meta.url)(process.env.PG_MODULE ?? 'pg');
const read = (u) => fs.readFileSync(new URL(u, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const MIG = '../../../../supabase/migrations/';
const NEW = '20270114000000_convidados.sql';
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
const SECRET = (n) => `segredo-do-aparelho-${n}`.padEnd(40, 'x');
const join = async (c, token, name, answer = 'line', secret = SECRET(name)) => {
  await anon(c);
  return one(c, 'select * from public.guest_join($1,$2,$3,$4)', [token, name, answer, secret]);
};
const link = async (c, active = true, rotate = false, n = 1) => {
  await as(c, n);
  return (await one(c, 'select public.set_guest_link($1,$2,$3) as t', [T, active, rotate])).t;
};

// ───────── Regressão: sem convidados, nada muda ─────────
{
  const c = await fresh('t13_reg', { upTo: NEW });
  const game = await openGame(c, 0);
  for (let i = 1; i <= 11; i++) await confirm(c, game, i);
  await confirm(c, game, 12, 'goal');
  await as(c, 1);
  await c.query("select public.set_team_billing($1,'game',null,1500,0)", [T]);
  await startedAgo(c, game, '1 hour');
  await as(c, 1);
  await c.query('select public.set_game_paid($1,$2,true)', [game, U(2)]);
  const snap = async () => {
    const out = {};
    await root(c);
    out.fila = await rows(c, 'select * from public.game_queue($1) order by answer, place', [game]);
    await as(c, 1);
    out.resumo = await rows(c, 'select * from public.team_game_summary($1)', [T]);
    out.lista = await rows(c, 'select * from public.team_game_list($1) order by user_id', [game]);
    out.presenca = await rows(c, 'select * from public.team_attendance($1) order by user_id', [T]);
    out.cobranca = await rows(c, 'select * from public.team_game_payments($1) order by user_id', [game]);
    out.mvp = await rows(c, 'select * from public.team_mvp($1)', [T]);
    return out;
  };
  const before = await snap();
  await root(c);
  await c.query(read(MIG + NEW));
  eq('regressão', await snap(), before);
  await root(c);
  eq('segunda aplicação recusada', await code(c.query(read(MIG + NEW))), 'P0001');
  await c.end();
}

// ───────── Fila, limites, link público, permissões ─────────
{
  const c = await fresh('t13_main');
  const game = await openGame(c, 2); // 10 de linha, 2 de gol
  for (let i = 1; i <= 9; i++) await confirm(c, game, i);
  await anon(c);
  eq('anon sem link', await code(c.query('select * from public.guest_game($1)', [T])), 'P0002');
  let token = await link(c);
  const beto = await join(c, token, '  Beto \n  Silva ');
  eq('9 membros + 1 convidado: convidado tem vaga', beto.wait, 0);
  eq('próximo membro vai para a espera', (await confirm(c, game, 10)).wait, 1);
  eq('resumo conta o convidado', await summary(c), { line_spots: 10, line_in: 10, goal_spots: 2, goal_in: 0, my_wait: 0 });
  eq('gol separado da linha', (await join(c, token, 'Nando', 'goal')).wait, 0);
  await anon(c);
  const info = await one(c, 'select * from public.guest_game($1)', [token]);
  eq('o que o link mostra', Object.keys(info), ['team_name', 'sport_label', 'starts_at', 'place', 'has_goal', 'line_spots', 'line_in',
    'goal_spots', 'goal_in', 'waiting']);
  eq('contagem do link', [info.line_in, info.goal_in, info.waiting], [10, 1, 1]);
  await root(c);
  eq('nome limpo', (await one(c, 'select name from public.team_game_guests where id=$1', [beto.guest_id])).name, 'Beto Silva');
  eq('segredo só em hash', (await one(c, 'select secret_hash ~ $1 as ok from public.team_game_guests where id=$2',
    ['^[0-9a-f]{64}$', beto.guest_id])).ok, true);

  await anon(c);
  for (const table of ['team_game_guests', 'team_guest_links', 'team_draw_guests', 'team_game_players', 'profiles']) {
    eq(`anon não lê ${table}`, ['42501', 'ok'].includes(await code(c.query(`select * from public.${table}`))) &&
      (await rows(c, `select * from public.${table}`).catch(() => [])).length === 0, true);
  }
  for (const [sql, args] of [
    ['select * from public.team_game_guests_list($1)', [game]], ['select public.add_guest($1,$2,$3)', [game, 'Zé', 'line']],
    ['select public.remove_guest($1)', [beto.guest_id]], ['select public.guest_team($1)', [token]],
  ]) eq(`anon não chama ${sql}`, await code(c.query(sql, args)), '42501');
  eq('nome curto', await code(join(c, token, 'A')), '22023');
  eq('nome longo', await code(join(c, token, 'A'.repeat(41))), '22023');
  eq('segredo curto', await code(join(c, token, 'Duda', 'line', 'abc')), '22023');
  eq('resposta out não existe', await code(join(c, token, 'Duda', 'out')), '22023');
  eq('token errado', await code(join(c, T, 'Duda')), 'P0002');

  // Segredo e desistência
  await anon(c);
  eq('status só do aparelho', (await rows(c, 'select name, wait from public.guest_status($1,$2)', [token, SECRET('  Beto \n  Silva ')])),
    [{ name: 'Beto Silva', wait: 0 }]);
  eq('segredo errado não tira', await code(c.query('select public.guest_leave($1,$2,$3)', [token, beto.guest_id, SECRET('outro')])), 'P0002');
  await c.query('select public.guest_leave($1,$2,$3)', [token, beto.guest_id, SECRET('  Beto \n  Silva ')]);
  eq('saída do convidado promove o membro', (await summary(c, 10)).my_wait, 0);

  // Jogador comum
  await as(c, 2);
  eq('jogador não adiciona', await code(c.query('select public.add_guest($1,$2,$3)', [game, 'Zé', 'line'])), '42501');
  eq('jogador não mexe no link', await code(c.query('select public.set_guest_link($1,true)', [T])), '42501');
  eq('jogador não vê o token', (await rows(c, 'select * from public.team_guest_links')).length, 0);
  eq('jogador não vê nível nem pagamento', (await rows(c, 'select * from public.team_guest_details($1)', [game])).length, 0);
  eq('jogador vê os convidados', (await rows(c, 'select name from public.team_game_guests_list($1)', [game])).map((r) => r.name), ['Nando']);
  eq('jogador abre o link como elenco', (await one(c, 'select public.guest_team($1) as t', [token])).t, T);
  await as(c, 16);
  eq('de fora não é do time', (await one(c, 'select public.guest_team($1) as t', [token])).t, null);
  eq('de fora não lê convidados', (await rows(c, 'select * from public.team_game_guests_list($1)', [game])).length, 0);

  // Dono e admin; troca de vaga, promoção
  await confirm(c, game, 10, 'out');
  await as(c, 1);
  const ze = (await one(c, 'select public.add_guest($1,$2,$3,$4) as id', [game, 'Zé', 'line', 85])).id;
  eq('dono vê o nível', (await rows(c, 'select level, paid from public.team_guest_details($1) where guest_id=$2', [game, ze])), [{ level: 85, paid: false }]);
  eq('membro depois do convidado espera', (await confirm(c, game, 11)).wait, 1);
  await as(c, 20);
  eq('admin tira e promove', (await one(c, 'select public.remove_guest($1) as p', [ze])).p, [U(11)]);
  await as(c, 1);
  eq('nível fora da faixa', await code(c.query('select public.add_guest($1,$2,$3,$4)', [game, 'Zé', 'line', 120])), '23514');

  // Link desligado e trocado
  await link(c, false);
  await anon(c);
  eq('link desligado', await code(c.query('select * from public.guest_game($1)', [token])), 'P0002');
  await link(c, true);
  const novo = await link(c, true, true);
  eq('trocar muda o token', novo === token, false);
  await anon(c);
  eq('token antigo morre', await code(c.query('select * from public.guest_game($1)', [token])), 'P0002');
  token = novo;

  // Limite por aparelho e por jogo
  for (let i = 1; i <= 3; i++) await join(c, token, `Ap${i}`, 'line', SECRET('mesmo'));
  eq('3 por aparelho', await code(join(c, token, 'Ap4', 'line', SECRET('mesmo'))), 'PT429');
  for (let i = 1; i <= 6; i++) await join(c, token, `G${i}`);
  eq('10 por jogo', await code(join(c, token, 'G7')), 'PT429');
  await as(c, 1);
  eq('10 por jogo também para o dono', await code(c.query('select public.add_guest($1,$2,$3)', [game, 'Zé', 'line'])), 'PT429');

  // Conta bloqueada
  await as(c, 20);
  await c.query('select public.set_user_blocked($1,true)', [U(2)]);
  await as(c, 2);
  eq('bloqueada não usa o link', await code(c.query('select * from public.guest_game($1)', [token])), '42501');
  eq('bloqueada não lê convidados', (await rows(c, 'select * from public.team_game_guests_list($1)', [game])).length, 0);
  eq('bloqueada não lê o sorteio', (await rows(c, 'select * from public.team_draw_guests')).length, 0);
  await as(c, 20);
  await c.query('select public.set_user_blocked($1,false)', [U(2)]);

  // Jogo começou
  await startedAgo(c, game, '1 hour');
  eq('jogo começou: não entra', await code(join(c, token, 'Tarde', 'line', SECRET('t'))), 'PT423');
  await anon(c);
  eq('jogo começou: ainda mostra', await code(c.query('select * from public.guest_game($1)', [token])), 'ok');

  // Cobrança
  await root(c);
  const g1 = (await one(c, "select id from public.team_game_guests where name='G1'")).id;
  await as(c, 1);
  await c.query('select public.set_guest_paid($1,true)', [g1]);
  eq('pago', (await one(c, 'select paid from public.team_guest_details($1) where guest_id=$2', [game, g1])).paid, true);
  await c.query('select public.set_game_billing_closed($1,true)', [game]);
  eq('cobrança encerrada', await code(c.query('select public.set_guest_paid($1,false)', [g1])), 'PT414');
  await as(c, 2);
  eq('jogador não marca pago', await code(c.query('select public.set_guest_paid($1,true)', [g1])), '42501');

  // Nome apagado depois de 90 dias, sem mudar a fila
  await root(c);
  const fila = await rows(c, 'select user_id, wait from public.game_queue($1) order by user_id', [game]);
  await startedAgo(c, game, '91 days');
  await as(c, 1);
  await c.query('select public.roll_team_games($1)', [T]);
  await root(c);
  eq('nomes apagados', await rows(c, 'select distinct name, secret_hash from public.team_game_guests'), [{ name: 'Convidado', secret_hash: null }]);
  eq('fila do jogo antigo igual', await rows(c, 'select user_id, wait from public.game_queue($1) order by user_id', [game]), fila);
  await c.end();
}

// ───────── Sem goleiro, jogo semanal e cancelamento ─────────
{
  const c = await fresh('t13_week');
  const game = await openGame(c, 0, true);
  const token = await link(c);
  await join(c, token, 'Beto');
  await as(c, 1);
  await c.query('select public.cancel_team_game($1)', [game]);
  await root(c);
  eq('cancelar tira os convidados', (await one(c, 'select count(*)::int n from public.team_game_guests')).n, 0);
  await anon(c);
  const next = await one(c, 'select * from public.guest_game($1)', [token]);
  eq('semanal: link mostra o próximo', [next.line_in, next.line_spots], [0, 8]);
  await root(c);
  const open = (await one(c, "select id from public.team_games where status='open'")).id;
  await startedAgo(c, open, '13 hours');
  await anon(c);
  eq('semanal passado: o link vira a semana sozinho', (await one(c, 'select starts_at > now() as ok from public.guest_game($1)', [token])).ok, true);
  await root(c);
  eq('um jogo aberto só', (await one(c, "select count(*)::int n from public.team_games where status='open'")).n, 1);
  await as(c, 1);
  const g2 = (await one(c, "select id from public.team_games where status='open'")).id;
  await c.query('select public.cancel_team_game($1)', [g2]);
  await root(c);
  await c.query("update public.sports set has_goalkeeper=false where key='futsal'");
  await anon(c);
  eq('sem goleiro, gol recusado', await code(join(c, token, 'Gil', 'goal')), '22023');
  await root(c);
  await c.query("update public.team_games set status='cancelled' where status='open'");
  await anon(c);
  eq('sem jogo aberto', await code(c.query('select * from public.guest_game($1)', [token])), 'PT410');
  await c.end();
}

// ───────── Duas conexões na última vaga e no limite ─────────
{
  const c = await fresh('t13_race');
  const game = await openGame(c, 0); // 8 de linha
  for (let i = 1; i <= 7; i++) await confirm(c, game, i);
  const token = await link(c);
  const clients = [];
  for (let i = 0; i < 12; i++) clients.push(await connect('t13_race'));
  const [a, b] = await Promise.all(clients.slice(0, 2).map((x, i) => join(x, token, `R${i}`)));
  eq('última vaga: um entra, o outro espera', [a.wait, b.wait].sort(), [0, 1]);
  const rs = await Promise.all(clients.map((x, i) => code(join(x, token, `L${i}`))));
  eq('limite com entradas simultâneas', [rs.filter((r) => r === 'ok').length, rs.filter((r) => r === 'PT429').length], [8, 4]);
  for (const x of clients) await x.end();
  await c.end();
}

// ───────── MVP ─────────
{
  const c = await fresh('t13_mvp');
  const game = await openGame(c, 0); // 8 de linha
  const token = await link(c);
  const g = await join(c, token, 'Beto');
  for (let i = 1; i <= 8; i++) await confirm(c, game, i);
  await startedAgo(c, game, '1 hour');
  await as(c, 1);
  eq('voto em convidado recusado', (await code(c.query('select public.vote_mvp($1,$2)', [game, g.guest_id]))) === 'ok', false);
  eq('membro da espera não vota', (await code(c.query('select public.vote_mvp($1,$2)', [game, U(8)]))) === 'ok', false);
  await c.query('select public.vote_mvp($1,$2)', [game, U(2)]);
  // Votação fechada sem ninguém ler: tirar o convidado (até 12 h depois não dá mais) usa a lista antiga.
  await startedAgo(c, game, '25 hours');
  await root(c);
  await c.query('select public.settle_game_mvp($1)', [game]);
  eq('elegíveis não contam o convidado', (await one(c, 'select eligible from public.game_mvp_results where game_id=$1', [game])).eligible, 7);
  await as(c, 1);
  eq('jogo passado: não mexe em convidado', await code(c.query('select public.remove_guest($1)', [g.guest_id])), 'PT410');
  await c.end();
}

// ───────── Sorteio ─────────
{
  const c = await fresh('t13_draw');
  const game = await openGame(c, 2);
  await confirm(c, game, 1);
  await confirm(c, game, 2);
  await as(c, 1);
  const g = (await one(c, 'select public.add_guest($1,$2,$3) as id', [game, 'Beto', 'line'])).id;
  const gk = (await one(c, 'select public.add_guest($1,$2,$3) as id', [game, 'Nando', 'goal'])).id;
  const key = [`${U(1)}:l`, `${U(2)}:l`, `g:${g}:l`, `g:${gk}:g`].sort().join(',');
  const picks = [{ user_id: U(1), side: 1, slot: 2 }, { user_id: U(2), side: 2, slot: 2 }];
  const guests = [{ guest_id: gk, side: 1, slot: 1 }, { guest_id: g, side: null, slot: null, bench: 2 }];
  const save = (p, gs, presence = key, gameId = game) => code(c.query(
    "select public.save_team_draw($1,'equilibrado',$2,'1-2-1',true,$3,$4,$5)",
    [T, JSON.stringify(p), gameId, presence, gs && JSON.stringify(gs)]));
  eq('sorteio com convidados', await save(picks, guests), 'ok');
  await as(c, 3);
  eq('elenco lê os convidados do sorteio', await rows(c, 'select name, side, slot, bench from public.team_draw_guests order by name'),
    [{ name: 'Beto', side: null, slot: null, bench: 2 }, { name: 'Nando', side: 1, slot: 1, bench: null }]);
  await as(c, 16);
  eq('de fora não lê o sorteio', (await rows(c, 'select * from public.team_draw_guests')).length, 0);
  await as(c, 1);
  eq('vaga repetida entre as tabelas', await save(picks, [{ guest_id: gk, side: 1, slot: 2 }]), '22023');
  eq('convidado de outro jogo', await save(picks, [{ guest_id: T, side: 1, slot: 1 }]), '22023');
  eq('presença mudada', await save(picks, guests, `${U(1)}:l,${U(2)}:l`), 'PT412');
  eq('convidado exige jogo', await save(picks, guests, null, null), '22023');
  eq('app antigo, sem p_guests', await code(c.query("select public.save_team_draw(p_team => $1, p_mode => 'equilibrado', p_picks => $2::jsonb)",
    [T, JSON.stringify(picks)])), 'ok');
  eq('sorteio novo apaga os convidados do anterior', (await rows(c, 'select * from public.team_draw_guests')).length, 0);
  await c.end();
}

console.log(`${done - failed}/${done} conferências passaram`);
process.exit(failed ? 1 : 0);
