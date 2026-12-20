// Prova local do MVP da partida. Uso: PGPORT=<porta> node t-mvp.mjs
// Cada caso imprime "ok" ou "FALHOU". Jogos e votos do passado entram como dono do banco; as chamadas do app, como
// authenticated (request.jwt.claims). Nunca afrouxe uma regra da migration para um caso passar.
import { fresh, as, asAnon, root, code, sqlstate, waitForSafeClock, client, read, MIG, NEW } from './lib.mjs';
import { seed, U, T } from './seed.mjs';

const results = [];
const check = (grupo, nome, got, want) => {
  const pass = typeof want === 'function' ? want(got) : JSON.stringify(got) === JSON.stringify(want);
  results.push({ grupo, nome, pass, got });
  console.log(`${pass ? 'ok    ' : 'FALHOU'} [${grupo}] ${nome}${pass ? '' : ' -> ' + JSON.stringify(got)}`);
};
const note = (grupo, nome, texto) => { results.push({ grupo, nome, pass: true, got: texto, note: true }); console.log(`nota   [${grupo}] ${nome}: ${texto}`); };
const scalar = async (c, q, p) => (await c.query(q, p)).rows[0];

const c = await fresh('mvp1');
console.log('versão:', (await scalar(c, 'select version() v')).v);
await seed(c);
await waitForSafeClock(c);

// ───────── novo jogo, presença e votos como dono do banco ─────────
const BRT = `(now() at time zone 'America/Sao_Paulo')`;
const YESTERDAY_20 = `((((${BRT})::date - 1) + time '20:00') at time zone 'America/Sao_Paulo')`;
const AGO = (s) => `now() - interval '${s}'`;
const AT = (s) => `'${s}'::timestamptz`;
let tn = 100;
async function team(members, owner = U(1)) {
  await root(c);
  const id = `10000000-0000-4000-8000-${String(++tn).padStart(12, '0')}`;
  await c.query(`insert into public.teams (id, name, owner_id, sport) values ($1, 'Time prova', $2, 'futsal')`, [id, owner]);
  for (const u of members) await c.query('insert into public.team_members (team_id, user_id) values ($1,$2) on conflict do nothing', [id, u]);
  return id;
}
// at = expressão SQL timestamptz; o jogo passado entra "closed" (só um aberto por time)
async function game(team_, at, { status = 'closed', weekly = false, reserves = 4 } = {}) {
  await root(c);
  const r = await c.query(`insert into public.team_games (team_id, starts_at, place, reserves, status, weekly, created_by)
                           values ($1, ${at}, 'Quadra', $2, $3, $4, $5) returning id`, [team_, reserves, status, weekly, U(1)]);
  return r.rows[0].id;
}
async function present(team_, g, users, answer = 'line') {
  await root(c);
  for (const u of users) await c.query('insert into public.team_game_players (game_id, team_id, user_id, answer) values ($1,$2,$3,$4)', [g, team_, u, answer]);
}
async function votes(team_, g, pairs) {
  await root(c);
  for (const [a, b] of pairs) await c.query('insert into public.game_mvp_votes (game_id, team_id, voter_id, voted_id) values ($1,$2,$3,$4)', [g, team_, a, b]);
}
const nVotes = async (g) => { await root(c); return (await scalar(c, 'select count(*)::int n from public.game_mvp_votes where game_id = $1', [g])).n; };
const nResult = async (g) => { await root(c); return (await scalar(c, 'select (select count(*)::int from public.game_mvp_results where game_id = $1) r, (select count(*)::int from public.game_mvp_tally where game_id = $1) t', [g])); };
const mvp = async (u, team_) => { await as(c, u); return (await c.query('select * from public.team_mvp($1)', [team_])).rows[0]; };
const settle = async (u, team_) => { await as(c, u); return (await c.query('select public.settle_team_mvps($1) n', [team_])).rows[0].n; };
const vote = async (u, g, voted) => { await as(c, u); return code(c.query('select public.vote_mvp($1,$2)', [g, voted])); };
const rowsAs = async (u, q, p) => { await as(c, u); return (await c.query(q, p)).rows; };
const ids = (arr) => arr.map((m) => m.user_id).sort();

