import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOCK_KEEPS,
  CUT_SEARCH,
  MONTH_ADMIN_TITLE,
  MVP_ADMIN_TITLE,
  MVP_NOT_MANUAL,
  MVP_READ_FAILED,
  MVP_USER_FAILED,
  MVP_USER_TITLE,
  NAME_ERROR,
  NO_MVP_ADMIN,
  NO_MVP_USER,
  NO_VOTES_ADMIN,
  OWNER_BLOCKED_HELP,
  PAGE_EMPTY,
  PAGE_SIZE,
  PASS_EMPTY,
  RATINGS_GONE,
  REVOKE_GONE,
  SEARCH_FAILED,
  SEARCH_MAX,
  VOTE_CLOSED_TAG,
  VOTE_GONE,
  VOTE_NOT_COUNTED,
  VOTE_OPEN_TAG,
  accessBlocked,
  accessFreed,
  accessSince,
  adminFail,
  blockQuestion,
  cleanSearch,
  clearedText,
  countTitle,
  deleteRatingsLabel,
  deleteRatingsQuestion,
  deleteTeamQuestion,
  deleteTeamText,
  deleteVoteLabel,
  deleteVoteQuestion,
  voteDeleted,
  emptyHelp,
  inviteBy,
  inviteUntil,
  invitesTitle,
  keepOwner,
  memberLine,
  nameSaved,
  noRatings,
  noSelf,
  ownerLine,
  ownerOption,
  ownsTeams,
  pageCount,
  pageText,
  parsePage,
  isMissingRpc,
  isStamp,
  newestStamp,
  passBlocked,
  passLeft,
  passQuestion,
  passed,
  photoCopy,
  plainText,
  ratingNote,
  ratingTag,
  ratingsListLabel,
  ratingsDate,
  ratingsDeleted,
  ratingsTitle,
  revokeAllQuestion,
  revokeQuestion,
  revoked,
  soloOwner,
  soloRatings,
  stampDay,
  stampTime,
  teamPlayers,
  userCardLabel,
  userSince,
  userTeams,
  voteLine,
  mvpAdminLine,
  mvpMonthLine,
  mvpUserCounts,
} from '../src/lib/admin-text.ts';

const GENERIC = 'Não foi possível salvar. Verifique a conexão e tente de novo.';

test('limites', () => {
  assert.equal(PAGE_SIZE, 50);
  assert.equal(SEARCH_MAX, 80);
});

test('cleanSearch: apara, corta em 80 pontos de código e dá "" para o que não é texto', () => {
  assert.equal(cleanSearch('  joão  '), 'joão');
  assert.equal(cleanSearch('a'.repeat(100)), 'a'.repeat(80));
  // 79 letras e um emoji de dois code units: o corte não o quebra
  const cut = cleanSearch('a'.repeat(79) + '😀😀😀');
  assert.equal([...cut].length, 80);
  assert.equal(cut.endsWith('😀'), true);
  assert.equal(cut.includes('�'), false);
  assert.equal(cleanSearch('   '), '');
  for (const v of [undefined, null, 12, {}, [], ['a'], new Blob(['x'])]) assert.equal(cleanSearch(v), '');
});

test('parsePage: só inteiro positivo de até 4 dígitos', () => {
  assert.equal(parsePage('2'), 2);
  assert.equal(parsePage('1'), 1);
  assert.equal(parsePage('9999'), 9999);
  for (const v of ['0', '-1', '1.5', '2x', '', ' 2', '10000', '12345', undefined, null, ['2'], 2, 12345, {}]) {
    assert.equal(parsePage(v), 1, String(v));
  }
});

test('pageCount', () => {
  assert.equal(pageCount(0), 1);
  assert.equal(pageCount(50), 1);
  assert.equal(pageCount(51), 2);
  assert.equal(pageCount(124), 3);
});

test('plainText: sem acento e sem diferença de caixa', () => {
  assert.equal(plainText('João'), plainText('JOAO'));
  assert.equal(plainText('Érica'), 'erica');
  assert.equal(plainText('ç'), 'c');
  assert.equal(plainText('Rafael@Exemplo.COM'), 'rafael@exemplo.com');
});

