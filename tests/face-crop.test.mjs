import { test } from 'node:test';
import assert from 'node:assert/strict';
import { centerCrop, clampCrop, fitCrop, cropAroundFace, pickFace, zoomCrop } from '../src/lib/face-crop.ts';

test('sem rosto, o recorte é o centro', () => {
  assert.deepEqual(cropAroundFace(1000, 600, null), centerCrop(1000, 600));
});

test('rosto no canto: o recorte acompanha e não sai da foto', () => {
  const c = cropAroundFace(1000, 1000, { x: 10, y: 20, w: 100, h: 120 });
  assert.equal(c.sx, 0);
  assert.equal(c.sy, 0);
  assert.ok(c.s >= 120 * 2 && c.s <= 1000);
});

test('rosto no meio: quadrado com ~2,1x o rosto, centrado nele', () => {
  const c = cropAroundFace(2000, 2000, { x: 900, y: 900, w: 200, h: 200 });
  assert.equal(Math.round(c.s), 420);
  assert.equal(Math.round(c.sx + c.s / 2), 1000);
  assert.ok(c.sy + c.s / 2 < 1000); // sobe um pouco para caber a testa
});

test('rosto grande demais: o recorte vira o lado menor da foto', () => {
  const c = cropAroundFace(800, 600, { x: 100, y: 50, w: 500, h: 500 });
  assert.equal(c.s, 600);
  assert.equal(c.sy, 0);
});

test('fitCrop respeita o zoom máximo e as bordas', () => {
  const c = fitCrop({ sx: -50, sy: 9999, s: 1 }, 600, 600);
  assert.equal(c.s, 100);
  assert.equal(c.sx, 0);
  assert.equal(c.sy, 500);
});

test('clampCrop: foto em pé com o recorte na largura toda ainda anda para os lados', () => {
  const c = clampCrop({ sx: -120, sy: 300, s: 600 }, 600, 900);
  assert.equal(c.sx, -120);
  // o centro nunca sai da foto
  const far = clampCrop({ sx: -9999, sy: 0, s: 600 }, 600, 900);
  assert.equal(far.sx + far.s / 2, 0);
  const right = clampCrop({ sx: 9999, sy: 0, s: 600 }, 600, 900);
  assert.equal(right.sx + right.s / 2, 600);
});

test('clampCrop: lado entre o mínimo e o lado maior', () => {
  assert.equal(clampCrop({ sx: 0, sy: 0, s: 1 }, 600, 900).s, 100);
  assert.equal(clampCrop({ sx: 0, sy: 0, s: 99999 }, 600, 900).s, 900);
});

test('zoomCrop mantém o centro', () => {
  const c = zoomCrop({ sx: 200, sy: 200, s: 400 }, 200, 1000, 1000);
  assert.equal(c.sx + c.s / 2, 400);
  assert.equal(c.sy + c.s / 2, 400);
});

test('pickFace escolhe o maior rosto', () => {
  assert.equal(pickFace([]), null);
  const big = { x: 0, y: 0, w: 90, h: 90 };
  assert.equal(pickFace([{ x: 0, y: 0, w: 10, h: 10 }, big]), big);
});
