import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CONFETTI,
  NO_MVP,
  NOT_VOTER,
  NOTICE_LABEL,
  VOTE_UNTIL,
  countLabel,
  crownedIds,
  crownsText,
  dayLabel,
  monthLabel,
  monthOnTop,
  mvpCounts,
  mvpError,
  mvpHeading,
  recentMvps,
  showNotice,
  toAdminMvp,
  toMvpState,
  toPlayerMvps,
  voteDone,
  votersText,
  votesText,
} from '../src/lib/mvp.ts';

const ROW = {
  game_id: 'g1',
  starts_at: '2026-12-17T23:00:00Z',
  game_day: '2026-12-17',
  phase: 'open',
  settled: false,
  eligible: 10,
  voters: 5,
  can_vote: true,
  my_vote: null,
  candidates: [{ user_id: 'u2', name: 'Rafael Mendes', avatar_url: null }],
  mvps: [],
};

// ───────── Task 1: a linha do banco vira o cartão de voto ─────────

test('toMvpState: a linha de team_mvp vira o jogo do cartão de voto', () => {
  const { game, history, months } = toMvpState([ROW], [], []);
  assert.ok(game);
  assert.equal(game.gameId, 'g1');
  assert.equal(game.day, '2026-12-17');
  assert.equal(game.phase, 'open');
  assert.equal(game.settled, false);
  assert.equal(game.eligible, 10);
  assert.equal(game.voters, 5);
  assert.equal(game.canVote, true);
  assert.equal(game.myVote, null);
  assert.deepEqual(game.candidates, [{ user_id: 'u2', name: 'Rafael Mendes', avatar_url: null, votes: 0 }]);
  assert.deepEqual(game.mvps, []);
  assert.deepEqual(history, []);
  assert.deepEqual(months, []);
});

test('toMvpState: sem linha, fase desconhecida ou sem game_id dá jogo nulo; entrada que não é lista dá estado vazio', () => {
  assert.equal(toMvpState([], [], []).game, null);
  assert.equal(toMvpState([{ ...ROW, phase: 'started' }], [], []).game, null);
  assert.equal(toMvpState([{ ...ROW, game_id: undefined }], [], []).game, null);
  assert.deepEqual(toMvpState(null, undefined, 'x'), { game: null, history: [], months: [] });
});

test('toMvpState: candidatos e MVPs sem lista valem como vazios; candidato malformado cai', () => {
  const g = toMvpState([{ ...ROW, candidates: undefined, mvps: null }], [], []).game;
  assert.deepEqual(g.candidates, []);
  assert.deepEqual(g.mvps, []);
  const h = toMvpState([{ ...ROW, candidates: [{ name: 'sem id' }, { user_id: 'u3', name: 'Ana' }] }], [], []).game;
  assert.deepEqual(h.candidates, [{ user_id: 'u3', name: 'Ana', avatar_url: null, votes: 0 }]);
});

test('toMvpState: MVPs apurados guardam os votos', () => {
  const g = toMvpState(
    [{ ...ROW, phase: 'closed', settled: true, mvps: [{ user_id: 'u2', name: 'Rafael Mendes', avatar_url: 'a.png', votes: 4 }] }],
    [],
    [],
  ).game;
  assert.deepEqual(g.mvps, [{ user_id: 'u2', name: 'Rafael Mendes', avatar_url: 'a.png', votes: 4 }]);
});

test('showNotice: só com votação aberta, a pessoa pode votar e ainda não votou', () => {
  const st = (over) => toMvpState([{ ...ROW, ...over }], [], []);
  assert.equal(showNotice(st({})), true);
  assert.equal(showNotice(st({ my_vote: 'u2' })), false);
  assert.equal(showNotice(st({ can_vote: false })), false);
  assert.equal(showNotice(st({ phase: 'closed', settled: true })), false);
  assert.equal(showNotice(toMvpState([], [], [])), false);
  assert.equal(showNotice(null), false);
});

