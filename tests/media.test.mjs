import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LIMITS as L, checkMedia, checkText, duration, editError, fitWithin, groupMedia, mediaError, paths, suggestedGame, usageText,
} from '../src/lib/media.ts';

const MB = 1024 * 1024;

test('reduz sem nunca aumentar', () => {
  assert.deepEqual(fitWithin(4000, 3000, 1920), { w: 1920, h: 1440 });
  assert.deepEqual(fitWithin(800, 600, 1920), { w: 800, h: 600 });
});

test('recusa antes do envio, com o que fazer', () => {
  assert.equal(checkMedia({ type: 'image/gif', size: 1 }, L), 'tipo');
  assert.equal(checkMedia({ type: 'image/jpeg', size: 26 * MB }, L), 'foto-pesada');
  assert.equal(checkMedia({ type: 'video/mp4', size: 51 * MB }, L), 'video-pesado');
  assert.equal(checkMedia({ type: 'video/mp4', size: MB, seconds: 61 }, L), 'video-longo');
  assert.equal(checkMedia({ type: 'video/quicktime', size: MB, seconds: 0.3 }, L), 'video-curto');
  assert.equal(checkMedia({ type: 'video/mp4', size: MB, seconds: 60.2 }, L), null);
  assert.equal(checkText('video-pesado', L), 'O vídeo passa de 50 MB. Corte um trecho menor ou grave em qualidade mais baixa.');
  assert.equal(checkText('video-longo', L), 'O vídeo passa de 60 segundos. Corte um trecho menor.');
});

test('erro do banco vira texto fixo', () => {
  assert.equal(mediaError('PT413'), 'O álbum do time está cheio. Apague alguns itens para enviar mais.');
  assert.equal(mediaError('__proto__'), mediaError(undefined));
  assert.notEqual(editError('42501'), mediaError('42501'));
});

test('caminhos, uso e duração', () => {
  assert.deepEqual(paths('t', 'm', 'video', 'mov'), { main: 't/m/video.mov', thumb: 't/m/thumb.jpg' });
  assert.deepEqual(paths('t', 'm', 'photo', 'jpg'), { main: 't/m/full.jpg', thumb: 't/m/thumb.jpg' });
  assert.equal(usageText(150 * MB, 200 * MB), '150 de 200 MB usados');
  assert.equal(duration(65), '1:05');
});

test('agrupa por jogo e deixa o resto por mês', () => {
  const item = (id, gameId, createdAt) => ({ id, gameId, createdAt });
  const games = [{ id: 'a', startsAt: '2026-12-01T23:00:00Z' }, { id: 'b', startsAt: '2026-12-08T23:00:00Z' }];
  const groups = groupMedia([item(1, null, '2026-12-20T12:00:00Z'), item(2, 'a', '2026-12-09T12:00:00Z'), item(3, 'b', '2026-12-09T12:00:00Z')], games);
  assert.deepEqual(groups.map((g) => g.title), ['Jogo de 08/12/2026', 'Jogo de 01/12/2026', 'Outras fotos · dezembro de 2026']);
});

test('sugere o jogo da última semana', () => {
  const now = Date.parse('2026-12-10T00:00:00Z');
  assert.equal(suggestedGame([{ id: 'a', startsAt: '2026-12-08T23:00:00Z' }, { id: 'f', startsAt: '2026-12-11T00:00:00Z' }], now), 'a');
  assert.equal(suggestedGame([{ id: 'v', startsAt: '2026-11-01T00:00:00Z' }], now), null);
});
