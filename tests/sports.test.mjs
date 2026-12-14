import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ACTIVE,
  GOALKEEPER_LOCKED,
  sportKey,
  skillKey,
  skillKeyVariant,
  SKILL_KEY_TRIES,
  isEntryKey,
  parseLabel,
  parsePositionKey,
  parseShort,
  sportWriteError,
  SHAPE_PENDING,
  shiftSuggestions,
  slotSuggestion,
  slotGroups,
  visibleSuggestions,
  moveOrder,
  adminError,
  adminOk,
  adminErro,
  entryMsg,
  duplicateMsg,
  limitMsg,
  lastActiveMsg,
  movedMsg,
  formationSavedMsg,
  shrinkQuestion,
  activation,
  sportSummary,
  plural,
  teamsLabel,
  teamsCutMsg,
  TEAM_LIST_LIMIT,
} from '../src/lib/sports.ts';

const GENERIC = 'Não foi possível salvar. Verifique a conexão e tente de novo.';

test('MAX_ACTIVE', () => {
  assert.equal(MAX_ACTIVE, 12);
});

test('sportKey: slug sem acento, sem dígito no começo, até 30 caracteres', () => {
  assert.equal(sportKey('Futebol'), 'futebol');
  assert.equal(sportKey('Vôlei de praia'), 'volei_de_praia');
  assert.equal(sportKey('  Futebol Society 7 '), 'futebol_society_7');
  assert.equal(sportKey('3x3 Basquete'), 'x3_basquete');
  for (const bad of ['Ç', '!!', '12', '', '   ']) assert.equal(sportKey(bad), null, bad);
  const long = sportKey('Abcdefghij abcdefghij abcdefghi abcdefghij');
  assert.ok(long !== null);
  assert.ok(long.length <= 30);
  assert.ok(!long.endsWith('_'));
  assert.match(long, /^[a-z][a-z0-9_]{1,29}$/);
  assert.equal(sportKey('a'.repeat(40)), 'a'.repeat(30));
  // O corte em 30 cai num '_': ele sai.
  assert.equal(sportKey('abcdefghij abcdefghij abcdefg xyz'), 'abcdefghij_abcdefghij_abcdefg');
});

test('skillKey: esporte + slug, até 40 caracteres', () => {
  assert.equal(skillKey('futebol', 'Passe'), 'futebol_passe');
  assert.equal(skillKey('futsal', 'Finalização de fora'), 'futsal_finalizacao_de_fora');
  const long = skillKey('futebol_society', 'Finalização de fora da área com o pé ruim');
  assert.ok(long !== null);
  assert.ok(long.length <= 40);
  assert.ok(!long.endsWith('_'));
  assert.equal(skillKey('futebol', '!!'), null);
  assert.equal(skillKey('futebol', '   '), null);
  assert.equal(skillKey('futebol', '10'), 'futebol_10');
});

test('parseLabel: aparado, tamanho em code points', () => {
  assert.equal(parseLabel('  Ala ', 2, 30), 'Ala');
  assert.equal(parseLabel('A', 2, 30), null);
  assert.equal(parseLabel('a'.repeat(31), 2, 30), null);
  assert.equal(parseLabel('a'.repeat(30), 2, 30), 'a'.repeat(30));
  assert.equal(parseLabel('Pivô', 4, 4), 'Pivô');
  assert.equal(parseLabel('⚽⚽', 2, 2), '⚽⚽');
  for (const bad of [null, undefined, 12, {}]) assert.equal(parseLabel(bad, 2, 30), null);
});

test('parsePositionKey: 2 a 4 letras A-Z, em caixa alta', () => {
  assert.equal(parsePositionKey('ala'), 'ALA');
  assert.equal(parsePositionKey(' zag '), 'ZAG');
  assert.equal(parsePositionKey('GOL'), 'GOL');
  for (const bad of ['A', 'ABCDE', 'A1', 'ÇA', '', null, undefined, 3]) assert.equal(parsePositionKey(bad), null, String(bad));
});