// ═════════ Caminho do traçador: quem jogou vota e o MVP aparece ═════════
{
  const G = 'tracer';
  const g1 = await game(T, AGO('1 minute'), { status: 'open' });
  await present(T, g1, [U(2), U(3), U(4)]);
  check(G, 'P1 vota em P3', await vote(U(2), g1, U(4)), 'ok');
  check(G, 'P2 vota em P3', await vote(U(3), g1, U(4)), 'ok');
  check(G, 'P3 vota em P1', await vote(U(4), g1, U(2)), 'ok');
  const a = await mvp(U(2), T);
  check(G, 'team_mvp aberto: fase, vagas, votantes', [a.phase, a.eligible, a.voters, a.can_vote, a.settled], ['open', 3, 3, true, false]);
  check(G, 'team_mvp aberto: meu voto é P3', a.my_vote, U(4));
  check(G, 'team_mvp aberto: sem MVP à mostra', a.mvps, []);
  check(G, 'team_mvp aberto: candidatos são os outros dois', ids(a.candidates), [U(3), U(4)]);

  // avançar o relógio: jogo de ontem às 20:00 de Brasília, com a mesma presença e os mesmos votos
  await root(c);
  await c.query(`update public.team_games set status = 'cancelled' where id = $1`, [g1]);
  const g2 = await game(T, YESTERDAY_20, { status: 'open' });
  await present(T, g2, [U(2), U(3), U(4)]);
  await votes(T, g2, [[U(2), U(4)], [U(3), U(4)], [U(4), U(2)]]);
  check(G, 'settle_team_mvps por um membro comum devolve 1', await settle(U(3), T), 1);
  const b = await mvp(U(2), T);
  check(G, 'team_mvp fechado e apurado', [b.phase, b.settled, b.eligible, b.voters], ['closed', true, 3, 3]);
  check(G, 'MVP é P3 com 2 votos', b.mvps.map((m) => [m.user_id, m.votes]), [[U(4), 2]]);
  check(G, 'a segunda chamada devolve 0', await settle(U(3), T), 0);
}