test('votersText: quantos votaram de quantos', () => {
  assert.equal(votersText(5, 10), '5 de 10 votaram');
  assert.equal(votersText(1, 10), '1 de 10 votou');
  assert.equal(votersText(0, 10), '0 de 10 votaram');
  assert.equal(votersText(0, 0), '');
});

test('textos fixos do cartão de voto', () => {
  assert.equal(VOTE_UNTIL, 'A votação fecha 24 horas depois do jogo.');
  assert.equal(NOTICE_LABEL, 'Vote no MVP');
  assert.equal(NOT_VOTER, 'Só quem jogou com vaga confirmada vota. O MVP aparece quando a votação fecha.');
  assert.equal(NO_MVP, 'Partida sem MVP: ninguém votou.');
});

test('voteDone confirma a pessoa escolhida pelo primeiro nome', () => {
  assert.equal(voteDone('Rafael Mendes'), 'Voto em Rafael salvo. Dá para trocar até a votação fechar.');
  assert.equal(voteDone('  Ana  '), 'Voto em Ana salvo. Dá para trocar até a votação fechar.');
});

test('mvpError: texto fixo por código, nunca texto do banco', () => {
  assert.equal(mvpError('PT410'), 'A votação já fechou.');
  assert.equal(mvpError('PT423'), 'A votação abre na hora do jogo.');
  assert.equal(mvpError('42501'), 'Só quem jogou com vaga confirmada vota no MVP.');
  assert.equal(mvpError('22023'), 'Escolha alguém que jogou com você.');
  assert.equal(mvpError('PGRST202'), 'A votação do MVP ainda não está disponível.');
  assert.equal(mvpError('42883'), 'A votação do MVP ainda não está disponível.');
  const generic = 'Não foi possível salvar o voto. Verifique a conexão e tente de novo.';
  assert.equal(mvpError(undefined), generic);
  assert.equal(mvpError('__proto__'), generic);
  assert.equal(mvpError('XX000'), generic);
});

// ───────── Task 2: histórico, mês, coroa, perfil, admin e confete ─────────

const SOURCE = readFileSync(new URL('../src/lib/mvp.ts', import.meta.url), 'utf8');
const closedGame = (mvps) => toMvpState([{ ...ROW, phase: 'closed', settled: true, mvps }], [], []);
const RAFA = { user_id: 'u2', name: 'Rafael Mendes', avatar_url: null, votes: 3 };

test('crownedIds: só os MVPs de jogo fechado e apurado', () => {
  assert.deepEqual(crownedIds(closedGame([RAFA, { ...RAFA, user_id: 'u3', name: 'Ana' }])), ['u2', 'u3']);
  assert.deepEqual(crownedIds(toMvpState([{ ...ROW, mvps: [RAFA] }], [], [])), []);
  assert.deepEqual(crownedIds(toMvpState([{ ...ROW, phase: 'closed', settled: false, mvps: [RAFA] }], [], [])), []);
  assert.deepEqual(crownedIds(toMvpState([], [], [])), []);
  assert.deepEqual(crownedIds(null), []);
});

test('títulos e plurais', () => {
  assert.equal(mvpHeading(1), 'MVP da partida');
  assert.equal(mvpHeading(2), 'MVPs da partida · empate');
  assert.equal(votesText(1), '1 voto');
  assert.equal(votesText(3), '3 votos');
  assert.equal(crownsText(1), '1 coroa');
  assert.equal(crownsText(2), '2 coroas');
});

test('dayLabel e monthLabel não passam por fuso', () => {
  assert.equal(dayLabel('2026-12-17'), 'qui, 17/12');
  assert.equal(dayLabel('2027-01-01'), 'sex, 01/01');
  assert.equal(monthLabel('2026-11-01'), 'novembro de 2026');
  assert.equal(monthLabel('2027-01-01'), 'janeiro de 2027');
  assert.equal(monthLabel('2026-03-01'), 'março de 2026');
});

