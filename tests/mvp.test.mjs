import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NO_MVP,
  NOT_VOTER,
  NOTICE_LABEL,
  VOTE_UNTIL,
  mvpError,
  showNotice,
  toMvpState,
  voteDone,
  votersText,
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
  assert.equal(VOTE_UNTIL, 'A votação fecha à meia-noite.');
  assert.equal(NOTICE_LABEL, 'Vote no MVP');
  assert.equal(NOT_VOTER, 'Só quem jogou com vaga confirmada vota. O MVP aparece à meia-noite.');
  assert.equal(NO_MVP, 'Partida sem MVP: ninguém votou.');
});

test('voteDone confirma a pessoa escolhida pelo primeiro nome', () => {
  assert.equal(voteDone('Rafael Mendes'), 'Voto em Rafael salvo. Dá para trocar até a meia-noite.');
  assert.equal(voteDone('  Ana  '), 'Voto em Ana salvo. Dá para trocar até a meia-noite.');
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
