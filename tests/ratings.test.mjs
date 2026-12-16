import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN,
  MAX,
  START,
  parseScore,
  parseRatings,
  hasRatingFields,
  isSportKey,
  ratingError,
  NOTHING_RATED,
  SESSION_EXPIRED,
  SELF_RATE,
  SELF_SAVED,
  SELF_CLEARED,
  PARTIAL_SAVE,
  mean,
  overall,
  fmt,
  liveScore,
  initialValues,
  buildSheet,
  shownScore,
  countedAverages,
  MIN_VOTES,
  sheetVotes,
  teamVotes,
  shirtLine,
  two,
  colleagueLabel,
  orderColleagues,
  nextPending,
  peerSaved,
  pickTeamId,
  orderedNotes,
  raterNotice,
  ratingsOpenHelp,
  ratingsOpenDone,
  ratingsOpenError,
  receivedList,
  RATINGS_OPEN,
  TEAM_NOTES,
} from '../src/lib/ratings.ts';

const PEER_GENERIC = 'Não foi possível enviar a avaliação. Verifique a conexão e tente de novo.';
const SELF_GENERIC = 'Não foi possível salvar a autoavaliação. Tente de novo.';

function form(entries) {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

test('MIN, MAX e START', () => {
  assert.equal(MIN, 40);
  assert.equal(MAX, 99);
  assert.equal(START, 70);
});

test('parseScore aceita só dois dígitos ASCII de 40 a 99', () => {
  assert.equal(parseScore('40'), 40);
  assert.equal(parseScore('70'), 70);
  assert.equal(parseScore('99'), 99);
  for (const v of ['39', '100', '4', '', '7a', ' 50', '50 ', '50.5', '٤٥', 50, null, undefined]) {
    assert.equal(parseScore(v), undefined, String(v));
  }
});

test('parseRatings lê só as chaves permitidas', () => {
  const keys = ['chute', 'passe', 'drible'];
  const expected = {
    set: [
      { skill: 'chute', score: 55 },
      { skill: 'passe', score: 80 },
    ],
    clear: ['drible'],
  };
  assert.deepEqual(parseRatings(form({ 's.passe': '80', 's.chute': '55', 'c.drible': '1' }), keys), expected);
  assert.deepEqual(
    parseRatings(
      form({ 's.passe': '80', 's.chute': '55', 'c.drible': '1', 's.goleiro': '80', 's.__proto__': '50', 'c.goleiro': '1' }),
      keys,
    ),
    expected,
  );
  assert.equal(parseRatings(form({ 's.passe': '80', 's.chute': '55', 's.drible': '39' }), keys), null);
});

test('parseRatings: campo ausente = inalterada, nunca apaga (CR-01)', () => {
  const keys = ['chute', 'passe', 'drible'];
  // Formulário vazio (ex.: montado de uma leitura que falhou): não grava nem apaga nada.
  assert.deepEqual(parseRatings(new FormData(), keys), { set: [], clear: [] });
  // Só a nota dada; as outras habilidades ficam como estão no banco.
  assert.deepEqual(parseRatings(form({ 's.chute': '70' }), keys), { set: [{ skill: 'chute', score: 70 }], clear: [] });
});

test('parseRatings: "Não sei" explícito (c.) apaga', () => {
  const keys = ['chute', 'passe', 'drible'];
  assert.deepEqual(parseRatings(form({ 'c.chute': '1', 'c.drible': '1' }), keys), { set: [], clear: ['chute', 'drible'] });
  // Qualquer valor em c. conta como presente.
  assert.deepEqual(parseRatings(form({ 'c.passe': '' }), keys), { set: [], clear: ['passe'] });
  // Nota e "Não sei" juntos: vale a nota.
  assert.deepEqual(parseRatings(form({ 's.chute': '60', 'c.chute': '1' }), keys), {
    set: [{ skill: 'chute', score: 60 }],
    clear: [],
  });
  // c. não salva uma nota inválida.
  assert.equal(parseRatings(form({ 's.chute': 'x', 'c.chute': '1' }), keys), null);
});

test('hasRatingFields', () => {
  assert.equal(hasRatingFields(new FormData()), false);
  assert.equal(hasRatingFields(form({ other: '1' })), false);
  assert.equal(hasRatingFields(form({ 's.chute': '70' })), true);
  assert.equal(hasRatingFields(form({ 'c.chute': '1' })), true);
});

test('isSportKey', () => {
  assert.equal(isSportKey('futsal'), true);
  assert.equal(isSportKey('volei_praia'), true);
  for (const v of ['Futsal', 'f', '', '1abc', 'a-b', 42]) assert.equal(isSportKey(v), false, String(v));
});

test('ratingError devolve texto fixo por escopo', () => {
  assert.equal(ratingError('42501', 'peer'), 'Você só pode avaliar colegas dos seus times.');
  assert.equal(ratingError('23514', 'peer'), 'As notas vão de 40 a 99.');
  assert.equal(ratingError('23503', 'peer'), 'Esse jogador não está mais no time. A lista foi atualizada.');
  assert.equal(ratingError('__proto__', 'peer'), PEER_GENERIC);
  assert.equal(ratingError('PGRST116', 'peer'), PEER_GENERIC);
  assert.equal(ratingError(undefined, 'peer'), PEER_GENERIC);
  assert.equal(ratingError('23514', 'self'), 'As notas vão de 40 a 99.');
  assert.equal(ratingError('42501', 'self'), SELF_GENERIC);
  assert.equal(ratingError('constructor', 'self'), SELF_GENERIC);
  assert.equal(ratingError(undefined, 'self'), SELF_GENERIC);
});

test('textos fixos', () => {
  assert.equal(NOTHING_RATED, 'Dê nota a pelo menos uma habilidade.');
  assert.equal(SESSION_EXPIRED, 'Sua sessão expirou. Entre de novo.');
  assert.equal(SELF_RATE, 'Você não pode avaliar a si mesmo.');
  assert.equal(SELF_SAVED, 'Autoavaliação salva.');
  assert.equal(SELF_CLEARED, 'Notas da autoavaliação apagadas.');
  assert.equal(PARTIAL_SAVE, 'As notas foram salvas, mas as marcadas "Não sei" não foram apagadas. Envie de novo.');
});

test('mean e overall', () => {
  assert.equal(mean([]), null);
  assert.equal(mean([80, 81]), 80.5);
  assert.equal(overall([]), null);
  assert.equal(overall([69.5]), 70);
  assert.equal(overall([80, 81]), 81);
  assert.equal(overall([80, 80, 81]), 80);
});

test('fmt', () => {
  assert.equal(fmt(null), '-');
  assert.equal(fmt(null, '--'), '--');
  assert.equal(fmt(69.5), '70');
  assert.equal(fmt(84), '84');
});

test('liveScore usa só as chaves dadas e ignora "Não sei"', () => {
  assert.equal(liveScore({ chute: 80, passe: null, drible: 91 }, ['chute', 'passe', 'drible']), 86);
  assert.equal(liveScore({ chute: null }, ['chute']), null);
  assert.equal(liveScore({ chute: 80, goleiro: 40 }, ['chute']), 80);
});

test('initialValues', () => {
  assert.deepEqual(
    initialValues(['chute', 'passe'], [
      { skill: 'passe', score: 77 },
      { skill: 'goleiro', score: 50 },
    ]),
    { chute: null, passe: 77 },
  );
});

test('buildSheet', () => {
  const chute = { key: 'chute', label: 'Chute', short: 'CHU' };
  const passe = { key: 'passe', label: 'Passe', short: null };
  const skills = [chute, passe];
  const selfRows = [
    { user_id: 'u', skill: 'passe', score: 70 },
    { user_id: 'x', skill: 'chute', score: 99 },
  ];
  const avgRows = [
    { user_id: 'u', skill: 'chute', avg_score: '69.5', votes: 2 },
    { user_id: 'u', skill: 'passe', avg_score: 81, votes: 3 },
    { user_id: 'x', skill: 'chute', avg_score: 50, votes: 1 },
  ];
  assert.deepEqual(buildSheet(skills, selfRows, avgRows, 'u'), {
    rows: [
      { key: 'chute', label: 'Chute', short: 'CHU', self: null, avg: 69.5, votes: 2 },
      { key: 'passe', label: 'Passe', short: null, self: 70, avg: 81, votes: 3 },
    ],
    team: 75,
    self: 70,
    votes: 3,
    shown: 75,
    source: 'time',
  });
  // Um voto só não conta: vale a autoavaliação, com a tag "auto".
  assert.deepEqual(buildSheet(skills, selfRows, avgRows, 'x'), {
    rows: [
      { ...chute, self: 99, avg: null, votes: 1 },
      { ...passe, self: null, avg: null, votes: 0 },
    ],
    team: null,
    self: 99,
    votes: 1,
    shown: 99,
    source: 'auto',
  });
  assert.deepEqual(buildSheet(skills, [], [], 'u'), {
    rows: [
      { ...chute, self: null, avg: null, votes: 0 },
      { ...passe, self: null, avg: null, votes: 0 },
    ],
    team: null,
    self: null,
    votes: 0,
    shown: null,
    source: null,
  });
});

test('sheetVotes e teamVotes', () => {
  assert.equal(sheetVotes(0), 'Ainda sem notas dos colegas');
  // Conta votos por habilidade, não pessoas: dois colegas em habilidades diferentes dão 1 (WR-03).
  assert.equal(sheetVotes(1), 'Até 1 voto por habilidade');
  assert.equal(sheetVotes(5), 'Até 5 votos por habilidade');
  assert.equal(teamVotes(0), 'Ninguém avaliou você ainda');
  assert.equal(teamVotes(1), 'Até 1 voto por habilidade');
  assert.equal(teamVotes(5), 'Até 5 votos por habilidade');
});

test('two', () => {
  assert.equal(two(7), '07');
  assert.equal(two(10), '10');
});

test('shirtLine', () => {
  assert.equal(shirtLine(7, 'ALA'), 'nº 07 · ALA');
  assert.equal(shirtLine(10, null), 'nº 10 · sem posição');
  assert.equal(shirtLine(null, 'GOL'), 'sem número · GOL');
  assert.equal(shirtLine(null, null), 'sem número · sem posição');
});

test('colleagueLabel', () => {
  assert.equal(colleagueLabel('Caio Reis', 7, 'ALA', null), 'Caio Reis, ALA, número 07: pendente');
  assert.equal(colleagueLabel('Davi', null, null, 82), 'Davi, sem posição, sem número: sua nota 82');
});

const list = [
  { user_id: 'b', name: 'Bruno', given: 80 },
  { user_id: 'c', name: 'Caio', given: null },
  { user_id: 'a', name: 'Ana', given: null },
  { user_id: 'e', name: 'Érica', given: 70 },
];

test('orderColleagues: pendentes primeiro, por nome, sem mudar a entrada', () => {
  const before = list.map((c) => c.user_id);
  const ordered = orderColleagues(list);
  assert.deepEqual(
    ordered.map((c) => c.user_id),
    ['a', 'c', 'b', 'e'],
  );
  assert.deepEqual(
    list.map((c) => c.user_id),
    before,
  );
  assert.notEqual(ordered, list);
});

test('nextPending', () => {
  const ordered = orderColleagues(list);
  assert.equal(nextPending(ordered, 'a').user_id, 'c');
  assert.equal(nextPending(ordered, 'c').user_id, 'a');
  assert.equal(nextPending([{ user_id: 'b', given: 80 }], 'x'), undefined);
});

test('peerSaved', () => {
  assert.equal(peerSaved('Caio', false), 'Avaliação de Caio salva.');
  assert.equal(peerSaved('Caio', true), 'Suas notas para Caio foram apagadas.');
});

test('pickTeamId: URL, depois cookie, depois o primeiro', () => {
  assert.equal(pickTeamId(['t1', 't2'], 't2', 't1'), 't2');
  assert.equal(pickTeamId(['t1', 't2'], 'zz', 't2'), 't2');
  assert.equal(pickTeamId(['t1', 't2'], undefined, 'zz'), 't1');
  assert.equal(pickTeamId([], 't1', 't1'), undefined);
  assert.equal(pickTeamId(['t1'], '__proto__', undefined), 't1');
});

test('shownScore e countedAverages (mínimo de 2 votos)', () => {
  assert.equal(MIN_VOTES, 2);
  assert.deepEqual(shownScore(80, 70), { score: 80, source: 'time' });
  assert.deepEqual(shownScore(null, 70), { score: 70, source: 'auto' });
  assert.deepEqual(shownScore(null, null), { score: null, source: null });
  assert.deepEqual(
    countedAverages([
      { avg_score: '70.5', votes: 2 },
      { avg_score: 90, votes: 1 },
      { avg_score: 'x', votes: 3 },
    ]),
    [70.5],
  );
});

test('orderedNotes: ativas primeiro, desativadas depois, chave desconhecida por último', () => {
  const skills = [
    { key: 'passe', label: 'Passe', short: 'PAS', active: true },
    { key: 'folego', label: 'Fôlego', short: 'FOL', active: false },
    { key: 'chute', label: 'Chute', short: null, active: true },
  ];
  const lines = orderedNotes(skills, { folego: 70, chute: 60, zeta: 55, passe: 80, __proto__x: 'x' });
  assert.deepEqual(
    lines.map((l) => [l.key, l.score, l.active]),
    [
      ['passe', 80, true],
      ['chute', 60, true],
      ['folego', 70, false],
      ['zeta', 55, false],
    ],
  );
  assert.equal(lines[3].label, 'zeta');
  assert.deepEqual(orderedNotes(skills, {}), []);
  assert.deepEqual(orderedNotes(skills, { toString: 80 }).map((l) => l.key), ['toString']);
});

test('raterNotice: o aviso da D-07 e o das notas abertas (D-15)', () => {
  assert.equal(raterNotice(false, 'Ana'), 'O time não vê quem deu cada nota. O administrador do app vê.');
  assert.equal(
    raterNotice(true, 'Ana'),
    'Neste time, o dono e os administradores do time veem quem deu cada nota. Eles vão ver as notas que você der para Ana, com o seu nome. O administrador do app também vê.',
  );
  // O nome só entra no aviso do time aberto.
  assert.ok(!raterNotice(false, 'Ana').includes('Ana'));
});

test('ratingsOpenHelp, ratingsOpenDone e ratingsOpenError', () => {
  assert.equal(ratingsOpenHelp(false), 'Hoje o time vê só as médias. Marque para o dono e os administradores do time verem quem deu cada nota.');
  assert.equal(
    ratingsOpenHelp(true),
    'O dono e os administradores do time veem quem deu cada nota e os valores. Os outros jogadores veem só as médias.',
  );
  assert.equal(ratingsOpenDone(true), 'Notas abertas: o dono e os administradores do time já veem quem deu cada nota.');
  assert.equal(ratingsOpenDone(false), 'Notas fechadas: o time vê só as médias.');
  assert.equal(ratingsOpenError('42501'), 'Só o dono pode abrir ou fechar as notas do time.');
  assert.equal(ratingsOpenError('P0002'), 'Este time não existe mais.');
  const generic = 'Não foi possível salvar. Verifique a conexão e tente de novo.';
  assert.equal(ratingsOpenError('22023'), generic);
  assert.equal(ratingsOpenError(undefined), generic);
  assert.equal(ratingsOpenError('__proto__'), generic);
  assert.equal(ratingsOpenError('toString'), generic);
});

test('textos do cartão e da página Notas do time', () => {
  assert.equal(RATINGS_OPEN.title, 'Notas abertas no time');
  assert.equal(RATINGS_OPEN.check, 'O dono e os administradores do time veem as notas');
  assert.equal(RATINGS_OPEN.confirm, 'Abrir as notas');
  assert.equal(RATINGS_OPEN.keep, 'Manter fechadas');
  assert.equal(RATINGS_OPEN.pending, 'Abrindo…');
  // A pergunta avisa que as notas já dadas também aparecem (T-04.3-70).
  assert.ok(RATINGS_OPEN.question.includes('também as que foram dadas antes de hoje'));
  assert.equal(TEAM_NOTES.title, 'Notas do time');
  assert.equal(TEAM_NOTES.back, 'Voltar ao time');
  assert.ok(TEAM_NOTES.help.includes('dono e os administradores'));
  assert.ok(TEAM_NOTES.closed.includes('dono e os administradores'));
  assert.ok(RATINGS_OPEN.check.includes('administradores do time'));
  assert.ok(TEAM_NOTES.tabHelp.includes('o dono abriu as notas'));
});

test('receivedList: um item por colega, tags ativas na ordem do esporte e desativadas por último', () => {
  const skills = [
    { key: 'passe', label: 'Passe', short: 'PAS', active: true },
    { key: 'folego', label: 'Fôlego', short: 'FOL', active: false },
    { key: 'chute', label: 'Chute', short: null, active: true },
  ];
  const rows = [
    { rater_id: 'b', rater_name: 'Bia', updated_at: '2026-12-14T23:15:00Z', scores: { chute: 60, folego: 90, passe: 80 } },
    { rater_id: 'c', rater_name: 'Caio', updated_at: '2026-12-10T10:00:00Z', scores: {} },
    { rater_id: 'd', rater_name: 'Davi', updated_at: '2026-12-11T10:00:00Z', scores: null },
    { rater_id: 'e', rater_name: 'Eva', updated_at: '2026-12-12T10:00:00Z', scores: { zeta: 55, passe: 71 } },
  ];
  const list = receivedList(rows, skills);
  assert.deepEqual(list.map((i) => i.id), ['b', 'c', 'd', 'e']);
  assert.deepEqual(list[0].tags, [
    { key: 'passe', text: 'PAS 80', read: 'Passe, 80', off: false },
    { key: 'chute', text: 'Chute 60', read: 'Chute, 60', off: false },
    { key: 'folego', text: 'FOL 90 · desativada', read: 'Fôlego, 90, desativada', off: true },
  ]);
  // Média só das habilidades ativas, arredondada uma vez: (80 + 60) / 2.
  assert.equal(list[0].avg, 70);
  assert.equal(list[0].name, 'Bia');
  assert.equal(list[0].updated, '2026-12-14T23:15:00Z');
  // Sem notas: nenhuma tag e média nula (scores nulo vale como vazio).
  assert.deepEqual(list[1].tags, []);
  assert.equal(list[1].avg, null);
  assert.deepEqual(list[2].tags, []);
  assert.equal(list[2].avg, null);
  // Habilidade que o esporte não conhece mais vai por último, com a chave como nome.
  assert.deepEqual(list[3].tags.map((t) => [t.text, t.off]), [['PAS 71', false], ['zeta 55 · desativada', true]]);
  assert.deepEqual(receivedList([], skills), []);
});

test('receivedList: o texto do tag usa o nome quando a sigla é vazia e não se perde com só desativadas', () => {
  const skills = [{ key: 'passe', label: 'Passe', short: '  ', active: true }, { key: 'folego', label: 'Fôlego', short: 'FOL', active: false }];
  const [only] = receivedList([{ rater_id: 'x', rater_name: 'X', updated_at: '2026-12-01T00:00:00Z', scores: { folego: 70 } }], skills);
  assert.deepEqual(only.tags.map((t) => t.text), ['FOL 70 · desativada']);
  assert.equal(only.avg, null);
  const [named] = receivedList([{ rater_id: 'x', rater_name: 'X', updated_at: '2026-12-01T00:00:00Z', scores: { passe: 70 } }], skills);
  assert.equal(named.tags[0].text, 'Passe 70');
});