test('countTitle: usuários', () => {
  assert.equal(countTitle('usuarios', 124, ''), '124 usuários');
  assert.equal(countTitle('usuarios', 1, ''), '1 usuário');
  assert.equal(countTitle('usuarios', 3, 'joao'), '3 usuários para "joao"');
  assert.equal(countTitle('usuarios', 1, 'joao'), '1 usuário para "joao"');
  assert.equal(countTitle('usuarios', 0, 'joao'), 'Ninguém encontrado para "joao"');
});

test('countTitle: times', () => {
  assert.equal(countTitle('times', 38, ''), '38 times');
  assert.equal(countTitle('times', 1, ''), '1 time');
  assert.equal(countTitle('times', 2, 'quinta'), '2 times para "quinta"');
  assert.equal(countTitle('times', 1, 'quinta'), '1 time para "quinta"');
  assert.equal(countTitle('times', 0, 'quinta'), 'Nenhum time encontrado para "quinta"');
  assert.equal(countTitle('times', 0, ''), 'Nenhum time ainda.');
});

test('listas: ajuda, status, páginas e avisos', () => {
  assert.equal(emptyHelp('usuarios'), 'Confira a escrita ou busque só uma parte do nome ou do e-mail.');
  assert.equal(emptyHelp('times'), 'Confira a escrita ou busque só uma parte do nome.');
  assert.equal(clearedText('usuarios', 124), 'Busca limpa. 124 usuários.');
  assert.equal(clearedText('usuarios', 1), 'Busca limpa. 1 usuário.');
  assert.equal(clearedText('times', 38), 'Busca limpa. 38 times.');
  assert.equal(clearedText('times', 0), 'Busca limpa. Nenhum time ainda.');
  assert.equal(pageText(2, 124), 'Página 2 de 3');
  assert.equal(pageText(1, 0), 'Página 1 de 1');
  assert.equal(SEARCH_FAILED, 'Não foi possível buscar. Verifique a conexão e tente de novo.');
  assert.equal(PAGE_EMPTY, 'Esta página da lista está vazia.');
  assert.equal(CUT_SEARCH, 'A busca olha só os times desta lista.');
});

test('userTeams, teamPlayers e ownerLine', () => {
  assert.equal(userTeams(0), 'Sem time');
  assert.equal(userTeams(1), '1 time');
  assert.equal(userTeams(2), '2 times');
  assert.equal(teamPlayers(1), '1 jogador');
  assert.equal(teamPlayers(9), '9 jogadores');
  assert.equal(ownerLine('Ana Souza'), 'Dono: Ana Souza');
});

test('datas de São Paulo', () => {
  assert.equal(stampDay('2026-12-14T23:15:00Z'), '14/12/2026');
  assert.equal(stampTime('2026-12-14T23:15:00Z'), '14/12/2026 às 20:15');
  assert.equal(stampDay('2027-01-01T01:00:00Z'), '31/12/2026');
  assert.equal(stampTime('2027-01-01T01:00:00Z'), '31/12/2026 às 22:00');
  assert.equal(stampTime('2026-12-14T03:00:00Z'), '14/12/2026 às 00:00');
});

test('userSince, com e sem login', () => {
  assert.equal(
    userSince('2026-12-12T15:00:00Z', '2026-12-14T23:15:00Z'),
    'No app desde 12/12/2026 · Último login: 14/12/2026 às 20:15',
  );
  assert.equal(userSince('2026-12-12T15:00:00Z', null), 'No app desde 12/12/2026 · Nunca entrou');
});

test('memberLine: cada parte some quando falta', () => {
  assert.equal(memberLine('Futsal', 'PIV', 10), 'Futsal · PIV · nº 10');
  assert.equal(memberLine('Futsal', null, 10), 'Futsal · nº 10');
  assert.equal(memberLine('Futsal', 'PIV', null), 'Futsal · PIV');
  assert.equal(memberLine(null, 'PIV', null), 'PIV');
  assert.equal(memberLine('Futsal', undefined, 0), 'Futsal · nº 0');
  assert.equal(memberLine(null, null, null), '');
});