// ═════════ Janela (D-01..D-04) ═════════
{
  const G = 'janela';
  await root(c);
  const end = async (s) => (await scalar(c, `select (public.mvp_vote_end(${AT(s)}) at time zone 'UTC')::text e`)).e;
  check(G, 'mvp_vote_end de 23:30 BRT em 2027-01-20 = 2027-01-21 03:00 UTC', await end('2027-01-20 23:30-03'), '2027-01-21 03:00:00');
  check(G, 'mvp_vote_end de 06:00 BRT em 2027-01-20 = 2027-01-21 03:00 UTC', await end('2027-01-20 06:00-03'), '2027-01-21 03:00:00');
  // jogo das 21:00 BRT do dia 31 (já no dia 1º em UTC): game_day fica em janeiro
  const tj = await team([U(2), U(3), U(4)]);
  const gj = await game(tj, AT('2026-01-31 21:00-03'));
  await present(tj, gj, [U(2), U(3)]);
  await votes(tj, gj, [[U(2), U(3)]]);
  await settle(U(2), tj);
  await root(c);
  check(G, 'jogo das 21:00 BRT do dia 31: game_day em janeiro', (await scalar(c, 'select game_day::text d from public.game_mvp_results where game_id = $1', [gj])).d, '2026-01-31');

  // semanal: votos sobrevivem ao encerrar o jogo e à virada da semana
  const tw = await team([U(2), U(3), U(4)]);
  const gw = await game(tw, AGO('1 minute'), { status: 'open', weekly: true });
  await present(tw, gw, [U(2), U(3), U(4)]);
  check(G, 'semanal começou há um minuto: voto aceito', await vote(U(2), gw, U(3)), 'ok');
  await as(c, U(1));
  check(G, 'dono encerra o jogo (close_team_game)', await code(c.query('select public.close_team_game($1)', [gw])), 'ok');
  await as(c, U(1));
  const rolled = (await c.query('select public.roll_team_games($1) n', [tw])).rows[0].n;
  check(G, 'a virada abre o jogo da semana seguinte', rolled, 1);
  check(G, 'os votos continuam depois da virada', await nVotes(gw), 1);
  const wm = await mvp(U(2), tw);
  check(G, 'team_mvp ainda aponta o jogo que foi jogado, fase aberta', [wm.game_id, wm.phase], [gw, 'open']);
  check(G, 'ainda dá para trocar o voto depois da virada', await vote(U(2), gw, U(4)), 'ok');

  // fases
  const tf = await team([U(2), U(3), U(4)]);
  const gf = await game(tf, `now() + interval '3 days'`);
  await present(tf, gf, [U(2), U(3)]);
  check(G, 'jogo futuro recusa com PT423', (await vote(U(2), gf, U(3))).slice(0, 5), 'PT423');
  const gy = await game(tf, YESTERDAY_20);
  await present(tf, gy, [U(2), U(3)]);
  check(G, 'jogo de ontem recusa com PT410', (await vote(U(2), gy, U(3))).slice(0, 5), 'PT410');

  // cancelar depois dos votos
  const tc = await team([U(2), U(3), U(4)]);
  const gc = await game(tc, AGO('1 minute'), { status: 'open' });
  await present(tc, gc, [U(2), U(3), U(4)]);
  await vote(U(2), gc, U(3)); await vote(U(3), gc, U(4));
  check(G, 'dois votos antes de cancelar', await nVotes(gc), 2);
  await as(c, U(1));
  check(G, 'cancel_team_game com votos', await code(c.query('select public.cancel_team_game($1)', [gc])), 'ok');
  check(G, 'cancel_team_game deixa 0 votos', await nVotes(gc), 0);
  check(G, 'jogo cancelado recusa voto com PT410', (await vote(U(2), gc, U(3))).slice(0, 5), 'PT410');

  // gatilho direto, jogo já apurado
  const ts = await team([U(2), U(3), U(4)]);
  const gs = await game(ts, YESTERDAY_20);
  await present(ts, gs, [U(2), U(3), U(4)]);
  await votes(ts, gs, [[U(2), U(3)], [U(4), U(3)]]);
  await settle(U(2), ts);
  const before = await nResult(gs);
  await root(c);
  await c.query(`update public.team_games set status = 'cancelled' where id = $1`, [gs]);
  const after = await nResult(gs);
  check(G, 'status cancelado direto apaga resultado e contagem', [before.r, before.t, after.r, after.t, await nVotes(gs)], [1, 3, 0, 0, 0]);

  // remarcar
  const tm = await team([U(2), U(3), U(4)]);
  const gm = await game(tm, AGO('1 minute'), { status: 'open' });
  await present(tm, gm, [U(2), U(3), U(4)]);
  await vote(U(2), gm, U(3));
  await as(c, U(1));
  check(G, 'update_team_game muda o horário', await code(c.query(`select public.update_team_game($1, (now() at time zone 'America/Sao_Paulo') + interval '2 days', 'Quadra', 4)`, [gm])), 'ok');
  check(G, 'mudar starts_at apaga os votos', await nVotes(gm), 0);
  const gm2 = await game(tm, AGO('2 minutes'), { status: 'closed' });
  await present(tm, gm2, [U(2), U(3)]);
  await vote(U(2), gm2, U(3));
  await root(c);
  await c.query(`update public.team_games set starts_at = starts_at - interval '1 minute' where id = $1`, [gm2]);
  check(G, 'starts_at mudado direto apaga os votos', await nVotes(gm2), 0);
  await c.query(`update public.team_games set place = 'Outra quadra' where id = $1`, [gm2]);
  const gm3 = await game(tm, AGO('3 minutes'), { status: 'closed' });
  await present(tm, gm3, [U(2), U(3)]);
  await vote(U(2), gm3, U(3));
  await root(c);
  await c.query(`update public.team_games set place = 'Outra quadra', status = 'closed' where id = $1`, [gm3]);
  check(G, 'mudar só o local ou repetir "closed" não apaga voto', await nVotes(gm3), 1);
}

