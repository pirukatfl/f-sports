import assert from 'node:assert/strict';
import { read, fresh, client, as, asAnon, root, sqlstate } from './lib.mjs';
import { fileURLToPath } from 'node:url';

const U = (n) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const T = '10000000-0000-4000-8000-000000000001', T2 = '10000000-0000-4000-8000-000000000002';
const [OWNER, MEMBER, , MANAGER, OUTSIDER, BLOCKED, ADMIN] = [1, 2, 3, 4, 5, 6, 20].map(U);
let n = 0;
const ok = (cond, msg) => { n++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { n++; assert.equal(a, b, msg); };

const c = await fresh('instagram');
for (let i = 1; i <= 20; i++) await c.query('insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,$3)', [U(i), `u${i}@x.test`, { name: `Pessoa ${i}` }]);
await c.query('insert into public.admins (user_id) values ($1)', [ADMIN]);
await as(c, OWNER); await c.query("insert into public.teams (id,name,owner_id,sport) values ($1,'Time A',$2,'futsal')", [T, OWNER]);
await as(c, OUTSIDER); await c.query("insert into public.teams (id,name,owner_id,sport) values ($1,'Time B',$2,'futsal')", [T2, OUTSIDER]);
await root(c);
for (const u of [MEMBER, MANAGER, BLOCKED]) await c.query('insert into public.team_members (team_id,user_id) values ($1,$2)', [T, u]);
await c.query("update public.team_members set role='manager' where team_id=$1 and user_id=$2", [T, MANAGER]);
await c.query('insert into public.blocked_users (user_id) values ($1)', [BLOCKED]);

const rows = async (sql, args) => (await c.query(sql, args)).rows;
const one = async (sql, args) => (await rows(sql, args))[0];
const count = async (table, where = 'true', args = []) => Number((await one(`select count(*) n from ${table} where ${where}`, args)).n);
const rpc = (sql, args) => c.query(`select ${sql}`, args);
const service = async () => { await c.query('reset role'); await c.query('set role service_role'); };

const media = async (team, user, { kind = 'photo', seconds = null } = {}) => {
  await root(c);
  return (await one(`insert into public.team_media (team_id,kind,ext,status,bytes,width,height,seconds,created_by)
    values ($1,$2,$3,'ready',1000,100,100,$4,$5) returning id`, [team, kind, kind === 'photo' ? 'jpg' : 'mp4', seconds, user])).id;
};
const P1 = await media(T, MEMBER), P2 = await media(T, MEMBER), P3 = await media(T, MEMBER);
const V = await media(T, MEMBER, { kind: 'video', seconds: 10 }), SHORT = await media(T, MEMBER, { kind: 'video', seconds: 2 });
const FOREIGN = await media(T2, OUTSIDER);
const post = (items, caption = 'gol', consent = true, team = T) =>
  rpc('public.create_instagram_post($1,$2,$3,$4) id', [team, items, caption, consent]).then((r) => r.rows[0].id);

// Liberação e conexão
await as(c, OWNER); eq((await one('select public.can_connect_instagram($1) v', [T])).v, false, 'fechado por padrão');
eq(await sqlstate(rpc('public.admin_set_instagram($1,true)', [T])), '42501');
eq(await sqlstate(rpc('public.admin_set_instagram_open(true)')), '42501');
await as(c, ADMIN); await rpc('public.admin_set_instagram($1,true)', [T]);
await as(c, OWNER); eq((await one('select public.can_connect_instagram($1) v', [T])).v, true);
for (const u of [MANAGER, MEMBER, OUTSIDER, BLOCKED]) { await as(c, u); eq((await one('select public.can_connect_instagram($1) v', [T])).v, false, u); }
await as(c, ADMIN); await rpc('public.admin_set_instagram_open(true)');
await as(c, OUTSIDER); eq((await one('select public.can_connect_instagram($1) v', [T2])).v, true, 'liberação geral');

// As funções ig_* são só do service_role
const internal = [
  ['public.ig_start_state($1,$2,$3)', [T, OWNER, 'h'.repeat(64)]], ['public.ig_take_state($1)', ['h'.repeat(64)]],
  ['public.ig_save_account($1,$2,$3,$4,$5,null)', [T, OWNER, '1', 'time', 'tok']], ['public.ig_token($1)', [T]],
  ['public.ig_expire_account($1)', [T]], ['public.ig_claim($1)', [P1]], ['public.ig_claim_due(1)', []], ['public.ig_step($1,$2)', [P1, {}]],
];
for (const who of [() => as(c, OWNER), () => as(c, ADMIN), () => asAnon(c)]) {
  await who();
  for (const [sql, args] of internal) eq(await sqlstate(rpc(sql, args)), '42501', sql);
  eq(await sqlstate(rows('select * from private.instagram_tokens')), '42501');
  eq(await sqlstate(rows('select * from vault.decrypted_secrets')), '42501');
}

// Estado do login: uso único e com validade
await service();
await rpc('public.ig_start_state($1,$2,$3)', [T, OWNER, 'a'.repeat(64)]);
eq((await rows('select * from public.ig_take_state($1)', ['a'.repeat(64)])).length, 1);
eq((await rows('select * from public.ig_take_state($1)', ['a'.repeat(64)])).length, 0, 'usado');
await rpc('public.ig_start_state($1,$2,$3)', [T, OWNER, 'b'.repeat(64)]);
await root(c); await c.query("update private.instagram_states set expires_at = now() - interval '1 minute'");
await service(); eq((await rows('select * from public.ig_take_state($1)', ['b'.repeat(64)])).length, 0, 'vencido');

// Publicar sem conta
await as(c, OWNER); eq(await sqlstate(post([P1])), 'PT412');
await service();
eq(await sqlstate(rpc('public.ig_save_account($1,$2,$3,$4,$5,null)', [T, MANAGER, '1', 'x', 'tok'])), '42501', 'só o dono');
eq(await sqlstate(rpc('public.ig_save_account($1,$2,$3,$4,$5,null)', [T, OWNER, '1', 'x', ''])), '22023');
const connect = async (token = 'segredo-1') => { await service(); await rpc('public.ig_save_account($1,$2,$3,$4,$5,null)', [T, OWNER, '17', 'timea', token]); };
await connect(); await connect('segredo-2');
eq((await one('select public.ig_token($1) v', [T])).v, 'segredo-2');
await root(c); eq(await count('vault.secrets'), 1, 'reconectar não deixa segredo antigo');
await as(c, MEMBER); eq((await one('select username from public.team_instagram where team_id=$1', [T])).username, 'timea');
await as(c, OUTSIDER); eq(await count('public.team_instagram', 'team_id=$1', [T]), 0);

// Criar publicação
for (const u of [MEMBER, OUTSIDER, BLOCKED]) { await as(c, u); eq(await sqlstate(post([P1])), '42501', u); }
await asAnon(c); eq(await sqlstate(post([P1])), '42501');
await as(c, MANAGER);
for (const [items, cap, consent] of [[[], 'a', true], [[P1, P1], 'a', true], [[FOREIGN], 'a', true], [[SHORT], 'a', true], [[P1], 'a', false],
  [[P1], 'x'.repeat(2201), true], [[P1], '#a '.repeat(31), true], [Array(11).fill(P1), 'a', true]]) {
  eq(await sqlstate(post(items, cap, consent)), '22023', `${items.length} ${cap.slice(0, 5)} ${consent}`);
}
const reel = await post([V]);
const car = await post([P1, P2], '#a '.repeat(30));
const photo = await post([P3]);
const kinds = Object.fromEntries((await rows('select id, kind from public.instagram_posts')).map((r) => [r.id, r.kind]));
eq(kinds[reel], 'reel'); eq(kinds[car], 'carousel'); eq(kinds[photo], 'photo');
eq(await sqlstate(post([P1])), 'PT409', 'item já em andamento');
eq(await sqlstate(rpc('public.delete_team_media($1)', [P1])), 'PT409', 'não apaga o que está indo');
await as(c, MEMBER); eq(await count('public.instagram_posts'), 0, 'jogador só vê o publicado'); eq(await count('public.instagram_post_items'), 0);
eq(await sqlstate(c.query('delete from public.instagram_posts')), '42501');

// Um trabalhador por vez, inclusive em duas conexões
await service();
const d = await client('instagram'); await d.query('set role service_role');
await c.query('begin');
eq((await rows('select * from public.ig_claim($1)', [photo])).length, 1);
const other = d.query('select * from public.ig_claim($1)', [photo]);
await c.query('commit');
eq((await other).rows.length, 0, 'a segunda conexão não pega');
eq((await rows('select * from public.ig_claim_due(10)')).length, 2, 'só as livres');
await d.end();

// Passos
const step = async (id, patch) => (await one('select public.ig_step($1,$2) v', [id, JSON.stringify(patch)])).v;
eq(await step(car, { items: [{ sort: 1, container_id: 'c1' }, { sort: 2, container_id: 'c2' }] }), true);
await root(c); eq(await count('public.instagram_post_items', 'post_id=$1 and container_id is not null', [car]), 2);
await service();
eq(await sqlstate(rpc('public.ig_step($1,$2)', [photo, '{"status":"queued"}'])), '22023');
await step(photo, { status: 'processing', container_id: 'p1' });
eq((await rows('select * from public.ig_claim($1)', [photo])).length, 1, 'ig_step solta a vez');
await step(photo, { status: 'publishing', hold: true });
eq((await rows('select * from public.ig_claim($1)', [photo])).length, 0, 'hold segura a vez');
await step(photo, { status: 'published', ig_media_id: '99', permalink: 'https://www.instagram.com/p/abc/' });
eq(await step(photo, { status: 'failed', error: 'x' }), false, 'publicada não muda');
eq(await sqlstate(rpc('public.ig_step($1,$2)', [car, '{"permalink":"javascript:alert(1)"}'])), '23514');
await as(c, MEMBER); eq(await count('public.instagram_posts'), 1); eq(await count('public.instagram_post_items'), 1);

// Parada: falha antes de publicar; em publishing não
await service(); await step(car, { status: 'publishing' });
await root(c); await c.query("update public.instagram_posts set queued_at = now() - interval '2 hours', claimed_until = null");
await service(); eq((await rows('select * from public.ig_claim($1)', [reel])).length, 0);
eq((await rows('select * from public.ig_claim($1)', [car])).length, 1, 'publishing continua aberto');
await root(c); eq((await one('select status, error from public.instagram_posts where id=$1', [reel])).error, 'tempo');
await service(); await step(car, { status: 'failed', error: 'midia' });

// Tentar de novo
await as(c, MEMBER); eq(await sqlstate(rpc('public.retry_instagram_post($1)', [car])), '42501');
await as(c, MANAGER);
eq(await sqlstate(rpc('public.retry_instagram_post($1)', [photo])), '22023', 'publicada não repete');
await rpc('public.retry_instagram_post($1)', [car]);
const again = await one('select status, error, attempts, container_id from public.instagram_posts where id=$1', [car]);
eq(again.status, 'queued'); eq(again.error, null); eq(again.attempts, 0);
eq(await count('public.instagram_post_items', 'post_id=$1 and container_id is null', [car]), 2);
await rpc('public.delete_team_media($1)', [V]);
eq(await sqlstate(rpc('public.retry_instagram_post($1)', [reel])), '22023', 'item apagado não volta');

// Foto ajustada (ig.jpg)
const path = `${T}/${P3}/ig.jpg`;
const upload = () => c.query("insert into storage.objects (bucket_id,name,metadata) values ('team-media',$1,$2)", [path, { size: 500 }]);
for (const u of [MEMBER, OUTSIDER, BLOCKED]) { await as(c, u); eq(await sqlstate(upload()), '42501', u); eq(await sqlstate(rpc('public.set_instagram_image($1)', [P3])), '42501'); }
await as(c, MANAGER);
eq(await sqlstate(rpc('public.set_instagram_image($1)', [P3])), 'PT409', 'sem arquivo');
await upload(); await rpc('public.set_instagram_image($1)', [P3]); await rpc('public.set_instagram_image($1)', [P3]);
eq(Number((await one('select bytes from public.team_media where id=$1', [P3])).bytes), 1500, 'conta uma vez só');
await rpc('public.delete_team_media($1)', [P3]);
await root(c); eq(await count('public.media_trash', 'path=$1', [path]), 1, 'ig.jpg vai para o lixo');

// Token recusado, desconectar, apagar o time: nenhum segredo sobra
await service(); await rpc('public.ig_expire_account($1)', [T]);
eq((await one('select public.ig_token($1) v', [T])).v, null);
await root(c); eq(await count('vault.secrets'), 0); eq((await one('select status from public.team_instagram where team_id=$1', [T])).status, 'expired');
eq((await one('select error from public.instagram_posts where id=$1', [car])).error, 'reconectar');
await connect();
for (const u of [MANAGER, MEMBER, OUTSIDER, BLOCKED]) { await as(c, u); eq(await sqlstate(rpc('public.disconnect_instagram($1)', [T])), '42501', u); }
await as(c, OWNER); await rpc('public.retry_instagram_post($1)', [car]); await rpc('public.disconnect_instagram($1)', [T]);
await root(c); eq(await count('vault.secrets'), 0);
eq((await one('select error from public.instagram_posts where id=$1', [car])).error, 'desconectado');
await connect();
await root(c); await c.query('delete from public.teams where id=$1', [T]);
eq(await count('vault.secrets'), 0, 'apagar o time apaga o segredo'); eq(await count('public.instagram_posts'), 0);

const verify = await rows(read(fileURLToPath(new URL('../11-verify.sql', import.meta.url))));
eq(verify.map((r) => r.resultado).join('; '), 'TUDO CERTO');
ok(true);
console.log(`ok: ${n} conferências`);
await c.end();