test('nome', () => {
  assert.equal(nameSaved('Ana Souza'), 'Nome salvo: Ana Souza.');
  assert.equal(NAME_ERROR, 'O nome precisa ter de 2 a 40 caracteres.');
});

test('userCardLabel junta tudo na ordem do contrato', () => {
  const base = { name: 'Rafael Mendes', email: 'rafael@exemplo.com', teams: 2, admin: true, blocked: false };
  assert.equal(userCardLabel(base), 'Rafael Mendes, rafael@exemplo.com, 2 times, admin');
  assert.equal(userCardLabel({ ...base, admin: false, blocked: true }), 'Rafael Mendes, rafael@exemplo.com, 2 times, bloqueado');
  assert.equal(userCardLabel({ ...base, admin: false, teams: 0 }), 'Rafael Mendes, rafael@exemplo.com, Sem time');
  assert.equal(userCardLabel({ ...base, admin: false, teams: 1 }), 'Rafael Mendes, rafael@exemplo.com, 1 time');
  assert.equal(userCardLabel({ ...base, email: null, admin: false }), 'Rafael Mendes, 2 times');
});

test('acesso (D-02, D-10, D-11)', () => {
  assert.equal(accessSince('2026-12-14T23:15:00Z'), 'Acesso bloqueado desde 14/12/2026 às 20:15.');
  assert.equal(
    ownsTeams('Ana Souza', 2),
    'Ana Souza é dono de 2 times. Com a conta bloqueada, só o admin cuida deles. Passe os times antes, se quiser.',
  );
  assert.equal(
    ownsTeams('Ana Souza', 1),
    'Ana Souza é dono de 1 time. Com a conta bloqueada, só o admin cuida dele. Passe o time antes, se quiser.',
  );
  assert.equal(
    blockQuestion('Ana Souza'),
    'Bloquear o acesso de Ana Souza? A pessoa para de ver e de mudar qualquer coisa no app agora, mesmo com a tela aberta.',
  );
  assert.equal(accessBlocked('Ana Souza'), 'Ana Souza está com o acesso bloqueado.');
  assert.equal(accessFreed('Ana Souza'), 'Ana Souza pode usar o app de novo.');
  assert.equal(
    BLOCK_KEEPS,
    'O lugar no elenco, a presença no jogo aberto e os convites já criados continuam até você ou o dono mudarem.',
  );
});

test('foto (D-04)', () => {
  assert.deepEqual(photoCopy('Ana Souza'), {
    alt: 'Foto de Ana Souza',
    initials: 'Sem foto: iniciais de Ana Souza',
    question: 'Remover a foto de Ana Souza? No lugar aparecem as iniciais. A pessoa pode enviar outra.',
    removed: 'Foto removida. Alguns aparelhos podem mostrar a antiga por até 1 hora.',
  });
});

test('convites (D-08)', () => {
  assert.equal(invitesTitle(2), 'Links de convite (2)');
  assert.equal(invitesTitle(1), 'Links de convite (1)');
  assert.equal(inviteBy('Ana Souza', 'seg, 14/12 às 20:15'), 'Criado por Ana Souza em seg, 14/12 às 20:15');
  assert.equal(inviteUntil('seg, 21/12 às 20:15'), 'Vale até seg, 21/12 às 20:15');
  assert.equal(
    revokeQuestion('a1b2c3d4e5f6'),
    'Revogar o link terminado em a1b2c3d4e5f6? Ninguém mais entra por ele. Quem já entrou continua no time.',
  );
  assert.equal(
    revokeAllQuestion(3, 'Pelada de Quinta'),
    'Revogar os 3 links do Pelada de Quinta? Ninguém mais entra por eles. Quem já entrou continua no time.',
  );
  assert.equal(revoked(1), 'Link revogado.');
  assert.equal(revoked(3), '3 links revogados.');
  assert.equal(REVOKE_GONE, 'Esse link já não valia mais. A lista foi atualizada.');
});

