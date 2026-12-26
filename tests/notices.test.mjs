import test from 'node:test';
import assert from 'node:assert/strict';
import { byNotice, noticeDone, noticeMessage } from '../supabase/functions/_shared/notices.ts';

// 2027-01-02 23:00Z = sábado 20h em Brasília
const base = { id: 1, team_id: 't', team_name: 'Laje FC', starts_at: '2027-01-02T23:00:00Z', place: 'Quadra 3', waiting: 0, late_until: null };
const now = new Date('2027-01-02T20:00:00Z');

test('textos dos avisos levam ao jogo certo', () => {
  const a = noticeMessage({ ...base, kind: 'lembrete24' }, now);
  assert.deepEqual(a, { title: 'Laje FC: você vai no jogo?', body: 'sábado, 02/01, 20h · Quadra 3. Falta a sua resposta.', url: '/times/t/jogo' });
  assert.equal(noticeMessage({ ...base, kind: 'vaga' }, now).body, 'Você está dentro. sábado, 02/01, 20h · Quadra 3.');
  assert.match(noticeMessage({ ...base, kind: 'grupo' }, now).title, /mande a lista no grupo/);
});

test('3 h antes: consequência concreta', () => {
  const n = { ...base, kind: 'lembrete3', waiting: 2, late_until: '2027-01-02T21:00:00Z' };
  assert.equal(noticeMessage(n, now).body, 'Você está dentro. Se não puder, avise até as 18h: 2 pessoas estão na espera.');
  assert.equal(noticeMessage({ ...n, waiting: 1, late_until: null }, now).body, 'Você está dentro. Se não puder, avise agora no app: 1 pessoa está na espera.');
  assert.equal(noticeMessage({ ...n, waiting: 0, late_until: '2027-01-02T19:30:00Z' }, now).body, 'Você está dentro. Se não puder, avise agora no app.');
});

test('uma entrada por aviso e quando dar por entregue', () => {
  const rows = [{ ...base, kind: 'vaga', endpoint: 'a' }, { ...base, kind: 'vaga', endpoint: 'b' }, { ...base, id: 2, kind: 'vaga', endpoint: null }];
  assert.deepEqual(byNotice(rows).map((e) => [e.notice.id, e.devices.length]), [[1, 2], [2, 0]]);
  assert.equal(noticeDone(0, 0, 0), true);
  assert.equal(noticeDone(2, 1, 0), true);
  assert.equal(noticeDone(2, 0, 2), true);
  assert.equal(noticeDone(2, 0, 1), false);
});
