import test from 'node:test';
import assert from 'node:assert/strict';
import { createMeta, errorKey, GRAPH, MetaError } from '../supabase/functions/_shared/meta.ts';
import { advance, MAX_ATTEMPTS } from '../supabase/functions/_shared/advance.ts';
import { captionError, errorText, fitForFeed, hashtags, suggestedCaption } from '../src/lib/instagram.ts';

/** Meta falsa: grava as chamadas; `status` e `publish` seguem o roteiro. */
function world({ status = 'FINISHED', publish = 'm1', link = 'https://www.instagram.com/p/x/', child, photo } = {}) {
  const calls = [], saves = [];
  let n = 0, expired = 0;
  const give = (v) => (v instanceof Error ? Promise.reject(v) : Promise.resolve(v));
  const statuses = Array.isArray(status) ? [...status] : null;
  const meta = {
    photo: (url) => { calls.push('photo ' + url); return give(photo ?? 'c' + ++n); },
    reel: (url) => { calls.push('reel ' + url); return give('c' + ++n); },
    child: (m) => { calls.push('child ' + m.url); return give(child?.(m) ?? 'c' + ++n); },
    carousel: (ids) => { calls.push('carousel ' + ids.join('+')); return give('pai'); },
    status: (id) => { calls.push('status ' + id); return give(statuses ? statuses.shift() : status); },
    publish: (id) => { calls.push('publish ' + id); return give(publish); },
    permalink: () => give(link),
  };
  return {
    calls, saves,
    expired: () => expired,
    deps: { meta, url: async (i) => `u${i.sort}`, save: async (p) => { saves.push(p); return true; }, expire: async () => { expired++; } },
  };
}
const post = (o = {}) => ({ kind: 'photo', caption: 'gol', status: 'queued', containerId: null, attempts: 1, ...o });
const item = (sort, o = {}) => ({ sort, mediaId: 'x' + sort, kind: 'photo', containerId: null, ...o });
const published = (w) => w.saves.filter((s) => s.status === 'published');

test('foto: cria o contêiner e passa a processando', async () => {
  const w = world();
  await advance(post(), [item(1)], w.deps);
  assert.deepEqual(w.calls, ['photo u1']);
  assert.deepEqual(w.saves, [{ status: 'processing', container_id: 'c1' }]);
});

test('vídeo sozinho sai como Reels; item apagado falha', async () => {
  const w = world();
  await advance(post({ kind: 'reel' }), [item(1, { kind: 'video' })], w.deps);
  assert.deepEqual(w.calls, ['reel u1']);
  const gone = world();
  await advance(post(), [item(1, { mediaId: null })], gone.deps);
  assert.deepEqual(gone.saves, [{ status: 'failed', error: 'midia' }]);
});

test('processando: marca publishing antes de publicar e grava o link', async () => {
  const w = world();
  await advance(post({ status: 'processing', containerId: 'c1' }), [], w.deps);
  assert.deepEqual(w.saves[0], { status: 'publishing', hold: true });
  assert.deepEqual(w.saves[1], { status: 'published', ig_media_id: 'm1', permalink: 'https://www.instagram.com/p/x/' });
});

test('link estranho não é gravado', async () => {
  const w = world({ link: 'javascript:alert(1)' });
  await advance(post({ status: 'processing', containerId: 'c1' }), [], w.deps);
  assert.deepEqual(published(w), [{ status: 'published', ig_media_id: 'm1' }]);
});

test('ainda processando espera; erro da Meta falha', async () => {
  const wait = world({ status: 'IN_PROGRESS' });
  await advance(post({ status: 'processing', containerId: 'c1' }), [], wait.deps);
  assert.deepEqual(wait.saves, [{}]);
  for (const status of ['ERROR', 'EXPIRED']) {
    const w = world({ status });
    await advance(post({ status: 'processing', containerId: 'c1' }), [], w.deps);
    assert.deepEqual(w.saves, [{ status: 'failed', error: 'midia' }]);
  }
});

test('queda depois de publicar não publica em dobro', async () => {
  const w = world({ status: 'PUBLISHED' });
  await advance(post({ status: 'publishing', containerId: 'c1' }), [], w.deps);
  assert.deepEqual(w.calls, ['status c1']);
  assert.deepEqual(w.saves, [{ status: 'published' }]);
});

test('publicar sem resposta segura a vez e não falha', async () => {
  const w = world({ publish: new MetaError('tente-de-novo') });
  await advance(post({ status: 'processing', containerId: 'c1' }), [], w.deps);
  assert.deepEqual(w.saves.at(-1), { hold: true });
  assert.equal(w.saves.some((s) => s.status === 'failed'), false);
});

test('recusa ao publicar só falha se a Meta confirmar que não saiu', async () => {
  const no = world({ publish: new MetaError('limite') });
  await advance(post({ status: 'processing', containerId: 'c1' }), [], no.deps);
  assert.deepEqual(no.saves.at(-1), { status: 'failed', error: 'limite' });
  const yes = world({ publish: new MetaError('limite'), status: ['FINISHED', 'PUBLISHED'] });
  await advance(post({ status: 'processing', containerId: 'c1' }), [], yes.deps);
  assert.deepEqual(yes.saves.at(-1), { status: 'published' });
});