test('revogar todos só apaga o que a tela viu (WR-03)', () => {
  assert.equal(isStamp('2026-12-15T10:00:00.123456+00:00'), true);
  assert.equal(isStamp('2026-12-15T10:00:00Z'), true);
  assert.equal(isStamp('2026-12-15 10:00:00'), false);
  assert.equal(isStamp('2026-13-45T10:00:00Z'), false);
  assert.equal(isStamp("2026-12-15T10:00:00Z'; drop table x"), false);
  assert.equal(isStamp(null), false);
  assert.equal(isStamp(20261215), false);
  assert.equal(newestStamp([]), null);
  assert.equal(newestStamp(['2026-12-15T10:00:00.5+00:00']), '2026-12-15T10:00:00.5+00:00');
  // O texto original volta, com os microssegundos: arredondar para o milissegundo deixaria o link mais novo de fora.
  assert.equal(
    newestStamp(['2026-12-15T10:00:00.123456+00:00', '2026-12-15T09:00:00+00:00', '2026-12-15T10:00:00.123999+00:00', '2026-12-15T10:00:00.123+00:00']),
    '2026-12-15T10:00:00.123999+00:00',
  );
  assert.equal(newestStamp(['2026-12-15T10:00:00-03:00', '2026-12-15T12:00:00+00:00']), '2026-12-15T10:00:00-03:00');
  assert.equal(newestStamp(['lixo', '2026-12-15T10:00:00Z']), '2026-12-15T10:00:00Z');
  assert.equal(isMissingRpc('PGRST202'), true);
  assert.equal(isMissingRpc('42883'), true);
  assert.equal(isMissingRpc('42501'), false);
  assert.equal(isMissingRpc(undefined), false);
});

test('dono (D-05)', () => {
  assert.equal(ownerOption('Ana Souza', 'PIV', 10), 'Ana Souza · PIV · nº 10');
  assert.equal(ownerOption('Ana Souza', null, null), 'Ana Souza');
  assert.equal(ownerOption('Ana Souza', 'PIV', 10, false), 'Ana Souza · PIV · nº 10');
  assert.equal(ownerOption('Ana Souza', 'PIV', 10, true), 'Ana Souza · PIV · nº 10 · acesso bloqueado');
  assert.equal(ownerOption('Ana Souza', null, null, true), 'Ana Souza · acesso bloqueado');
  assert.match(OWNER_BLOCKED_HELP, /bloqueado/);
  assert.equal(
    passQuestion('Pelada de Quinta', 'Caio Lima', 'Ana Souza'),
    'Passar o Pelada de Quinta para Caio Lima? Ana Souza deixa de cuidar do time e continua no elenco como jogador.',
  );
  assert.equal(keepOwner('Ana Souza'), 'Manter Ana');
  assert.equal(passed('Pelada de Quinta', 'Caio Lima'), 'Agora o dono do Pelada de Quinta é Caio Lima.');
  assert.equal(passLeft('Caio Lima'), 'Caio Lima saiu do time. A lista foi atualizada.');
  assert.equal(
    passBlocked('Caio Lima'),
    'Caio Lima está com o acesso bloqueado e não pode ser dono. Desbloqueie antes ou escolha outra pessoa.',
  );
  assert.equal(
    soloOwner('Ana Souza'),
    'Só Ana Souza está no elenco. Para passar o time, outra pessoa precisa entrar pelo link de convite.',
  );
  assert.equal(PASS_EMPTY, 'Escolha o novo dono.');
});

test('apagar o time (D-06)', () => {
  const tail =
    ' e a escalação, as notas que uns deram aos outros neste time, o jogo com a lista de presença, o último sorteio, as fotos e vídeos e os links de convite. Continuam: as contas das pessoas, a autoavaliação e os outros times.';
  assert.equal(deleteTeamText(9), `Some para sempre: o elenco com 9 jogadores${tail}`);
  assert.equal(deleteTeamText(1), `Some para sempre: o elenco com 1 jogador${tail}`);
  assert.equal(deleteTeamQuestion('Pelada de Quinta'), 'Apagar o Pelada de Quinta e tudo que é dele? Não dá para desfazer.');
});