test('parseShort: vazio tira, válido em caixa alta, inválido undefined', () => {
  assert.equal(parseShort(''), null);
  assert.equal(parseShort('   '), null);
  assert.equal(parseShort(null), null);
  assert.equal(parseShort(undefined), null);
  assert.equal(parseShort('pas'), 'PAS');
  assert.equal(parseShort(' fin '), 'FIN');
  for (const bad of ['P', 'PASSE', 'P1', 'ÇA']) assert.equal(parseShort(bad), undefined, bad);
});

test('sportWriteError: o check do desenho tem texto próprio, o resto segue adminError', () => {
  const shape = { code: '23514', message: 'new row for relation "sports" violates check constraint "sports_shape_check"' };
  assert.equal(sportWriteError(shape), SHAPE_PENDING);
  assert.equal(sportWriteError({ code: '23514', message: 'violates check constraint "sports_formation_check"' }), GENERIC);
  assert.equal(sportWriteError({ code: '42501', message: 'x' }), 'Só o admin pode mudar os esportes.');
  for (const bad of [null, undefined, {}, { code: '23514' }]) assert.equal(sportWriteError(bad), GENERIC);
});

test('visibleSuggestions: só as vagas 1..titulares, sem perder as de cima (WR-02)', () => {
  const futsal = { 1: 'GOL', 2: 'FIX', 3: 'ALA', 4: 'ALA', 5: 'PIV' };
  assert.deepEqual(visibleSuggestions(futsal, 4), { 1: 'GOL', 2: 'FIX', 3: 'ALA', 4: 'ALA' });
  assert.deepEqual(visibleSuggestions(futsal, 7), { ...futsal, 6: null, 7: null });
  assert.deepEqual(visibleSuggestions({}, 2), { 1: null, 2: null });
  // Passar por 1-2 (4 titulares) e voltar a 1-2-1: o mapa completo ainda tem a vaga 5.
  const typed = { ...futsal };
  visibleSuggestions(typed, 4);
  assert.deepEqual(visibleSuggestions(typed, 5), futsal);
  assert.deepEqual(visibleSuggestions(Object.create({ 1: 'X' }), 1), { 1: null });
});

test('shiftSuggestions: acompanha a vaga de linha e guarda a do goleiro (WR-02)', () => {
  const futsal = { 1: 'GOL', 2: 'FIX', 3: 'ALA', 4: 'ALA', 5: 'PIV' };
  const off = shiftSuggestions(futsal, true, false, null);
  assert.deepEqual(off, { suggest: { 1: 'FIX', 2: 'ALA', 3: 'ALA', 4: 'PIV' }, keeper: 'GOL' });
  // Ligar de novo devolve a sugestão do goleiro e o resto volta ao lugar.
  assert.deepEqual(shiftSuggestions(off.suggest, false, true, off.keeper), { suggest: futsal, keeper: 'GOL' });
  // Sem goleiro guardado, a vaga 1 nasce sem sugestão.
  assert.deepEqual(shiftSuggestions({ 1: 'FIX', 2: 'PIV' }, false, true, null), {
    suggest: { 1: null, 2: 'FIX', 3: 'PIV' },
    keeper: null,
  });
  // Nada é cortado: vagas além dos titulares de agora também mudam de número.
  assert.deepEqual(shiftSuggestions({ 1: 'GOL', 9: 'ATA' }, true, false, null).suggest, { 8: 'ATA' });
  // Mesmo goleiro: nada muda (cópia).
  const same = shiftSuggestions(futsal, true, true, 'X');
  assert.deepEqual(same, { suggest: futsal, keeper: 'X' });
  assert.notEqual(same.suggest, futsal);
});