test('muitas tentativas sem sair: desiste', async () => {
  const w = world();
  await advance(post({ status: 'publishing', containerId: 'c1', attempts: MAX_ATTEMPTS + 1 }), [], w.deps);
  assert.deepEqual(w.saves, [{ status: 'failed', error: 'tente-de-novo' }]);
});

test('token recusado pede para reconectar, em qualquer passo', async () => {
  for (const args of [{ photo: new MetaError('reconectar') }, { status: new MetaError('reconectar') }, { publish: new MetaError('reconectar') }]) {
    const w = world(args);
    await advance(post(args.photo ? {} : { status: 'processing', containerId: 'c1' }), [item(1)], w.deps);
    assert.equal(w.expired(), 1);
  }
});

test('carrossel: filhos, espera, depois o pai na ordem', async () => {
  const w = world();
  await advance(post({ kind: 'carousel' }), [item(2), item(1)], w.deps);
  assert.deepEqual(w.calls, ['child u1', 'child u2']);
  assert.deepEqual(w.saves, [{ items: [{ sort: 1, container_id: 'c1' }, { sort: 2, container_id: 'c2' }], hold: true }, {}]);
  const ready = world();
  await advance(post({ kind: 'carousel' }), [item(1, { containerId: 'c1' }), item(2, { containerId: 'c2' })], ready.deps);
  assert.equal(ready.calls.at(-1), 'carousel c1+c2');
  assert.deepEqual(ready.saves, [{ status: 'processing', container_id: 'pai' }]);
});

test('carrossel: o que já foi criado fica gravado se um item falhar', async () => {
  const w = world({ child: (m) => (m.url === 'u2' ? new MetaError('midia') : undefined) });
  await advance(post({ kind: 'carousel' }), [item(1), item(2)], w.deps);
  assert.deepEqual(w.saves, [{ items: [{ sort: 1, container_id: 'c1' }], hold: true }, { status: 'failed', error: 'midia' }]);
});

test('falha passageira fica para depois; erro que não é da Meta solta a vez e sobe', async () => {
  const w = world({ photo: new MetaError('tente-de-novo') });
  await advance(post(), [item(1)], w.deps);
  assert.deepEqual(w.saves, [{}]);
  const broken = world();
  broken.deps.url = async () => { throw new Error('storage'); };
  await assert.rejects(advance(post(), [item(1)], broken.deps), /storage/);
  assert.deepEqual(broken.saves, [{}]);
});

test('publicada ou falha: nada', async () => {
  for (const status of ['published', 'failed']) {
    const w = world();
    await advance(post({ status }), [], w.deps);
    assert.deepEqual([w.calls, w.saves], [[], []]);
  }
});

test('chaves de erro', () => {
  assert.equal(errorKey(190), 'reconectar');
  assert.equal(errorKey(9, 2207042), 'limite');
  assert.equal(errorKey(36003, 2207009), 'proporcao');
  assert.equal(errorKey(9004, 2207052), 'midia');
  assert.equal(errorKey(200), 'permissao');
  assert.equal(errorKey(1), 'tente-de-novo');
  assert.match(errorText('qualquer'), /Tente de novo/);
});

test('cliente da Meta: endereço, corpo e erro sem o token', async () => {
  const seen = [];
  const answer = (body, ok = true) => async (url, init) => { seen.push([url, init]); return { ok, json: async () => body }; };
  const meta = createMeta(answer({ id: '9' }), 'SEGREDO', '17');
  assert.equal(await meta.photo('https://x/a.jpg', 'oi'), '9');
  assert.equal(seen[0][0], `${GRAPH}/17/media`);
  assert.equal(seen[0][1].body.get('image_url'), 'https://x/a.jpg');
  assert.equal(seen[0][1].body.get('access_token'), 'SEGREDO');
  for (const fetcher of [answer({ error: { code: 190 } }, false), async (url) => { throw new Error('falhou em ' + url); }, answer({}, true)]) {
    const e = await createMeta(fetcher, 'SEGREDO', '17').publish('c').catch((x) => x);
    assert.ok(e instanceof MetaError);
    assert.doesNotMatch(String(e.message) + e.stack, /SEGREDO/);
  }
});

test('legenda', () => {
  assert.equal(suggestedCaption('Furia', { day: '12/12', place: 'Arena' }), 'Furia · 12/12, Arena');
  assert.equal(suggestedCaption('Furia', null), 'Furia');
  assert.equal(hashtags('#pelada #várzea # solto'), 2);
  assert.equal(captionError('ok'), null);
  assert.match(captionError('#a '.repeat(31)), /30 hashtags/);
  assert.match(captionError('x'.repeat(2201)), /2200/);
});

