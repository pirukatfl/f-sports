import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  billingLine,
  checkBilling,
  formatMoney,
  gameRows,
  monthState,
  monthStart,
  moneyField,
  owingCount,
  owingText,
  parseMoney,
  payError,
  paysMonthly,
  paysPerGame,
  planOf,
} from '../src/lib/payments.ts';

const form = (o) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

test('parseMoney aceita vírgula, ponto, milhar e vazio', () => {
  assert.equal(parseMoney('12,50', 1_000_000), 1250);
  assert.equal(parseMoney('12.5', 1_000_000), 1250);
  assert.equal(parseMoney('15', 1_000_000), 1500);
  assert.equal(parseMoney('R$ 1.200', 1_000_000), 120000);
  assert.equal(parseMoney('1.200,50', 10_000_000), 120050);
  assert.equal(parseMoney('', 1_000_000), 0);
  assert.equal(parseMoney('abc', 1_000_000), null);
  assert.equal(parseMoney('-5', 1_000_000), null);
  assert.equal(parseMoney('20000', 1_000_000), null);
  assert.equal(parseMoney(null, 1_000_000), null);
});

test('formatMoney e moneyField', () => {
  assert.equal(formatMoney(1250), 'R$ 12,50');
  assert.equal(formatMoney(5), 'R$ 0,05');
  assert.equal(formatMoney(120000), 'R$ 1.200,00');
  assert.equal(moneyField(0), '');
  assert.equal(moneyField(1250), '12,50');
});

test('checkBilling: por jogo, mensal e desligado', () => {
  assert.deepEqual(checkBilling(form({ mode: 'game', game: '15' })), { ok: true, value: { mode: 'game', dueDay: null, gameCents: 1500, monthCents: 0 } });
  assert.deepEqual(checkBilling(form({ mode: 'monthly', due: '10', month: '80', game: '20' })), {
    ok: true,
    value: { mode: 'monthly', dueDay: 10, gameCents: 2000, monthCents: 8000 },
  });
  assert.equal(checkBilling(form({ mode: 'off' })).value.mode, 'off');
  assert.equal(checkBilling(form({ mode: 'monthly', due: '10', month: '80', game: '' })).ok, false);
  assert.equal(checkBilling(form({ mode: 'game', game: '' })).ok, false);
  assert.equal(checkBilling(form({ mode: 'monthly', due: '31', month: '80', game: '20' })).ok, false);
  assert.equal(checkBilling(form({ mode: 'monthly', due: '0', month: '80', game: '20' })).ok, false);
  assert.equal(checkBilling(form({ mode: 'monthly', due: 'x', month: '80', game: '20' })).ok, false);
  assert.equal(checkBilling(form({ mode: 'game', game: 'xx' })).ok, false);
  assert.equal(checkBilling(form({ mode: 'outro' })).ok, false);
  assert.equal(checkBilling({}).ok, false);
});

test('quem paga por jogo e quem paga o mês', () => {
  assert.equal(planOf(undefined), 'monthly');
  assert.equal(planOf('game'), 'game');
  assert.equal(paysPerGame('game', 'monthly'), true);
  assert.equal(paysPerGame('monthly', 'monthly'), false);
  assert.equal(paysPerGame('monthly', 'game'), true);
  assert.equal(paysMonthly('monthly', 'monthly'), true);
  assert.equal(paysMonthly('monthly', 'game'), false);
  assert.equal(paysMonthly('game', 'monthly'), false);
});

test('monthState: pago, atrasado depois do dia limite, aberto até ele', () => {
  assert.equal(monthState(true, 10, '2026-12-20'), 'paid');
  assert.equal(monthState(false, 10, '2026-12-20'), 'late');
  assert.equal(monthState(false, 10, '2026-12-10'), 'open');
  assert.equal(monthState(false, null, '2026-12-28'), 'open');
  assert.equal(monthStart('2026-12-20'), '2026-12-01');
});