// ═════════ Voto (D-05, D-06) ═════════
{
  const G = 'voto';
  // formação do esporte: lugares na linha = 2 * soma + reservas (reservas 0): sobra gente para a espera
  const tv = await team([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(U));
  const gv = await game(tv, AGO('1 minute'), { status: 'open', reserves: 0 });
  await root(c);
  const spots = (await scalar(c, 'select line, goal from public.game_spots($1)', [gv]));
  const line = spots.line;
  const many = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(U).slice(0, line + 1);
  await present(tv, gv, many); // o último fica na espera
  const waiting = many[many.length - 1];
  const outPlayer = U(14);
  await present(tv, gv, [outPlayer], 'out');
  check(G, 'sobrou um na espera', (await scalar(c, 'select wait from public.game_queue($1) where user_id = $2', [gv, waiting])).wait, 1);
  check(G, 'voto em si recusa com 22023', (await vote(U(2), gv, U(2))).slice(0, 5), '22023');
  check(G, 'voto nulo recusa com 22023', (await vote(U(2), gv, null)).slice(0, 5), '22023');
  check(G, 'quem não respondeu não vota (42501)', (await vote(U(1), gv, U(3))).slice(0, 5), '42501');
  check(G, 'quem está na espera não vota (42501)', (await vote(waiting, gv, U(3))).slice(0, 5), '42501');
  check(G, 'quem respondeu "out" não vota (42501)', (await vote(outPlayer, gv, U(3))).slice(0, 5), '42501');
  check(G, 'voto em quem está na espera recusa com 22023', (await vote(U(2), gv, waiting)).slice(0, 5), '22023');
  check(G, 'voto em quem respondeu "out" recusa com 22023', (await vote(U(2), gv, outPlayer)).slice(0, 5), '22023');
  check(G, 'voto em quem não respondeu recusa com 22023', (await vote(U(2), gv, U(1))).slice(0, 5), '22023');
  check(G, 'voto válido', await vote(U(2), gv, U(3)), 'ok');
  check(G, 'trocar o voto', await vote(U(2), gv, U(4)), 'ok');
  await root(c);
  const mine = (await c.query('select voted_id from public.game_mvp_votes where game_id = $1 and voter_id = $2', [gv, U(2)])).rows;
  check(G, 'a troca mantém uma linha só', mine.map((r) => r.voted_id), [U(4)]);
  check(G, 'forasteiro (de fora do time) recusa com 42501', (await vote(U(17), gv, U(3))).slice(0, 5), '42501');
  // conta bloqueada
  await as(c, U(20));
  await c.query('select public.set_user_blocked($1, true)', [U(5)]);
  check(G, 'conta bloqueada recusa com 42501', (await vote(U(5), gv, U(3))).slice(0, 5), '42501');
  await as(c, U(20));
  await c.query('select public.set_user_blocked($1, false)', [U(5)]);
  check(G, 'desbloqueada volta a votar', await vote(U(5), gv, U(3)), 'ok');
  // anon e funções internas
  await asAnon(c);
  check(G, 'anon não tem execute em vote_mvp', await code(c.query('select public.vote_mvp($1,$2)', [gv, U(3)])), (r) => /^42501 permission denied/.test(r));
  await as(c, U(2));
  check(G, 'authenticated não chama settle_game_mvp', await code(c.query('select public.settle_game_mvp($1)', [gv])), (r) => /^42501 permission denied/.test(r));
  check(G, 'authenticated não chama mvp_phase', await code(c.query(`select public.mvp_phase('open', now())`)), (r) => /^42501 permission denied/.test(r));
  check(G, 'authenticated não grava voto direto', await code(c.query('insert into public.game_mvp_votes (game_id, team_id, voter_id, voted_id) values ($1,$2,$3,$4)', [gv, tv, U(2), U(3)])), (r) => /^42501 permission denied/.test(r));
  check(G, 'check da tabela: voto em si recusado até como dono do banco', await (async () => { await root(c); return sqlstate(c.query('insert into public.game_mvp_votes (game_id, team_id, voter_id, voted_id) values ($1,$2,$3,$3)', [gv, tv, U(6)])); })(), '23514');
}

// ═════════ Segredo (D-08, D-09) ═════════
{
  const G = 'segredo';
  const ts = await team([2, 3, 4, 5, 6].map(U));
  await as(c, U(1));
  await c.query('select public.set_team_manager($1,$2,true)', [ts, U(5)]);
  const gs = await game(ts, AGO('1 minute'), { status: 'open' });
  const players = [U(1), U(2), U(3), U(4), U(5)];
  await present(ts, gs, players);
  const pairs = [[U(1), U(2)], [U(2), U(3)], [U(3), U(4)], [U(4), U(5)], [U(5), U(1)]];
  for (const [a, b] of pairs) await vote(a, gs, b);
  const both = async (u) => ({
    votes: (await rowsAs(u, 'select voter_id from public.game_mvp_votes where game_id = $1', [gs])).map((r) => r.voter_id),
    tally: (await rowsAs(u, 'select * from public.game_mvp_tally')).length,
  });
  for (const [nome, u] of [['membro', U(3)], ['dono', U(1)], ['administrador do time', U(5)]]) {
    const r = await both(u);
    check(G, `${nome} lê só o próprio voto e nada da contagem`, [r.votes, r.tally], [[u], 0]);
    const m = await mvp(u, ts);
    check(G, `${nome}: mvps vazio enquanto aberto, e só a contagem de votantes`, [m.mvps, m.phase, m.voters, m.eligible], [[], 'open', 5, 5]);
  }
  await as(c, U(20));
  const adm = (await c.query('select count(*)::int n from public.game_mvp_votes where game_id = $1', [gs])).rows[0].n;
  check(G, 'admin lê todos os votos', adm, 5);
  await as(c, U(20));
  await c.query('select public.admin_team_mvp_votes($1)', [ts]);
  // conta bloqueada: não lê nada
  await as(c, U(20));
  await c.query('select public.set_user_blocked($1, true)', [U(3)]);
  await as(c, U(3));
  const bl = [(await c.query('select count(*)::int n from public.game_mvp_votes')).rows[0].n,
              (await c.query('select count(*)::int n from public.game_mvp_results')).rows[0].n,
              (await c.query('select count(*)::int n from public.game_mvp_tally')).rows[0].n,
              (await c.query('select count(*)::int n from public.team_mvp($1)', [ts])).rows[0].n];
  check(G, 'conta bloqueada lê 0 linhas nas três tabelas e de team_mvp', bl, [0, 0, 0, 0]);
  await as(c, U(20));
  await c.query('select public.set_user_blocked($1, false)', [U(3)]);
  // forasteiro
  const out = await rowsAs(U(17), 'select count(*)::int n from public.team_mvp($1)', [ts]);
  check(G, 'forasteiro não lê team_mvp', out[0].n, 0);
}

// ═════════ Apuração (D-05, D-07) ═════════
{
  const G = 'apuração';
  const th = await team([2, 3, 4, 5, 6].map(U));
  // empate 2 a 2
  const gt = await game(th, `${YESTERDAY_20} - interval '1 day'`);
  await present(th, gt, [U(2), U(3), U(4), U(5)]);
  await votes(th, gt, [[U(2), U(3)], [U(4), U(3)], [U(3), U(2)], [U(5), U(2)]]);
  // jogo sem nenhum voto
  const gn = await game(th, `${YESTERDAY_20} - interval '2 days'`);
  await present(th, gn, [U(2), U(3)]);
  // jogo de ontem
  const gy = await game(th, YESTERDAY_20);
  await present(th, gy, [U(2), U(3), U(4), U(6)]);
  await votes(th, gy, [[U(2), U(6)], [U(3), U(6)], [U(4), U(2)]]);
  check(G, 'um membro comum apura os dois jogos com voto', await settle(U(4), th), 2);
  check(G, 'a segunda chamada devolve 0', await settle(U(4), th), 0);
  check(G, 'jogo sem voto não tem linha de resultado', await nResult(gn), { r: 0, t: 0 });
  await root(c);
  const tie = (await c.query('select t.user_id from public.game_mvp_tally t where t.game_id = $1 and t.votes = 2 order by 1', [gt])).rows.map((r) => r.user_id);
  check(G, 'empate 2 a 2: os dois têm 2 votos', tie, [U(2), U(3)]);
  const h = await rowsAs(U(4), 'select user_id, votes from public.team_mvp_history($1)', [th]);
  check(G, 'o histórico lista os dois MVPs do empate e o de ontem', h.map((r) => r.user_id.slice(-2) + ':' + r.votes).sort(), ['02:2', '03:2', '06:2']);
  // quem sai do time continua no histórico, com nome
  await root(c);
  await c.query('delete from public.team_members where team_id = $1 and user_id = $2', [th, U(6)]);
  const h2 = await rowsAs(U(4), 'select user_id, name from public.team_mvp_history($1)', [th]);
  check(G, 'MVP que saiu do time continua no histórico, com o nome', h2.filter((r) => r.user_id === U(6)).map((r) => r.name), ['P6']);
  // a formação mudando depois não mexe
  const before = await mvp(U(2), th);
  await as(c, U(1));
  await c.query(`select public.set_team_formation($1, '3-1')`, [th]);
  const after = await mvp(U(2), th);
  check(G, 'mudar a formação depois da apuração não muda nada', [after.eligible, after.voters, ids(after.mvps)], [before.eligible, before.voters, ids(before.mvps)]);

  // correção de presença depois da meia-noite apura antes
  const brt = await scalar(c, `select (extract(hour from ${BRT}) * 60 + extract(minute from ${BRT}))::int m`);
  if (brt.m <= 11 * 60) {
    const tp = await team([2, 3, 4, 5].map(U));
    const gp = await game(tp, `(${YESTERDAY_20} + interval '4 hours')::timestamptz - interval '30 minutes'`, { status: 'open' });
    await root(c);
    const st = await scalar(c, 'select (starts_at at time zone $2)::text s, public.game_phase(status, starts_at) fase from public.team_games where id = $1', [gp, 'America/Sao_Paulo']);
    await present(tp, gp, [U(2), U(3), U(4)]);
    await votes(tp, gp, [[U(2), U(3)], [U(4), U(3)]]);
    await as(c, U(1));
    const pr = await code(c.query(`select * from public.set_game_presence($1,$2,'line')`, [gp, U(5)]));
    const res = await nResult(gp);
    await root(c);
    const el = (await scalar(c, 'select eligible, voters from public.game_mvp_results where game_id = $1', [gp]));
    check(G, `presença corrigida por quem cuida depois da meia-noite (jogo ${st.s}, fase ${st.fase}) apura antes`, [pr, res.r, res.t, el.eligible, el.voters], ['ok', 1, 3, 3, 2]);
    const p5 = await scalar(c, 'select count(*)::int n from public.game_queue($1) where user_id = $2 and wait = 0', [gp, U(5)]);
    check(G, 'e a correção valeu para a presença', p5.n, 1);
  } else {
    note(G, 'presença depois da meia-noite', 'fora do horário: a prova rodou depois das 11:00 de Brasília (jogo antes da meia-noite com menos de 12 horas); a regra está na seção 8 da migration, a linha "perform public.settle_game_mvp(p_game)"');
  }
}

// ═════════ MVP do mês (D-15, D-16) ═════════
{
  const G = 'mês';
  const tm = await team([2, 3, 4, 5, 6].map(U));
  // novembro de 2026: empate 1 a 1 e depois vitória por 2 votos
  const n1 = await game(tm, AT('2026-11-05 20:00-03'));
  await present(tm, n1, [U(2), U(3), U(4), U(5)]);
  await votes(tm, n1, [[U(2), U(3)], [U(3), U(2)]]);
  const n2 = await game(tm, AT('2026-11-12 20:00-03'));
  await present(tm, n2, [U(2), U(3), U(4), U(5)]);
  await votes(tm, n2, [[U(4), U(2)], [U(5), U(2)], [U(2), U(3)]]);
  // outubro: coroas iguais, decide pelos votos
  const o1 = await game(tm, AT('2026-10-03 20:00-03'));
  await present(tm, o1, [U(2), U(3), U(4), U(5)]);
  await votes(tm, o1, [[U(3), U(2)], [U(4), U(2)], [U(2), U(3)]]);
  const o2 = await game(tm, AT('2026-10-10 20:00-03'));
  await present(tm, o2, [U(2), U(3), U(4), U(5)]);
  await votes(tm, o2, [[U(2), U(3)], [U(4), U(3)], [U(5), U(3)], [U(3), U(2)]]);
  // setembro: coroas e votos iguais, os dois
  const s1 = await game(tm, AT('2026-09-05 20:00-03'));
  await present(tm, s1, [U(2), U(3), U(4)]);
  await votes(tm, s1, [[U(2), U(3)], [U(3), U(2)]]);
  // agosto: só voto de quem não tinha vaga: nenhuma coroa
  const a1 = await game(tm, AT('2026-08-05 20:00-03'));
  await present(tm, a1, [U(2), U(3)]);
  await votes(tm, a1, [[U(6), U(2)]]);
  // janeiro de 2026: o jogo das 21:00 do dia 31 conta em janeiro
  const j1 = await game(tm, AT('2026-01-31 21:00-03'));
  await present(tm, j1, [U(2), U(3)]);
  await votes(tm, j1, [[U(2), U(3)]]);
  // o mês de agora: apura, mas nunca aparece
  const cur = await game(tm, YESTERDAY_20);
  await present(tm, cur, [U(2), U(3)]);
  await votes(tm, cur, [[U(2), U(3)]]);
  check(G, 'settle apura todos os jogos com voto', await settle(U(2), tm), 8);
  const months = await rowsAs(U(4), 'select month::text m, user_id, crowns, votes from public.team_month_mvps($1)', [tm]);
  const by = (m) => months.filter((r) => r.m === m).map((r) => [r.user_id.slice(-2), r.crowns, r.votes]).sort();
  check(G, 'novembro: um MVP do mês com 2 coroas', by('2026-11-01'), [['02', 2, 3]]);
  check(G, 'outubro: coroas iguais, decide pelos votos', by('2026-10-01'), [['03', 1, 4]]);
  check(G, 'setembro: coroas e votos iguais, os dois', by('2026-09-01'), [['02', 1, 1], ['03', 1, 1]]);
  check(G, 'agosto sem coroa não tem linha', by('2026-08-01'), []);
  check(G, 'o jogo das 21:00 do dia 31 conta em janeiro', [by('2026-01-01'), by('2026-02-01')], [[['03', 1, 1]], []]);
  const curMonth = (await scalar(c, `select date_trunc('month', ${BRT})::date::text m`)).m;
  check(G, 'o mês de agora nunca aparece', months.some((r) => r.m >= curMonth), false);
  check(G, 'a ordem é do mês mais novo para o mais antigo', months.map((r) => r.m).join() === [...months.map((r) => r.m)].sort().reverse().join(), true);
  check(G, 'forasteiro recebe 0 linhas', (await rowsAs(U(17), 'select * from public.team_month_mvps($1)', [tm])).length, 0);
  global.TEAM_MONTH = tm;
}

// ═════════ Perfil ═════════
{
  const G = 'perfil';
  const tm = global.TEAM_MONTH;
  const mine = await rowsAs(U(2), 'select kind, team_name, day::text d from public.player_mvps($1)', [U(2)]);
  check(G, 'para si: as duas espécies de coroa', [...new Set(mine.map((r) => r.kind))].sort(), ['mes', 'partida']);
  check(G, 'a conta: 3 coroas de partida e 2 do mês (novembro e setembro) no time da prova mensal',
    [mine.filter((r) => r.kind === 'partida').length, mine.filter((r) => r.kind === 'mes').length], (r) => r[0] >= 3 && r[1] >= 2);
  check(G, 'ordem do dia mais novo para o mais antigo', mine.map((r) => r.d).join() === [...mine.map((r) => r.d)].sort().reverse().join(), true);
  check(G, 'outro membro pedindo as de alguém recebe 0 linhas', (await rowsAs(U(3), 'select * from public.player_mvps($1)', [U(2)])).length, 0);
  check(G, 'o admin recebe as linhas', (await rowsAs(U(20), 'select * from public.player_mvps($1)', [U(2)])).length, mine.length);
  // time que a pessoa deixou
  await root(c);
  await c.query('delete from public.team_members where team_id = $1 and user_id = $2', [tm, U(2)]);
  const left = await rowsAs(U(2), 'select team_name from public.player_mvps($1)', [U(2)]);
  check(G, 'um time que a pessoa deixou continua aparecendo, com o nome', left.length === mine.length && left.every((r) => r.team_name === 'Time prova'), true);
}

// ═════════ Admin (D-19) ═════════
{
  const G = 'admin';
  const ta = await team([2, 3, 4, 5, 6].map(U));
  const go = await game(ta, AGO('1 minute'), { status: 'open' });
  await present(ta, go, [U(2), U(3), U(4)]);
  await vote(U(2), go, U(3)); await vote(U(3), go, U(4));
  check(G, 'membro recebe 0 linhas de admin_team_mvp_votes', (await rowsAs(U(2), 'select * from public.admin_team_mvp_votes($1)', [ta])).length, 0);
  check(G, 'membro recebe 42501 de admin_delete_mvp_vote', (await (async () => { await as(c, U(2)); return code(c.query('select public.admin_delete_mvp_vote($1,$2)', [go, U(2)])); })()).slice(0, 5), '42501');
  const av = await rowsAs(U(20), 'select voter_id, voted_id, phase, counted from public.admin_team_mvp_votes($1)', [ta]);
  check(G, 'o admin vê os votos com quem votou em quem', av.map((r) => [r.voter_id.slice(-2), r.voted_id.slice(-2), r.phase, r.counted]).sort(), [['02', '03', 'open', true], ['03', '04', 'open', true]]);
  await as(c, U(20));
  check(G, 'apaga um voto de jogo aberto: 1', (await c.query('select public.admin_delete_mvp_vote($1,$2) n', [go, U(2)])).rows[0].n, 1);
  check(G, 'e de novo: 0', (await c.query('select public.admin_delete_mvp_vote($1,$2) n', [go, U(2)])).rows[0].n, 0);

  // jogo apurado: refaz a contagem
  const tb = await team([2, 3, 4, 5, 6].map(U));
  const gs = await game(tb, YESTERDAY_20);
  await present(tb, gs, [U(2), U(3), U(4)]);
  await votes(tb, gs, [[U(2), U(3)], [U(4), U(3)], [U(3), U(2)], [U(6), U(3)]]);
  await settle(U(2), tb);
  let m = await mvp(U(2), tb);
  const t0 = [m.voters, m.eligible, m.mvps.map((x) => [x.user_id.slice(-2), x.votes])];
  check(G, 'apurado: o voto de quem não tinha vaga não conta', t0, [3, 3, [['03', 2]]]);
  const av2 = await rowsAs(U(20), 'select voter_id, counted from public.admin_team_mvp_votes($1, 5) where game_id = $2 order by voter_id', [tb, gs]);
  check(G, 'o admin vê "counted" falso no voto fora da lista', av2.map((r) => [r.voter_id.slice(-2), r.counted]), [['02', true], ['03', true], ['04', true], ['06', false]]);
  await as(c, U(20));
  await c.query('select public.admin_delete_mvp_vote($1,$2)', [gs, U(4)]);
  m = await mvp(U(2), tb);
  check(G, 'apagou um voto: empate, voters 2', [m.voters, m.mvps.map((x) => [x.user_id.slice(-2), x.votes]).sort()], [2, [['02', 1], ['03', 1]]]);
  await as(c, U(20));
  await c.query('select public.admin_delete_mvp_vote($1,$2)', [gs, U(2)]);
  m = await mvp(U(2), tb);
  check(G, 'apagou outro: o MVP mudou', [m.voters, m.mvps.map((x) => [x.user_id.slice(-2), x.votes])], [1, [['02', 1]]]);
  await root(c);
  check(G, 'a contagem congelada fica com os 3 da lista (zeros incluídos)', (await scalar(c, 'select count(*)::int n from public.game_mvp_tally where game_id = $1', [gs])).n, 3);
}

// ═════════ Guarda ═════════
{
  const G = 'guarda';
  const file = read(MIG + NEW);
  await root(c);
  const again = await code(c.query(file));
  await c.query('rollback');
  check(G, 'colar duas vezes para com "já foi aplicada"', again, (r) => /já foi aplicada/.test(r));
  const early = await fresh('mvp0', { upTo: '20261221000000_notas_gestores.sql' });
  const wrong = await code(early.query(file));
  await early.query('rollback');
  check(G, 'colar antes da 20261222 para com a mensagem e não muda nada', [/Falta aplicar antes o arquivo 20261222000000_sorteio_do_jogo\.sql/.test(wrong),
    (await scalar(early, `select to_regclass('public.game_mvp_votes') is null and to_regprocedure('public.vote_mvp(uuid,uuid)') is null ok`)).ok], [true, true]);
  await early.end();
}

const falhas = results.filter((r) => !r.pass);
console.log(`\n${results.filter((r) => !r.note).length - falhas.length} de ${results.filter((r) => !r.note).length} casos ok`);
await root(c);
await c.end();
if (falhas.length) process.exit(1);