test('foto cabe no feed sem cortar', () => {
  assert.equal(fitForFeed(1920, 1440), null);
  assert.equal(fitForFeed(1440, 1800), null);
  const tall = fitForFeed(1440, 1920);
  assert.deepEqual(tall, { width: 1536, height: 1920, x: 48, y: 0 });
  for (const [w, h] of [[1920, 800], [1000, 3000], [333, 101], [1920, 1005]]) {
    const f = fitForFeed(w, h);
    if (!f) continue;
    assert.ok(f.width >= w && f.height >= h && f.width / f.height >= 0.8 - 1e-9 && f.width / f.height <= 1.91 + 1e-9, `${w}x${h} -> ${f.width}x${f.height}`);
  }
  const follow = fitForFeed(1920, 1440, 1);
  assert.equal(follow.width, follow.height);
});

// ───────── Conexão e passo de uma publicação (com respostas falsas) ─────────
import { authorizeUrl, connectAccount } from '../supabase/functions/_shared/connect.ts';
import { runPost } from '../supabase/functions/_shared/run.ts';
import { fitPlan } from '../src/lib/instagram.ts';

const CFG = { appId: '1', secret: 's', configId: '9', redirect: 'https://x/instagram/retorno' };
const reply = (body, ok = true) => ({ ok, json: async () => body });
const metaFake = ({ scopes = ['instagram_basic', 'instagram_content_publish'], accounts = [{ id: '77', username: 'time' }], expires = 0 } = {}) =>
  async (url) => {
    const { pathname } = new URL(url);
    if (pathname.endsWith('/oauth/access_token')) return reply({ access_token: 'TOKEN' });
    if (pathname.endsWith('/debug_token')) return reply({ data: { is_valid: true, scopes, expires_at: expires } });
    return reply({ data: accounts });
  };

test('endereço da Meta leva config_id e estado, sem scope', () => {
  const url = new URL(authorizeUrl(CFG, 'abc'));
  assert.equal(url.origin + url.pathname, 'https://www.facebook.com/v26.0/dialog/oauth');
  assert.equal(url.searchParams.get('config_id'), '9');
  assert.equal(url.searchParams.get('state'), 'abc');
  assert.equal(url.searchParams.has('scope'), false);
});

test('conectar: uma conta, permissão dada, sem prazo', async () => {
  assert.deepEqual(await connectAccount(metaFake(), CFG, 'c'), { ok: true, igUserId: '77', username: 'time', token: 'TOKEN', expiresAt: null });
});

test('conectar recusa sem permissão, sem conta, com duas e com erro', async () => {
  const key = async (fake) => (await connectAccount(fake, CFG, 'c')).key;
  assert.equal(await key(metaFake({ scopes: ['instagram_basic'] })), 'permissao');
  assert.equal(await key(metaFake({ accounts: [] })), 'sem-conta');
  assert.equal(await key(metaFake({ accounts: [{ id: '1', username: 'a' }, { id: '2', username: 'b' }] })), 'varias-contas');
  assert.equal(await key(async () => reply({ error: {} }, false)), 'tente-de-novo');
  assert.equal(await key(async () => { throw new Error('rede'); }), 'tente-de-novo');
});

const dbFake = (token, calls) => ({
  rpc: async (name, args) => { calls.push([name, args]); return { data: name === 'ig_token' ? token : true, error: null }; },
  from: (table) => ({
    select: () => ({
      eq: () => table === 'team_instagram'
        ? { maybeSingle: async () => ({ data: { ig_user_id: '77' }, error: null }) }
        : { order: async () => ({ data: [{ sort: 0, media_id: 'm', container_id: null, team_media: { kind: 'photo', ext: 'jpg', ig_bytes: 10 } }], error: null }) },
    }),
  }),
  storage: { from: () => ({ createSignedUrl: async (path) => { calls.push(['sign', path]); return { data: { signedUrl: 'https://s/x' }, error: null }; } }) },
});
const ROW = { id: 'p', team_id: 't', kind: 'photo', caption: '', status: 'queued', container_id: null, attempts: 1 };

test('passo: assina o ig.jpg quando existe', async () => {
  const calls = [];
  await runPost(dbFake('TOKEN', calls), ROW, async () => reply({ id: 'c1' }));
  assert.deepEqual(calls.find((c) => c[0] === 'sign'), ['sign', 't/m/ig.jpg']);
  assert.ok(calls.some((c) => c[0] === 'ig_step'));
});

test('passo sem token marca a conta como vencida e não chama a Meta', async () => {
  const calls = [];
  await runPost(dbFake(null, calls), ROW, async () => assert.fail('não era para chamar'));
  assert.ok(calls.some((c) => c[0] === 'ig_expire_account'));
});

test('faixas seguem a primeira foto e refazem um ig.jpg velho', () => {
  const photo = (id, width, height, hasFit = false) => ({ id, kind: 'photo', width, height, hasFit });
  assert.deepEqual(fitPlan([photo('a', 1000, 1000)]), []);
  assert.deepEqual(fitPlan([photo('a', 1000, 1000, true)]), [{ id: 'a', fit: { width: 1000, height: 1000, x: 0, y: 0 } }]);
  assert.deepEqual(fitPlan([photo('a', 1000, 1000), photo('b', 900, 1600)]), [{ id: 'b', fit: { width: 1600, height: 1600, x: 350, y: 0 } }]);
});
