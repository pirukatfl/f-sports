import assert from 'node:assert/strict';
import { read, fresh, client, as, asAnon, root, sqlstate } from './lib.mjs';
import { fileURLToPath } from 'node:url';

const U = (n) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const T = '10000000-0000-4000-8000-000000000001', T2 = '10000000-0000-4000-8000-000000000002';
const [OWNER, MEMBER, OTHER, MANAGER, OUTSIDER, BLOCKED, ADMIN] = [1, 2, 3, 4, 5, 6, 20].map(U);
const MB = 1048576;
let n = 0;
const ok = (cond, msg) => { n++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { n++; assert.equal(a, b, msg); };

const c = await fresh('midia');
for (let i = 1; i <= 20; i++) await c.query('insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,$3)', [U(i), `u${i}@x.test`, { name: `Pessoa ${i}` }]);
await c.query('insert into public.admins (user_id) values ($1)', [ADMIN]);
await as(c, OWNER); await c.query("insert into public.teams (id,name,owner_id,sport) values ($1,'Time A',$2,'futsal')", [T, OWNER]);
await as(c, OUTSIDER); await c.query("insert into public.teams (id,name,owner_id,sport) values ($1,'Time B',$2,'futsal')", [T2, OUTSIDER]);
await root(c);
for (const u of [MEMBER, OTHER, MANAGER, BLOCKED]) await c.query('insert into public.team_members (team_id,user_id) values ($1,$2)', [T, u]);
await c.query("update public.team_members set role='manager' where team_id=$1 and user_id=$2", [T, MANAGER]);
await c.query('insert into public.blocked_users (user_id) values ($1)', [BLOCKED]);
const game = async (team, when, status = 'closed') => (await c.query(
  'insert into public.team_games (team_id,starts_at,place,reserves,status) values ($1, now() + $2::interval, $3, 4, $4) returning id', [team, when, 'Quadra', status])).rows[0].id;
const PAST = await game(T, '-1 day'), FUTURE = await game(T, '1 day', 'open'), FOREIGN = await game(T2, '-1 day');

const reserve = (o = {}) => {
  const a = { team: T, kind: 'photo', ext: 'jpg', bytes: 100000, w: 100, h: 100, sec: null, thumb: true, game: null, cap: '', ...o };
  return c.query('select public.reserve_team_media($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) id', [a.team, a.kind, a.ext, a.bytes, a.w, a.h, a.sec, a.thumb, a.game, a.cap]).then((r) => r.rows[0].id);
};
const video = (o = {}) => reserve({ kind: 'video', ext: 'mp4', sec: 10, ...o });
const put = (name, size) => c.query("insert into storage.objects (bucket_id,name,metadata) values ('team-media',$1,$2)", [name, { size }]);
const p = (id, f, team = T) => `${team}/${id}/${f}`;
const confirm = (id) => c.query('select public.confirm_team_media($1)', [id]);
const del = (id) => c.query('select public.delete_team_media($1)', [id]);
const rows = async (sql, args) => (await c.query(sql, args)).rows;
const count = async (table, where = 'true', args = []) => Number((await rows(`select count(*) n from ${table} where ${where}`, args))[0].n);
const publish = async (user, o = {}) => { await as(c, user); const id = await reserve(o); await put(p(id, 'full.jpg'), 90000); await put(p(id, 'thumb.jpg'), 5000); await confirm(id); return id; };

// Caminho feliz
await as(c, MEMBER);
const id = await reserve({ game: PAST, cap: '  gol  ' });
eq(await count('public.team_media'), 1, 'quem envia vê o pendente');
await as(c, OTHER); eq(await count('public.team_media'), 0, 'os outros não veem pendente');
await as(c, MEMBER);
eq(await sqlstate(confirm(id)), 'PT409', 'sem arquivo');
await put(p(id, 'full.jpg'), 90000); await put(p(id, 'thumb.jpg'), 5000); await confirm(id);
const [row] = await rows('select status, bytes, caption, has_thumb, game_id from public.team_media');
eq(row.status, 'ready'); eq(Number(row.bytes), 95000, 'tamanho real'); eq(row.caption, 'gol'); eq(row.game_id, PAST);
await confirm(id);
await as(c, OTHER); eq(await count('public.team_media'), 1); eq(await count('storage.objects'), 2);

// Quem não pode
for (const u of [OUTSIDER, BLOCKED]) {
  await as(c, u);
  eq(await sqlstate(reserve()), '42501'); eq(await sqlstate(confirm(id)), '42501'); eq(await sqlstate(del(id)), '42501');
  eq(await count('public.team_media'), 0); eq(await count('storage.objects'), 0);
  eq(await sqlstate(put(p(id, 'video.mp4'), 10)), '42501');
}
await asAnon(c);
eq(await sqlstate(reserve()), '42501'); eq(await sqlstate(rows('select 1 from public.team_media')), '42501'); eq(await count('storage.objects'), 0);
await as(c, MEMBER);
for (const t of ['public.team_media', 'public.media_settings']) eq(await sqlstate(c.query(`delete from ${t}`)), '42501', 'sem escrita direta');
eq(await sqlstate(rows('select * from public.media_trash')), '42501');

// Dados inválidos
for (const o of [{ game: FUTURE }, { game: FOREIGN }, { ext: 'png' }, { bytes: 9 * MB }, { bytes: 0 }, { cap: 'x'.repeat(141) }, { sec: 3 }, { kind: 'gif' }]) eq(await sqlstate(reserve(o)), '22023', JSON.stringify(o));
for (const o of [{ sec: 61 }, { sec: null }, { sec: 0.2 }, { bytes: 51 * MB }, { ext: 'jpg' }]) eq(await sqlstate(video(o)), '22023', JSON.stringify(o));

// Upload: só a própria reserva, nomes do item, dentro de 2 horas
const mine = await reserve();
await as(c, OTHER); eq(await sqlstate(put(p(mine, 'full.jpg'), 10)), '42501', 'reserva de outro');
await as(c, MEMBER);
eq(await sqlstate(put(p(mine, 'video.mp4'), 10)), '42501');
eq(await sqlstate(put(p(mine, 'outra.jpg'), 10)), '42501');
eq(await sqlstate(put(p(mine, 'full.jpg', T2), 10)), '42501');
eq(await sqlstate(put('lixo/sem/uuid', 10)), '42501');
await root(c); await c.query("update public.team_media set created_at = now() - interval '3 hours' where id=$1", [mine]);
await as(c, MEMBER); eq(await sqlstate(put(p(mine, 'full.jpg'), 10)), '42501', 'reserva vencida');
await reserve(); eq(await count('public.team_media', 'id=$1', [mine]), 0, 'pendente vencido sai');

// Arquivo maior que o declarado, miniatura enorme
const big = await reserve({ bytes: 1000 }); await put(p(big, 'full.jpg'), 1001); eq(await sqlstate(confirm(big)), 'PT409');
const fat = await reserve(); await put(p(fat, 'full.jpg'), 10); await put(p(fat, 'thumb.jpg'), 2 * MB); eq(await sqlstate(confirm(fat)), 'PT409');

// Apagar
const theirs = await publish(MEMBER);
await as(c, OTHER); eq(await sqlstate(del(theirs)), '42501', 'jogador comum não apaga de outro');
eq(await sqlstate(c.query('select public.update_team_media($1,$2,null)', [theirs, 'x'])), '42501');
for (const u of [MEMBER, OWNER, MANAGER, ADMIN]) {
  const x = await publish(MEMBER); await as(c, u); await del(x); eq(await count('public.team_media', 'id=$1', [x]), 0);
}
await as(c, MEMBER); await c.query('select public.update_team_media($1,$2,$3)', [theirs, 'nova', PAST]);
eq(await sqlstate(c.query('select public.update_team_media($1,$2,$3)', [theirs, 'nova', FUTURE])), '22023');

// Lixo: só quem apagou (ou o admin) vê, remove e esquece
await root(c); await c.query('delete from public.media_trash'); 
const gone = await publish(MEMBER); await del(gone);
await as(c, OTHER);
eq((await rows('select * from public.my_media_trash()')).length, 0);
eq((await c.query("delete from storage.objects where name like $1", [`%${gone}%`])).rowCount, 0);
await as(c, MEMBER);
const trash = (await rows('select public.my_media_trash() path')).map((r) => r.path);
eq(trash.length, 2); ok(trash.includes(p(gone, 'full.jpg')) && trash.includes(p(gone, 'thumb.jpg')));
await c.query('select public.clear_media_trash($1)', [trash]);
eq((await rows('select public.my_media_trash() path')).length, 2, 'não esquece arquivo que ainda existe');
eq((await c.query('delete from storage.objects where name = any($1)', [trash])).rowCount, 2);
await c.query('select public.clear_media_trash($1)', [trash]);
eq((await rows('select public.my_media_trash() path')).length, 0);

// Apagar o jogo não apaga a foto
const g2 = await (async () => { await root(c); return game(T, '-2 days'); })();
const linked = await publish(MEMBER, { game: g2 });
await root(c); await c.query('delete from public.team_games where id=$1', [g2]);
eq((await rows('select game_id from public.team_media where id=$1', [linked]))[0].game_id, null);

// Limites
await as(c, ADMIN); await c.query('select public.admin_set_media_settings(1, 2, 50, 60)');
await as(c, MEMBER); eq(await sqlstate(c.query('select public.admin_set_media_settings(9,9,9,9)')), '42501');
eq(await sqlstate(video({ bytes: 2 * MB })), 'PT413');
await as(c, OUTSIDER); const other = await video({ team: T2, bytes: 1 * MB });
await as(c, ADMIN); await c.query('select public.admin_set_media_settings(10, 2, 50, 60)');
await as(c, MEMBER); eq(await sqlstate(video({ bytes: 1 * MB })), 'PT507');
eq((await rows('select * from public.team_media_usage($1)', [T]))[0].limit_bytes, String(10 * MB));
await as(c, OUTSIDER); eq((await rows('select * from public.team_media_usage($1)', [T])).length, 0);
eq((await rows('select * from public.admin_media_usage()')).length, 0);
await as(c, ADMIN); eq((await rows('select * from public.admin_media_usage()')).length, 2);

// Dois envios ao mesmo tempo: só um cabe
await root(c); await c.query('delete from public.team_media'); await c.query('update public.media_settings set team_mb=1, total_mb=900');
const a = await client('midia'), b = await client('midia');
await as(a, MEMBER); await as(b, OTHER);
const call = "select public.reserve_team_media($1,'video','mp4',600000,10,10,5,false,null,'')";
await a.query('begin'); await a.query(call, [T]);
const second = sqlstate(b.query(call, [T]));
await new Promise((r) => setTimeout(r, 300)); await a.query('commit');
eq(await second, 'PT413'); await a.end(); await b.end();

// Apagar o time leva todos os caminhos para o lixo
await c.query('update public.media_settings set team_mb=200'); await c.query('delete from public.media_trash');
const last = await publish(MEMBER, { game: PAST });
await as(c, ADMIN); await c.query('select public.admin_delete_team($1)', [T]);
await root(c);
ok(await count('public.media_trash', 'path=$1 and deleted_by=$2', [p(last, 'full.jpg'), ADMIN]) === 1);
await as(c, ADMIN);
ok((await rows('select public.my_media_trash() path')).length >= 2);
eq((await c.query("delete from storage.objects where name like $1", [`%${last}%`])).rowCount, 2);

// Conferência do SQL que o usuário roda
await root(c);
const sql = read(fileURLToPath(new URL('../10-verify.sql', import.meta.url)));
const result = await rows(sql);
assert.deepEqual(result.map((r) => r.resultado), ['TUDO CERTO']); n++;
await c.end();
console.log(`ok: ${n} conferências`);