test('notas (D-07)', () => {
  assert.equal(ratingNote(78, true), 'Média 78');
  assert.equal(ratingNote(77.6, true), 'Média 78');
  assert.equal(ratingNote(null, true), 'Tem notas');
  assert.equal(ratingNote(null, false), 'Sem notas');
  assert.equal(ratingsTitle(4), 'Notas dos colegas (4)');
  assert.equal(noRatings('Ana Souza'), 'Ninguém do time avaliou Ana Souza ainda.');
  assert.equal(noSelf('Ana Souza'), 'Ana Souza ainda não fez a autoavaliação.');
  assert.equal(soloRatings('Ana Souza'), 'Só Ana Souza no elenco: ainda não há notas de colegas.');
  assert.equal(ratingsDate('2026-12-14T23:15:00Z'), 'Atualizadas em 14/12/2026 às 20:15');
  assert.equal(
    deleteRatingsQuestion('Caio Lima', 'Ana Souza'),
    'Apagar todas as notas que Caio Lima deu para Ana Souza neste time? A média muda na hora e não dá para desfazer. Caio Lima pode avaliar de novo.',
  );
  assert.equal(ratingsDeleted('Caio Lima', 'Ana Souza'), 'Notas de Caio Lima para Ana Souza apagadas.');
  assert.deepEqual(ratingTag('Passe', 'PAS', 80), { text: 'PAS 80', read: 'Passe, 80' });
  assert.deepEqual(ratingTag('Folego', 'FOL', 70, false), { text: 'FOL 70 · desativada', read: 'Folego, 70, desativada' });
  assert.deepEqual(ratingTag('Passe', null, 80), { text: 'Passe 80', read: 'Passe, 80' });
  assert.deepEqual(ratingTag('Passe', '  ', 80), { text: 'Passe 80', read: 'Passe, 80' });
  assert.equal(deleteRatingsLabel('Caio Lima', 'Ana Souza'), 'Apagar as notas de Caio Lima para Ana Souza');
  assert.equal(ratingsListLabel(4), 'Notas dos colegas, 4');
  assert.equal(RATINGS_GONE, 'Essas notas já tinham sido apagadas. A lista foi atualizada.');
});

test('adminFail: texto fixo por código e escopo', () => {
  const USER_GONE = 'Este usuário não existe mais. Volte para a lista.';
  const TEAM_GONE = 'Este time não existe mais. Volte para a lista.';
  const DELETE_GENERIC = 'Não foi possível apagar o time. Verifique a conexão e tente de novo.';
  // 42501
  assert.equal(adminFail('42501', 'usuario'), 'Só o admin pode mudar isto.');
  assert.equal(adminFail('42501', 'acesso'), 'Só o admin pode mudar isto.');
  for (const scope of ['time', 'convite', 'apagar', 'notas', 'mvp']) {
    assert.equal(adminFail('42501', scope), 'Só o admin pode mudar este time.');
  }
  // usuário sumiu
  for (const code of ['P0002', '23503']) {
    assert.equal(adminFail(code, 'usuario'), USER_GONE);
    assert.equal(adminFail(code, 'acesso'), USER_GONE);
  }
  // conta de admin
  assert.equal(adminFail('PT409', 'acesso'), 'Esta conta é de admin e não pode ser bloqueada.');
  // nome
  assert.equal(adminFail('23514', 'usuario'), NAME_ERROR);
  assert.equal(adminFail('23514', 'time'), NAME_ERROR);
  // time sumiu
  for (const scope of ['time', 'convite', 'apagar', 'notas', 'mvp']) assert.equal(adminFail('P0002', scope), TEAM_GONE);
  // o que não está na tabela cai no texto genérico do escopo
  assert.equal(adminFail('23514', 'acesso'), GENERIC);
  assert.equal(adminFail('23514', 'convite'), GENERIC);
  assert.equal(adminFail('PT409', 'usuario'), GENERIC);
  assert.equal(adminFail('23503', 'time'), GENERIC);
  // código desconhecido, ausente ou perigoso: nunca o texto do banco
  for (const code of ['XX000', undefined, '', '__proto__', 'constructor', 'toString', 'relation "teams" does not exist']) {
    for (const scope of ['usuario', 'acesso', 'time', 'convite', 'notas', 'mvp']) assert.equal(adminFail(code, scope), GENERIC);
    assert.equal(adminFail(code, 'apagar'), DELETE_GENERIC);
  }
  // escopo desconhecido também cai no genérico
  assert.equal(adminFail('42501', '__proto__'), GENERIC);
});

