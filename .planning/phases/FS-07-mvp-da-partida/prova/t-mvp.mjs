// Prova local do MVP da partida. Uso: PGPORT=<porta> node t-mvp.mjs
// Cada caso imprime "ok" ou "FALHOU". Jogos e votos do passado entram como dono do banco; as chamadas do app, como
// authenticated (request.jwt.claims). Nunca afrouxe uma regra da migration para um caso passar.
import { fresh, as, asAnon, root, code, sqlstate, waitForSafeClock } from './lib.mjs';
import { seed, U, T } from './seed.mjs';

const results = [];
export const check = (grupo, nome, got, want) => {
  const pass = typeof want === 'function' ? want(got) : JSON.stringify(got) === JSON.stringify(want);
  results.push({ grupo, nome, pass, got });
  console.log(`${pass ? 'ok    ' : 'FALHOU'} [${grupo}] ${nome}${pass ? '' : ' -> ' + JSON.stringify(got)}`);
};
const scalar = async (c, q, p) => (await c.query(q, p)).rows[0];

const c = await fresh('mvp1');
console.log('versão:', (await scalar(c, 'select version() v')).v);
await seed(c);
await waitForSafeClock(c);

// ───────── novo jogo, presença e votos como dono do banco ─────────
const BRT = `(now() at time zone 'America/Sao_Paulo')`;
// at = expressão SQL timestamptz; status do jogo; weekly
async function game(at, { status = 'open', weekly = false, team = T } = {}) {
  await root(c);
  const r = await c.query(`insert into public.team_games (team_id, starts_at, place, reserves, status, weekly, created_by)
                           values ($1, ${at}, 'Quadra', 4, $2, $3, $4) returning id`, [team, status, weekly, U(1)]);
  return r.rows[0].id;
}
async function present(g, users, answer = 'line', team = T) {
  await root(c);
  for (const u of users) await c.query('insert into public.team_game_players (game_id, team_id, user_id, answer) values ($1,$2,$3,$4)', [g, team, u, answer]);
}
async function votes(g, pairs, team = T) {
  await root(c);
  for (const [a, b] of pairs) await c.query('insert into public.game_mvp_votes (game_id, team_id, voter_id, voted_id) values ($1,$2,$3,$4)', [g, team, a, b]);
}
const mvp = async (u, team = T) => { await as(c, u); return (await c.query('select * from public.team_mvp($1)', [team])).rows[0]; };
const settle = async (u, team = T) => { await as(c, u); return (await c.query('select public.settle_team_mvps($1) n', [team])).rows[0].n; };
const vote = async (u, g, voted) => { await as(c, u); return code(c.query('select public.vote_mvp($1,$2)', [g, voted])); };

// ═════════ Caminho do traçador: quem jogou vota e o MVP aparece ═════════
{
  const G = 'tracer';
  const g1 = await game(`now() - interval '1 minute'`);
  await present(g1, [U(2), U(3), U(4)]);
  check(G, 'P1 vota em P3', await vote(U(2), g1, U(4)), 'ok');
  check(G, 'P2 vota em P3', await vote(U(3), g1, U(4)), 'ok');
  check(G, 'P3 vota em P1', await vote(U(4), g1, U(2)), 'ok');
  const a = await mvp(U(2));
  check(G, 'team_mvp aberto: fase, vagas, votantes', [a.phase, a.eligible, a.voters, a.can_vote, a.settled], ['open', 3, 3, true, false]);
  check(G, 'team_mvp aberto: meu voto é P3', a.my_vote, U(4));
  check(G, 'team_mvp aberto: sem MVP à mostra', a.mvps, []);
  check(G, 'team_mvp aberto: candidatos são os outros dois', a.candidates.map((x) => x.user_id).sort(), [U(3), U(4)]);

  // avançar o relógio: jogo de ontem às 20:00 de Brasília, com a mesma presença e os mesmos votos
  await root(c);
  await c.query(`update public.team_games set status = 'cancelled' where id = $1`, [g1]);
  const g2 = await game(`(((${BRT})::date - 1) + time '20:00') at time zone 'America/Sao_Paulo'`);
  await present(g2, [U(2), U(3), U(4)]);
  await votes(g2, [[U(2), U(4)], [U(3), U(4)], [U(4), U(2)]]);
  check(G, 'settle_team_mvps por um membro comum devolve 1', await settle(U(3)), 1);
  const b = await mvp(U(2));
  check(G, 'team_mvp fechado e apurado', [b.phase, b.settled, b.eligible, b.voters], ['closed', true, 3, 3]);
  check(G, 'MVP é P3 com 2 votos', b.mvps.map((m) => [m.user_id, m.votes]), [[U(4), 2]]);
}

const falhas = results.filter((r) => !r.pass);
console.log(`\n${results.length - falhas.length} de ${results.length} casos ok`);
await root(c);
await c.end();
if (falhas.length) process.exit(1);