test('gameRows: só quem deve ou já pagou entra, quem falta pagar primeiro', () => {
  const members = [
    { id: 'a', name: 'Ana', avatar: null, plan: 'game' },
    { id: 'b', name: 'Bia', avatar: null, plan: 'monthly' },
    { id: 'c', name: 'Caio', avatar: null, plan: 'game' },
  ];
  const rows = [
    { user_id: 'a', played: true, paid: true },
    { user_id: 'b', played: true, paid: false },
    { user_id: 'c', played: true, paid: false },
    { user_id: 'x', played: true, paid: false },
  ];
  const monthly = gameRows('monthly', members, rows);
  assert.deepEqual(monthly.map((r) => [r.id, r.paid, r.owes]), [['c', false, true], ['a', true, true]]);
  assert.equal(owingCount(monthly), 1);
  const perGame = gameRows('game', members, rows);
  assert.deepEqual(perGame.map((r) => r.id), ['b', 'c', 'a']);
  assert.equal(owingCount(perGame), 2);
  // Pagou e não jogou (ou mudou de plano): continua na lista, sem dever.
  const paidOnly = gameRows('monthly', members, [{ user_id: 'b', played: false, paid: true }]);
  assert.deepEqual(paidOnly.map((r) => [r.id, r.owes]), [['b', false]]);
});

test('textos fixos', () => {
  assert.equal(billingLine({ mode: 'game', dueDay: null, gameCents: 1500, monthCents: 0 }), 'Por jogo · R$ 15,00');
  assert.equal(
    billingLine({ mode: 'monthly', dueDay: 10, gameCents: 2000, monthCents: 8000 }),
    'Mensal · vence dia 10 · R$ 80,00 · jogo avulso: R$ 20,00',
  );
  assert.equal(owingText(0), 'Todos pagaram');
  assert.equal(owingText(1), 'falta 1 pagar');
  assert.equal(owingText(3), 'faltam 3 pagar');
  assert.equal(payError('42501').includes('administradores'), true);
  assert.equal(payError('__proto__'), payError(undefined));
});

test('a migration cobre RLS, conta bloqueada e revoga o execute', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261229000000_pagamentos.sql', import.meta.url), 'utf8');
  for (const t of ['team_billing', 'team_member_billing', 'monthly_payments', 'game_payments']) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
    assert.match(sql, new RegExp(`create policy "conta bloqueada" on public\\.${t} as restrictive`));
  }
  const fns = [...sql.matchAll(/create function public\.(\w+)/g)].map((m) => m[1]);
  assert.equal(fns.length, 5);
  for (const f of fns) assert.match(sql, new RegExp(`revoke execute on function public\\.${f}\\(`));
  assert.doesNotMatch(sql, /auth\.uid\(\)/);
});

test('a correção das policies não usa active_uid() (sem execute para authenticated)', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261229100000_pagamentos_policies.sql', import.meta.url), 'utf8');
  assert.equal([...sql.matchAll(/create policy/g)].length, 3);
  assert.doesNotMatch(sql.replace(/--.*$/gm, ''), /active_uid/);
});

test('monthSummary e lateReminder', async () => {
  const { monthSummary, lateReminder } = await import('../src/lib/payments.ts');
  assert.match(monthSummary(2, 6, 8000), /Recebido R\$\s?160,00 de R\$\s?480,00 · faltam 4 pagar/);
  assert.equal(lateReminder('Laje FC', ['Ana', 'Beto'], 'dezembro de 2026'), '@todos\nLaje FC: mensalidade de dezembro de 2026 em atraso:\nAna\nBeto\nQuem puder acertar, valeu!');
});

test('parsePix: vazio apaga, 3 a 140 caracteres vale', async () => {
  const { parsePix } = await import('../src/lib/payments.ts');
  assert.equal(parsePix('  '), null);
  assert.equal(parsePix(' 11999998888 '), '11999998888');
  assert.equal(parsePix('ab'), undefined);
  assert.equal(parsePix('x'.repeat(141)), undefined);
  assert.equal(parsePix(5), undefined);
});