test('slotSuggestion: ativa ou já gravada; o resto vira null (WR-06)', () => {
  const allowed = new Set(['GOL', 'FIX', 'ALA']); // ALA desativada, mas gravada numa vaga
  assert.equal(slotSuggestion('GOL', allowed), 'GOL');
  assert.equal(slotSuggestion('ala', allowed), 'ALA');
  assert.equal(slotSuggestion('ALA', allowed), 'ALA');
  for (const v of ['PIV', '', null, 'G', 'GOLEIRO', 42, undefined]) assert.equal(slotSuggestion(v, allowed), null, String(v));
});

test('slotGroups: um grupo por sugestão, vagas 1-based na ordem', () => {
  assert.deepEqual(slotGroups(['GOL', 'FIX', 'ALA', 'ALA', 'PIV']), [
    ['GOL', [1]],
    ['FIX', [2]],
    ['ALA', [3, 4]],
    ['PIV', [5]],
  ]);
  assert.deepEqual(slotGroups([null, 'ALA', null]), [
    [null, [1, 3]],
    ['ALA', [2]],
  ]);
  assert.deepEqual(slotGroups([]), []);
});

test('moveOrder: ordena por sort e chave, troca com o vizinho e renumera', () => {
  const list = [
    { key: 'GOL', sort: 1 },
    { key: 'FIX', sort: 2 },
    { key: 'ALA', sort: 3 },
  ];
  assert.deepEqual(moveOrder(list, 'FIX', -1), {
    updates: [
      { key: 'FIX', sort: 1 },
      { key: 'GOL', sort: 2 },
    ],
    place: 1,
  });
  assert.deepEqual(moveOrder(list, 'FIX', 1), {
    updates: [
      { key: 'ALA', sort: 2 },
      { key: 'FIX', sort: 3 },
    ],
    place: 3,
  });
  assert.equal(moveOrder(list, 'GOL', -1), null);
  assert.equal(moveOrder(list, 'ALA', 1), null);
  assert.equal(moveOrder(list, 'XXX', 1), null);
  const ties = [
    { key: 'B', sort: 1 },
    { key: 'A', sort: 1 },
    { key: 'C', sort: 2 },
  ];
  assert.deepEqual(moveOrder(ties, 'C', -1), {
    updates: [
      { key: 'C', sort: 2 },
      { key: 'B', sort: 3 },
    ],
    place: 2,
  });
  // A lista original não muda.
  assert.deepEqual(list[0], { key: 'GOL', sort: 1 });
});

test('adminError: SQLSTATE vira texto fixo', () => {
  assert.equal(adminError('42501'), 'Só o admin pode mudar os esportes.');
  assert.equal(adminError('23503'), 'Essa posição não existe neste esporte.');
  for (const c of ['23505', '__proto__', 'toString', undefined, null]) assert.equal(adminError(c), GENERIC);
});

test('adminOk e adminErro: só códigos fixos', () => {
  assert.equal(adminOk('criado', 'Vôlei'), 'Esporte criado. Cadastre posições e habilidades e depois ative.');
  assert.equal(adminOk('ativado', 'Vôlei'), 'Vôlei ativado. Quem cria time já pode escolher.');
  assert.equal(adminOk('desativado', 'Vôlei'), 'Vôlei desativado. Os times que já existem continuam funcionando.');
  assert.equal(adminOk('salvo', 'x'), 'Nome e status salvos.');
  for (const c of ['toString', '__proto__', 'constructor', '', undefined, ['salvo']]) assert.equal(adminOk(c, 'x'), null);
  assert.equal(adminErro('nome'), 'O nome vai de 2 a 40 caracteres.');
  assert.equal(adminErro('letras'), 'Use letras no nome do esporte.');
  assert.equal(adminErro('repetido'), 'Já existe um esporte com esse nome.');
  assert.equal(adminErro('ativar'), 'Para ativar, o esporte precisa de formação válida, 1 posição e 1 habilidade ativas.');
  assert.equal(adminErro('permissao'), 'Só o admin pode mudar os esportes.');
  assert.equal(adminErro('generico'), GENERIC);
  assert.equal(adminErro('sigla'), 'A sigla tem de 2 a 4 letras, sem acento.');
  assert.equal(adminErro('nome-item'), 'O nome vai de 2 a 30 caracteres.');
  assert.equal(adminErro('confirmar'), 'Recarregue a página e confirme para diminuir os titulares.');
  assert.equal(adminErro('goleiro'), 'Com times usando este esporte, o goleiro não pode ser ligado ou desligado.');
  assert.equal(adminErro('goleiro'), GOALKEEPER_LOCKED);
  assert.equal(adminErro('sugestoes'), 'A formação foi salva, mas as sugestões por vaga não. Confira as vagas e salve de novo.');
  for (const c of ['__proto__', 'toString', 'hasOwnProperty', '', undefined, ['nome']]) assert.equal(adminErro(c), null);
});