test('MVP da partida: textos do painel (D-19)', () => {
  assert.equal(MVP_ADMIN_TITLE, 'MVP das partidas');
  assert.equal(
    MVP_NOT_MANUAL,
    'O MVP sai só dos votos. Aqui você vê quem votou em quem e pode apagar um voto; se a votação já fechou, a apuração é refeita.',
  );
  assert.equal(MVP_READ_FAILED, 'Não foi possível ler a votação do MVP. Verifique a conexão e recarregue.');
  assert.equal(NO_VOTES_ADMIN, 'Nenhum voto de MVP neste time ainda.');
  assert.equal(VOTE_OPEN_TAG, 'Votação aberta');
  assert.equal(VOTE_CLOSED_TAG, 'Votação fechada');
  assert.equal(VOTE_NOT_COUNTED, 'Não contou');
  assert.equal(NO_MVP_ADMIN, 'Sem MVP');
  assert.equal(MONTH_ADMIN_TITLE, 'MVP do mês');
  assert.equal(voteLine('Ana Souza', 'Caio Lima'), 'Ana Souza votou em Caio Lima');
});

test('mvpAdminLine: um MVP, empate de dois e de três', () => {
  assert.equal(mvpAdminLine(['Ana'], 3), 'MVP: Ana · 3 votos');
  assert.equal(mvpAdminLine(['Ana'], 1), 'MVP: Ana · 1 voto');
  assert.equal(mvpAdminLine(['Ana', 'Caio'], 2), 'MVPs (empate): Ana e Caio · 2 votos');
  assert.equal(mvpAdminLine(['A', 'B', 'C'], 2), 'MVPs (empate): A, B e C · 2 votos');
});

test('MVP: apagar voto (D-19)', () => {
  assert.equal(
    deleteVoteQuestion('Ana Souza', 'Caio Lima'),
    'Apagar o voto de Ana Souza em Caio Lima? Se a votação já fechou, o MVP pode mudar.',
  );
  assert.equal(deleteVoteLabel('Ana Souza', 'Caio Lima'), 'Apagar o voto de Ana Souza em Caio Lima');
  assert.equal(voteDeleted('Ana Souza', 'Caio Lima'), 'Voto de Ana Souza em Caio Lima apagado.');
  assert.equal(VOTE_GONE, 'Esse voto já tinha sido apagado. A lista foi atualizada.');
  assert.equal(adminFail('42501', 'mvp'), 'Só o admin pode mudar este time.');
  assert.equal(adminFail('P0002', 'mvp'), 'Este time não existe mais. Volte para a lista.');
  assert.equal(adminFail('XX000', 'mvp'), GENERIC);
});

test('MVP na página do usuário (D-13)', () => {
  assert.equal(MVP_USER_TITLE, 'MVP');
  assert.equal(NO_MVP_USER, 'Esta pessoa ainda não foi MVP.');
  assert.equal(MVP_USER_FAILED, 'Não foi possível ler os MVPs desta pessoa. Recarregue a página.');
  assert.equal(mvpUserCounts(0, 0), 'Nenhuma vez MVP');
  assert.equal(mvpUserCounts(1, 0), '1× MVP');
  assert.equal(mvpUserCounts(0, 1), '1× MVP do mês');
  assert.equal(mvpUserCounts(3, 2), '3× MVP · 2× MVP do mês');
  assert.equal(mvpMonthLine('Pelada', 'novembro de 2026'), 'MVP do mês · Pelada · novembro de 2026');
});