const H = (game_id, game_day, user_id, votes = 2) => ({
  game_id,
  game_day,
  starts_at: `${game_day}T23:00:00Z`,
  user_id,
  name: `Nome ${user_id}`,
  avatar_url: null,
  votes,
});
const M = (month, user_id, crowns = 1, votes = 2) => ({ month, user_id, name: `Nome ${user_id}`, avatar_url: null, crowns, votes });

test('toMvpState: empate vira uma partida com dois MVPs, na ordem recebida', () => {
  const { history } = toMvpState([], [H('g2', '2026-12-17', 'u3'), H('g2', '2026-12-17', 'u1'), H('g1', '2026-12-10', 'u2')], []);
  assert.equal(history.length, 2);
  assert.equal(history[0].gameId, 'g2');
  assert.equal(history[0].day, '2026-12-17');
  assert.deepEqual(history[0].mvps.map((p) => p.user_id), ['u3', 'u1']);
  assert.deepEqual(history[1].mvps.map((p) => p.user_id), ['u2']);
  assert.equal(history[0].mvps[0].votes, 2);
});

test('toMvpState: linhas do mesmo mês viram um MvpMonth e guardam as coroas', () => {
  const { months } = toMvpState([], [], [M('2026-11-01', 'u1', 2, 5), M('2026-11-01', 'u2', 2, 5), M('2026-10-01', 'u3', 1, 4)]);
  assert.equal(months.length, 2);
  assert.equal(months[0].month, '2026-11-01');
  assert.deepEqual(months[0].mvps.map((p) => [p.user_id, p.crowns, p.votes]), [['u1', 2, 5], ['u2', 2, 5]]);
  assert.equal(months[1].mvps[0].crowns, 1);
});

test('toMvpState: linhas mal formadas do histórico e dos meses caem', () => {
  const { history, months } = toMvpState([], [{ game_id: 'g1' }, H('g3', '2026-12-01', 'u1'), 7, null], [{ month: 'x' }, M('2026-11-01', 'u1')]);
  assert.equal(history.length, 1);
  assert.equal(months.length, 1);
});

test('monthOnTop: durante o mês seguinte (BRT) mostra os vencedores do anterior', () => {
  const nov = toMvpState([], [], [M('2026-11-01', 'u1'), M('2026-10-01', 'u2'), M('2026-12-01', 'u3')]).months;
  const fmt = (m) => m.map((x) => x.month);
  assert.deepEqual(fmt(monthOnTop(nov, '2026-12-01T00:05')), ['2026-11-01']);
  assert.deepEqual(fmt(monthOnTop(nov, '2026-12-31T23:59')), ['2026-11-01']);
  assert.deepEqual(fmt(monthOnTop(nov, '2027-01-15T10:00')), ['2026-12-01']);
  assert.deepEqual(monthOnTop(nov, '2027-03-15T10:00'), []);
  assert.deepEqual(monthOnTop([], '2026-12-01T00:05'), []);
});

test('monthOnTop: janeiro volta para dezembro do ano anterior', () => {
  const dec = toMvpState([], [], [M('2026-12-01', 'u1')]).months;
  assert.equal(monthOnTop(dec, '2027-01-02T08:00').length, 1);
});

test('toPlayerMvps: partidas e meses, do mais novo ao mais antigo; linha ruim cai', () => {
  const rows = [
    { kind: 'partida', team_id: 't1', team_name: 'Pelada', game_id: 'g1', day: '2026-11-05' },
    { kind: 'mes', team_id: 't1', team_name: 'Pelada', game_id: null, day: '2026-10-01' },
    { kind: 'partida', team_id: 't2', team_name: 'Outro', game_id: 'g9', day: '2026-12-10' },
    { kind: 'mes', team_id: 't1', team_name: 'Pelada', game_id: null, day: '2026-11-01' },
    { kind: 'partida', team_id: 't1', team_name: 'Pelada', game_id: null, day: '2026-12-11' },
    { kind: 'outra', team_id: 't1', team_name: 'Pelada', game_id: 'g2', day: '2026-12-12' },
    { kind: 'mes', team_id: 't1', day: '2026-12-01' },
    'lixo',
  ];
  const p = toPlayerMvps(rows);
  assert.deepEqual(p.matches.map((m) => m.gameId), ['g9', 'g1']);
  assert.deepEqual(p.matches[0], { teamId: 't2', teamName: 'Outro', gameId: 'g9', day: '2026-12-10' });
  assert.deepEqual(p.months.map((m) => m.month), ['2026-11-01', '2026-10-01']);
  assert.deepEqual(toPlayerMvps(undefined), { matches: [], months: [] });
});

