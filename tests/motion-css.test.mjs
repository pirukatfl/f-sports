// Guarda da fase 6 (06-CONTEXT D-11): movimento só pelo kit, sempre com caminho para movimento reduzido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Cada declaração com a pilha de blocos em que está (seletores e at-rules). */
function declarations(src) {
  const out = [];
  const stack = [];
  let buf = '';
  for (const ch of src) {
    if (ch === '{') { stack.push(buf.trim()); buf = ''; }
    else if (ch === '}') { if (buf.trim()) out.push({ decl: buf.trim(), ctx: [...stack] }); stack.pop(); buf = ''; }
    else if (ch === ';') { if (buf.trim()) out.push({ decl: buf.trim(), ctx: [...stack] }); buf = ''; }
    else buf += ch;
  }
  return out;
}
const all = declarations(css);
const inKeyframes = (d) => d.ctx.some((c) => c.startsWith('@keyframes'));
const motionOk = (d) => d.ctx.some((c) => /prefers-reduced-motion:\s*no-preference/.test(c));
const inRoot = (d) => d.ctx.at(-1) === ':root';
/** Alternativa do movimento reduzido: só opacidade (fade-in). */
const reduceFade = (d) => d.ctx.some((c) => /prefers-reduced-motion:\s*reduce/.test(c)) && /\bfade-in\b/.test(d.decl);

test('toda animação de classe fica dentro de prefers-reduced-motion: no-preference (ou é none)', () => {
  const bad = all.filter(
    (d) => /^animation(-name)?\s*:/.test(d.decl) && !inKeyframes(d) && !motionOk(d) && !reduceFade(d) && !/:\s*none\b/.test(d.decl),
  );
  assert.deepEqual(bad.map((d) => `${d.ctx.at(-1)} { ${d.decl} }`), []);
});

test('transição de movimento (transform, translate, scale) só dentro de no-preference', () => {
  const bad = all.filter((d) => /^transition\s*:/.test(d.decl) && /\b(transform|translate|scale)\b/.test(d.decl) && !motionOk(d));
  assert.deepEqual(bad.map((d) => d.decl), []);
});

test('sem transition: all, sem ease-in puro e curvas só nos tokens do :root', () => {
  const bad = all.filter(
    (d) =>
      !inRoot(d) &&
      (/^transition\s*:\s*all\b/.test(d.decl) || /cubic-bezier\(/.test(d.decl) || /\bease-in\b(?!-)/.test(d.decl)),
  );
  assert.deepEqual(bad.map((d) => d.decl), []);
});

test('nenhum keyframe ou transição mexe em propriedade de layout', () => {
  const layout = /\b(width|height|top|left|right|bottom|margin|padding)\b/;
  const bad = all.filter(
    (d) =>
      (inKeyframes(d) && layout.test(d.decl.split(':')[0])) ||
      (/^transition\s*:/.test(d.decl) && layout.test(d.decl.split(':').slice(1).join(':'))),
  );
  assert.deepEqual(bad.map((d) => d.decl), []);
});

test('os tokens do kit existem', () => {
  for (const t of ['--ease-out', '--ease-drawer', '--ease-snap', '--ease-type', '--d-press', '--d-state', '--d-overlay', '--d-moment', '--d-confetti']) {
    assert.ok(all.some((d) => inRoot(d) && d.decl.startsWith(`${t}:`)), t);
  }
});

test('componentes não têm curva, duração ou animação soltas', () => {
  const files = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.tsx')) files.push(p);
    }
  };
  walk(new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  const bad = files.filter((f) => /cubic-bezier\(|\banimation(Duration|Delay)?\s*:|\btransition\s*:/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad, []);
});

test('confete que cai só existe com movimento', () => {
  const fall = all.filter((d) => /\.confetti[^{,]*\.fall\b/.test(d.ctx.at(-1) ?? ''));
  assert.ok(fall.length > 0, 'falta a camada .confetti .fall');
  // Fora de no-preference a camada que cai só pode estar escondida (também com movimento reduzido).
  assert.ok(fall.some((d) => !motionOk(d) && /^display\s*:\s*none\b/.test(d.decl)), 'a camada que cai começa escondida');
  const bad = fall.filter((d) => !motionOk(d) && !/^display\s*:\s*none\b/.test(d.decl));
  assert.deepEqual(bad.map((d) => `${d.ctx.at(-1)} { ${d.decl} }`), []);
});

test('animação presa à rolagem (animation-timeline) só com @supports e movimento liberado', () => {
  const bad = all.filter(
    (d) => /^animation-timeline\s*:/.test(d.decl) && !(motionOk(d) && d.ctx.some((c) => /^@supports\s*\(animation-timeline/.test(c))),
  );
  assert.deepEqual(bad.map((d) => `${d.ctx.at(-1)} { ${d.decl} }`), []);
});
