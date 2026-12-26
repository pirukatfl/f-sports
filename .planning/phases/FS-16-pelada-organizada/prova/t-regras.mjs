// Prova local da fase 16 (regras da pelada) num PostgreSQL 16. Nada daqui roda no banco hospedado.
//   PGPORT=<porta> PG_MODULE=<pasta do driver pg> node .planning/phases/FS-16-pelada-organizada/prova/t-regras.mjs
// Usa o stub do Supabase da fase 7 e aplica todas as migrations em ordem. O driver não é dependência do projeto.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const pg = createRequire(import.meta.url)(process.env.PG_MODULE ?? 'pg');
const read = (u) => fs.readFileSync(new URL(u, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const MIG = '../../../../supabase/migrations/';
const NEW = '20270117000000_regras_da_pelada.sql';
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


// Fila de linha: (time de 1-2-1, 2 times) 8 + reservas. Com 0 reservas e 9 confirmados há 1 na espera.
const queue = async (c, game) => { await root(c); return rows(c, 'select user_id, guest_id, answer, place, wait from public.game_queue_full($1) order by answer, place', [game]); };
const waiting = async (c, game) => (await queue(c, game)).filter((q) => q.wait > 0).map((q) => (q.guest_id ? 'conv' : Number(q.user_id.slice(-2))));
const rules = (c, n, a) => code((async () => { await as(c, n); await c.query('select public.set_team_rules($1,$2,$3,$4,$5,$6)', [T, a.priority ?? false, a.hours ?? 24, a.keeper ?? false, a.late ?? 0, a.reminders ?? false]); })());
const marks = async (c, n, game) => { await as(c, n); return rows(c, 'select player, arrived_at is not null as here, no_show, late_out from public.game_marks_list($1) order by player', [game]); };
const service = async (c) => { await root(c); await c.query('set role service_role'); };
const due = async (c) => { await service(c); return (await one(c, 'select public.queue_due_notices() as n')).n; };
const claim = async (c) => { await service(c); return rows(c, 'select * from public.claim_notices(100)'); };
const outbox = async (c) => { await root(c); return rows(c, "select right(user_id::text,2)::int as u, kind, sent_at is not null as sent from public.push_outbox order by 2, 1"); };
const starts = async (c, game, sql) => { await root(c); await c.query('alter table public.team_games disable trigger user'); await c.query(`update public.team_games set starts_at = ${sql}, priority_until = case when priority_until is null then null else ${sql} - interval '24 hours' end where id = $1`, [game]); await c.query('alter table public.team_games enable trigger user'); };

{
  const c = await fresh('t_regras');
  // sem regra: a fila é a de antes
  let game = await openGame(c, 0);
  for (let i = 1; i <= 10; i++) await confirm(c, game, i);
  eq('sem regra: ordem de chegada', await waiting(c, game), [9, 10]);
  await root(c);
  eq('sem regra: jogo sem prazo', (await one(c, 'select priority_until from public.team_games where id=$1', [game])).priority_until, null);
  await as(c, 1);
  await c.query('select public.cancel_team_game($1)', [game]);

  eq('jogador comum não muda regra', await rules(c, 3, { priority: true }), '42501');
  eq('regra inválida', await rules(c, 1, { late: 99 }), '22023');
  await as(c, 1);
  await c.query("select public.set_team_billing($1,'monthly',10,1000,5000)", [T]);
  await c.query("select public.set_member_plan($1,$2,'game')", [T, U(2)]);
  eq('liga a prioridade', await rules(c, 1, { priority: true, hours: 24 }), 'ok');
  game = await openGame(c, 0);
  await root(c);
  eq('prazo gravado 24 h antes', (await one(c, "select priority_until = starts_at - interval '24 hours' as ok from public.team_games where id=$1", [game])).ok, true);
  await confirm(c, game, 2); // avulso chega primeiro
  eq('avulso espera até o prazo, mesmo com vaga', await waiting(c, game), [2]);
  for (let i = 3; i <= 9; i++) await confirm(c, game, i);
  await as(c, 1);
  const gid = (await one(c, "select public.add_guest($1,'Beto','line') as id", [game])).id;
  eq('convidado também espera', await waiting(c, game), [2, 'conv']);
  eq('mensalista passa na frente', (await queue(c, game))[0].user_id, U(3));
  await confirm(c, game, 10); // oitavo mensalista
  eq('lotou de mensalistas', await waiting(c, game), [2, 'conv']);
  // um segundo depois do prazo: ninguém perde a vaga; o avulso continua atrás de quem já tinha
  await root(c);
  await c.query("update public.team_games set priority_until = now() where id=$1", [game]);
  await c.query("update public.team_game_players set answered_at = now() - interval '1 hour' where game_id=$1", [game]);
  eq('prazo passou com a lista cheia', await waiting(c, game), [2, 'conv']);
  await confirm(c, game, 11); // mensalista atrasado vai para o fim
  eq('quem responde depois do prazo entra na fila comum', await waiting(c, game), [2, 'conv', 11]);
  await confirm(c, game, 3, 'out');
  eq('abriu vaga: sobe o primeiro da fila comum', await waiting(c, game), ['conv', 11]);
  eq('aviso de vaga', await outbox(c), [{ u: 2, kind: 'vaga', sent: false }]);
  // trocar o plano não reclassifica
  await as(c, 1);
  await c.query("select public.set_member_plan($1,$2,'game')", [T, U(4)]);
  eq('plano novo só na próxima resposta', await waiting(c, game), ['conv', 11]);
  await as(c, 1);
  await c.query('select public.remove_guest($1)', [gid]);
  eq('convidado sai: o atrasado segue sendo o primeiro', await waiting(c, game), [11]);
}

{
  const c = await fresh('t_regras2');
  await rules(c, 1, { late: 24, keeper: true, reminders: false });
  const game = await openGame(c, 0);
  for (let i = 1; i <= 9; i++) await confirm(c, game, i);
  await confirm(c, game, 10, 'goal');
  await starts(c, game, "now() + interval '30 hours'");
  await confirm(c, game, 1, 'out');
  eq('antes do prazo não é tardia', (await marks(c, 1, game)).length, 0);
  await starts(c, game, "now() + interval '2 hours'");
  await confirm(c, game, 2, 'out');
  eq('depois do prazo é tardia', await marks(c, 2, game), [{ player: U(2), here: false, no_show: false, late_out: true }]);
  eq('outro jogador não vê a desistência', (await marks(c, 3, game))[0].late_out, false);
  eq('quem administra vê', (await marks(c, 1, game))[0].late_out, true);
  await confirm(c, game, 2);
  eq('voltar limpa', (await marks(c, 2, game))[0].late_out, false);
  await as(c, 3);
  eq('cedo demais para chegar', await code(c.query('select public.set_arrival($1)', [game])), 'PT410');
  await starts(c, game, "now() + interval '30 minutes'");
  await as(c, 3);
  eq('cheguei', await code(c.query('select public.set_arrival($1)', [game])), 'ok');
  await as(c, 3);
  eq('não marco os outros', await code(c.query('select public.set_arrival($1,$2)', [game, U(4)])), '42501');
  await as(c, 1);
  eq('dono marca', await code(c.query('select public.set_arrival($1,$2)', [game, U(4)])), 'ok');
  await as(c, 14);
  eq('sem vaga não chega', await code(c.query('select public.set_arrival($1)', [game])), 'P0002');
  eq('o elenco vê quem chegou', (await marks(c, 5, game)).filter((m) => m.here).length, 2);
  await starts(c, game, "now() - interval '2 hours'");
  await as(c, 5);
  eq('jogador comum não marca falta', await code(c.query('select public.set_no_show($1,$2,true)', [game, U(6)])), '42501');
  await as(c, 1);
  await c.query('select public.set_no_show($1,$2,true)', [game, U(6)]);
  await as(c, 6);
  eq('vejo a minha falta', await one(c, 'select * from public.my_absences($1)', [T]), { no_shows: 1, late_outs: 0 });
  await as(c, 7);
  eq('não vejo a dos outros', await rows(c, 'select * from public.team_absences($1)', [T]), []);
  eq('nem pela lista do jogo', (await marks(c, 7, game)).some((m) => m.no_show), false);
  await as(c, 1);
  eq('quem administra vê a lista', (await rows(c, 'select * from public.team_absences($1)', [T])).map((x) => [x.name, x.no_shows]), [['P6', 1]]);
  eq('falta não conta presença', (await rows(c, 'select played from public.team_attendance($1) where user_id=$2', [T, U(6)]))[0].played, 0);
  await as(c, 1);
  const pay = await rows(c, 'select right(user_id::text,2)::int as u, free from public.team_game_payments($1) order by 1', [game]);
  eq('só o goleiro é isento', pay.filter((p) => p.free).map((p) => p.u), [10]);
  await starts(c, game, "now() - interval '49 hours'");
  await as(c, 1);
  eq('falta só até 48 h', await code(c.query('select public.set_no_show($1,$2,true)', [game, U(7)])), 'PT410');
}

{
  const c = await fresh('t_regras3');
  await root(c);
  eq('22h vira 8h', (await one(c, "select public.notice_send_at('2027-01-01 23:00-03') = '2027-01-02 08:00-03'::timestamptz and public.notice_send_at('2027-01-02 07:00-03') = '2027-01-02 08:00-03'::timestamptz and public.notice_send_at('2027-01-02 12:00-03') = '2027-01-02 12:00-03'::timestamptz as ok")).ok, true);
  // A prova pode rodar de madrugada: daqui em diante o "não mande nada à noite" fica desligado.
  await c.query("create or replace function public.notice_send_at(p_now timestamptz) returns timestamptz language sql stable set search_path = '' as 'select p_now'");
  await rules(c, 1, { reminders: true });
  let game = await openGame(c, 0);
  for (let i = 1; i <= 3; i++) await confirm(c, game, i);
  await root(c);
  for (let i = 1; i <= 14; i++) await c.query("insert into public.push_subscriptions (endpoint,user_id,p256dh,auth) values ($1,$2,$3,'aaaaaaaaaa')", [`https://push.test/device-${i}-xxxxxxxxxx`, U(i), 'k'.repeat(30)]);
  eq('cedo: nada', await due(c), 0);
  await starts(c, game, "now() + interval '20 hours'");
  await as(c, 9);
  await c.query('select public.set_notice_pref($1,true)', [T]);
  await as(c, 5);
  eq('carteiro fechado para o app', await code(c.query('select public.queue_due_notices()')), '42501');
  eq('claim fechado', await code(c.query('select * from public.claim_notices(10)')), '42501');
  const d = await connect('t_regras3');
  await d.query('set role service_role');
  await service(c);
  const [a, b] = await Promise.all([c.query('select public.queue_due_notices() as n'), d.query('select public.queue_due_notices() as n')]);
  // 14 no time: 3 responderam, 1 parou de avisar; o dono respondeu e recebe o texto do grupo
  eq('duas chamadas juntas: um aviso por pessoa', a.rows[0].n + b.rows[0].n, 11);
  eq('quem parou não entra', (await outbox(c)).some((o) => o.u === 9), false);
  eq('dono recebe o do grupo', (await outbox(c)).filter((o) => o.kind === 'grupo').map((o) => o.u), [1]);
  await root(c);
  await c.query('update public.push_outbox set send_after = now()'); // a prova pode rodar de madrugada
  await service(c);
  const [x, y] = await Promise.all([c.query('select id from public.claim_notices(100)'), d.query('select id from public.claim_notices(100)')]);
  const ids = [...x.rows, ...y.rows].map((r) => r.id);
  eq('claim sem repetir', [ids.length, new Set(ids).size], [11, 11]);
  await service(c);
  await c.query('select public.finish_notice($1,true,$2)', [ids[0], []]);
  eq('enviado não volta', (await claim(c)).length, 0);
  await confirm(c, game, 4);
  await root(c);
  await c.query("update public.push_outbox set claimed_at = now() - interval '11 minutes' where sent_at is null");
  eq('respondeu: o lembrete cai', (await claim(c)).some((n) => n.endpoint.includes('device-4-')), false);
  await root(c);
  await c.query("update public.push_outbox set claimed_at = null, tries = 3 where sent_at is null");
  eq('3 tentativas e para', (await claim(c)).length, 0);
  await starts(c, game, "now() + interval '2 hours'");
  eq('3 h antes: quem tem vaga', await due(c) > 0, true);
  eq('lembrete de 3 h', (await outbox(c)).filter((o) => o.kind === 'lembrete3').map((o) => o.u), [1, 2, 3, 4]);
  await root(c);
  await c.query('update public.team_games set starts_at = now() + interval \'3 days\' where id=$1', [game]);
  eq('remarcado apaga a fila de avisos', (await outbox(c)).length, 0);
  await d.end();
  // jogo semanal que ninguém abriu
  await as(c, 1);
  await c.query('select public.cancel_team_game($1)', [game]);
  game = await openGame(c, 0, true);
  await starts(c, game, "now() - interval '20 hours'");
  await due(c);
  await root(c);
  eq('o carteiro vira a semana', (await one(c, "select count(*)::int as n from public.team_games where status='open' and starts_at > now()")).n, 1);
  eq('não cola duas vezes', await code(c.query(read(MIG + NEW))), 'P0001');
  await c.query('rollback');
  const v = read('../16-verify.sql');
  eq('16-verify', (await rows(c, v.slice(v.indexOf('-- 1. Conferência')))).map((x) => x.resultado), ['TUDO CERTO']);
}

console.log(`${done - failed}/${done} conferências passaram`);
process.exit(failed ? 1 : 0);