test('entryMsg: sucesso por tipo e evento', () => {
  assert.equal(entryMsg('posicao', 'adicionada', 'ALA'), 'Posição ALA adicionada.');
  assert.equal(entryMsg('posicao', 'salva', 'ALA'), 'Posição ALA salva.');
  assert.equal(entryMsg('posicao', 'reativada', 'ALA'), 'Posição ALA reativada.');
  assert.equal(entryMsg('posicao', 'desativada', 'ALA'), 'Posição ALA desativada. Quem já tem essa posição continua com ela.');
  assert.equal(entryMsg('habilidade', 'adicionada', 'Passe'), 'Habilidade Passe adicionada.');
  assert.equal(entryMsg('habilidade', 'salva', 'Passe'), 'Habilidade Passe salva.');
  assert.equal(entryMsg('habilidade', 'reativada', 'Passe'), 'Habilidade Passe reativada. As notas antigas voltam a contar.');
  assert.equal(
    entryMsg('habilidade', 'desativada', 'Passe'),
    'Habilidade Passe desativada. Ela some das avaliações; as notas ficam guardadas.',
  );
});

test('duplicateMsg, limitMsg, lastActiveMsg, movedMsg', () => {
  assert.equal(duplicateMsg('posicao', 'ALA'), 'Já existe a posição ALA neste esporte.');
  assert.equal(duplicateMsg('habilidade', 'Passe'), 'Já existe a habilidade Passe neste esporte.');
  assert.equal(limitMsg('posicao'), 'Limite de 12 posições ativas. Desative uma para criar outra.');
  assert.equal(limitMsg('habilidade'), 'Limite de 12 habilidades ativas. Desative uma para criar outra.');
  assert.equal(lastActiveMsg('posicao'), 'Um esporte ativo precisa de pelo menos 1 posição ativa. Desative o esporte antes.');
  assert.equal(lastActiveMsg('habilidade'), 'Um esporte ativo precisa de pelo menos 1 habilidade ativa. Desative o esporte antes.');
  assert.equal(movedMsg('Ala', 2), 'Ala foi para o 2º lugar.');
  assert.equal(movedMsg('Passe', 10), 'Passe foi para o 10º lugar.');
});

test('formationSavedMsg e shrinkQuestion', () => {
  assert.equal(formationSavedMsg('goleiro + 1-2-1', 5), 'Formação salva: goleiro + 1-2-1, 5 titulares.');
  assert.equal(formationSavedMsg('1', 1), 'Formação salva: 1, 1 titular.');
  assert.equal(shrinkQuestion(3, 5, 2), 'Diminuir para 3 titulares? Em 2 times, quem está nas vagas 4 a 5 vai para o banco.');
  assert.equal(shrinkQuestion(4, 5, 1), 'Diminuir para 4 titulares? Em 1 time, quem está na vaga 5 vai para o banco.');
  assert.equal(shrinkQuestion(1, 11, 3), 'Diminuir para 1 titular? Em 3 times, quem está nas vagas 2 a 11 vai para o banco.');
});