test('countLabel', () => {
  assert.equal(countLabel(3, 'partida'), '3× MVP');
  assert.equal(countLabel(1, 'mes'), '1× MVP do mês');
});

test('mvpCounts e recentMvps: totais, partidas e meses juntos, do mais novo ao mais antigo, com teto', () => {
  assert.equal(mvpCounts(0, 0), '');
  assert.equal(mvpCounts(3, 0), '3× MVP');
  assert.equal(mvpCounts(3, 1), '3× MVP · 1× MVP do mês');
  const p = {
    matches: [
      { teamId: 't1', teamName: 'A', gameId: 'g2', day: '2026-12-10' },
      { teamId: 't1', teamName: 'A', gameId: 'g1', day: '2026-11-05' },
    ],
    months: [{ teamId: 't1', teamName: 'A', month: '2026-11-01' }],
  };
  assert.deepEqual(recentMvps(p).map((e) => [e.kind, e.when]), [['partida', '2026-12-10'], ['partida', '2026-11-05'], ['mes', '2026-11-01']]);
  assert.equal(recentMvps(p, 2).length, 2);
  assert.deepEqual(recentMvps({ matches: [], months: [] }), []);
});

test('toAdminMvp: agrupa os votos por jogo e junta os MVPs do histórico', () => {
  const v = (game_id, voter, voted, counted = true, phase = 'closed') => ({
    game_id,
    game_day: game_id === 'g2' ? '2026-12-17' : '2026-12-10',
    starts_at: '2026-12-17T23:00:00Z',
    phase,
    voter_id: voter,
    voter_name: `V ${voter}`,
    voted_id: voted,
    voted_name: `A ${voted}`,
    updated_at: '2026-12-17T23:30:00Z',
    counted,
  });
  const a = toAdminMvp(
    [v('g2', 'a', 'c', true, 'open'), v('g2', 'b', 'c', false, 'open'), v('g1', 'a', 'b')],
    [H('g1', '2026-12-10', 'b', 1)],
    [M('2026-11-01', 'u1')],
  );
  assert.deepEqual(a.games.map((g) => g.gameId), ['g2', 'g1']);
  assert.equal(a.games[0].phase, 'open');
  assert.equal(a.games[0].day, '2026-12-17');
  assert.deepEqual(a.games[0].votes.map((x) => [x.voterId, x.votedName, x.counted]), [['a', 'A c', true], ['b', 'A c', false]]);
  assert.deepEqual(a.games[0].mvps, []);
  assert.deepEqual(a.games[1].mvps.map((p) => p.user_id), ['b']);
  assert.equal(a.months.length, 1);
  assert.deepEqual(toAdminMvp(null, null, null), { games: [], months: [] });
});

test('CONFETTI: tabela fixa, só com os quatro tons, sem número aleatório', () => {
  assert.ok(CONFETTI.length >= 16 && CONFETTI.length <= 32);
  assert.ok(CONFETTI.filter((c) => c.rest).length >= 6);
  assert.ok(CONFETTI.filter((c) => !c.rest).length >= 10);
  const colors = new Set(CONFETTI.map((c) => c.color));
  assert.deepEqual([...colors].sort(), ['accent', 'away', 'crown', 'home']);
  for (const c of CONFETTI) {
    for (const n of [c.x, c.y, c.dx, c.spin]) assert.ok(Number.isFinite(n));
    assert.ok(c.x >= 0 && c.x <= 100 && c.y >= 0 && c.y <= 100);
  }
  assert.ok(!SOURCE.includes('Math.random'));
});