test('skillKeyVariant: sufixo numérico quando a chave já existe (WR-04)', () => {
  assert.equal(skillKeyVariant('futebol_passe', 1), 'futebol_passe');
  assert.equal(skillKeyVariant('futebol_passe', 2), 'futebol_passe_2');
  assert.equal(skillKeyVariant('futebol_passe', 12), 'futebol_passe_12');
  // Chave de 40 caracteres: corta antes do sufixo, sem '_' sobrando.
  const long = skillKey('abcdefghij_abcdefghij_abcdefghi', 'Finalização forte');
  assert.equal(long, skillKey('abcdefghij_abcdefghij_abcdefghi', 'Finalização'));
  const v = skillKeyVariant(long, 2);
  assert.ok(v.length <= 40);
  assert.ok(v.endsWith('_2'));
  assert.notEqual(v, long);
  assert.equal(isEntryKey('habilidade', v), true);
  assert.equal(skillKeyVariant('a'.repeat(39) + '_x', 3), 'a'.repeat(38) + '_3');
  // Prefixo cruzado: futebol + "Society passe" e futebol_society + "Passe" dão a mesma chave; a 2ª vira _2.
  assert.equal(skillKey('futebol', 'Society passe'), skillKey('futebol_society', 'Passe'));
  assert.equal(skillKeyVariant(skillKey('futebol_society', 'Passe'), 2), 'futebol_society_passe_2');
  assert.equal(skillKeyVariant('Inválida', 1), null);
  assert.ok(SKILL_KEY_TRIES >= 2);
  for (let i = 1; i <= SKILL_KEY_TRIES; i++) assert.equal(isEntryKey('habilidade', skillKeyVariant(long, i)), true);
});

test('isEntryKey: formato das chaves de posição e habilidade', () => {
  assert.equal(isEntryKey('posicao', 'GOL'), true);
  assert.equal(isEntryKey('posicao', 'gol'), false);
  assert.equal(isEntryKey('posicao', 'ABCDE'), false);
  assert.equal(isEntryKey('habilidade', 'passe'), true);
  assert.equal(isEntryKey('habilidade', 'futebol_passe'), true);
  assert.equal(isEntryKey('habilidade', 'Passe'), false);
  assert.equal(isEntryKey('habilidade', 'a'), false);
  assert.equal(isEntryKey('habilidade', 'a'.repeat(41)), false);
  assert.equal(isEntryKey('habilidade', null), false);
  assert.equal(isEntryKey('__proto__', 'x'), false);
  assert.equal(isEntryKey('toString', 'GOL'), false);
});

test('activation: checklist e pronto', () => {
  assert.deepEqual(activation(0, 2), {
    items: [
      { label: 'Formação válida', ok: true },
      { label: 'Pelo menos 1 posição ativa', ok: false },
      { label: 'Pelo menos 1 habilidade ativa', ok: true },
    ],
    ready: false,
  });
  assert.equal(activation(1, 1).ready, true);
  assert.equal(activation(2, 0).ready, false);
});

test('sportSummary, plural, teamsLabel', () => {
  assert.equal(sportSummary(5, 'goleiro + 1-2-1', 4, 7), '5 titulares · goleiro + 1-2-1 · 4 posições · 7 habilidades');
  assert.equal(sportSummary(1, '1', 1, 1), '1 titular · 1 · 1 posição · 1 habilidade');
  assert.equal(plural(0, 'time', 'times'), '0 times');
  assert.equal(plural(1, 'time', 'times'), '1 time');
  assert.equal(teamsLabel(3), '03 times');
  assert.equal(teamsLabel(1), '01 time');
  assert.equal(teamsLabel(0), '00 times');
  assert.equal(teamsLabel(12), '12 times');
});

test('teamsCutMsg: aviso só quando a lista de times foi cortada (IN-08)', () => {
  assert.equal(TEAM_LIST_LIMIT, 1000);
  assert.equal(teamsCutMsg(0, 0), null);
  assert.equal(teamsCutMsg(12, 12), null);
  assert.equal(
    teamsCutMsg(1000, 1500),
    'Mostrando 1000 de 1500 times: a lista para em 1000. A contagem de cada esporte inclui todos.',
  );
});
