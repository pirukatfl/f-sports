// 20261219000000_ajustes_admin.sql: a trava do topo, WR-05, IN-02, WR-03, a trava de notas e os blocos 1, 12a e 12b do 04.3-verify.sql.
// Variáveis: PGPORT, MIGDIR (pasta das migrations) e SRC (pasta src, para o plainText do app).
import fs from 'node:fs';
import { fresh, files, read, as, root, code, applyBase, MIG, AJ } from './lib.mjs'; import { seed, U, T } from './seed.mjs';
const { plainText } = await import(`file:///${(process.env.SRC ?? 'C:/Users/iagok/Documents/projetos/f-sports/src').replace(/\\/g, '/')}/lib/admin-text.ts`);
const AJX = read(MIG + AJ), O = read('20261218000000_primeira_versao.sql'), A = read('04.3-admin.sql');
const VERIFY = fs.readFileSync('../04.3-verify.sql', 'utf8').replace(/\r\n/g, '\n');
// Um bloco do verify: do marcador "-- <id>." até o "order by ordem;" seguinte (o bloco 1 acaba no mesmo ponto).
const block = (id) => { const i = VERIFY.indexOf(`-- ${id}. `); const j = VERIFY.indexOf('order by ordem;', i); if (i < 0 || j < 0) throw new Error('bloco ' + id); return VERIFY.slice(i, j + 15); };
const res = async (c, id) => (await c.query(block(id))).rows.map((r) => r.resultado);
const log = (...x) => console.log(...x);
const quiet = async (c) => { try { await c.query('rollback'); } catch { /* nada aberto */ } };
const n = async (c, q, p) => (await c.query(q, p)).rows[0]?.n;
const snapshot = async (c) => (await c.query(`select
  (select md5(prosrc) from pg_proc where oid = 'public.set_user_blocked(uuid,boolean)'::regprocedure) blocked,
  (select md5(prosrc) from pg_proc where oid = 'public.plain_text(text)'::regprocedure) plain,
  (select count(*)::int from pg_proc where proname = 'admin_revoke_invites') revoke,
  (select count(*)::int from pg_trigger where tgname = 'lock_member_ratings') gatilho`)).rows[0];

log('── A. A trava do topo: recusa sem mudar nada');
for (const [t, setup] of [
  ['sem a admin', async () => {}],
  ['admin e a primeira versão da 20261218', async (c) => { await c.query(O); await c.query(A); }],
  ['só a admin, sem a 20261218', async (c) => { await c.query(A); }],
]) {
  const c = await fresh('aj1', files); await setup(c);
  const before = await c.query(`select to_regprocedure('public.set_user_blocked(uuid,boolean)')::text f`).then((r) => r.rows[0].f);
  const r = await code(c.query(AJX)); await quiet(c);
  const after = await c.query(`select to_regprocedure('public.set_user_blocked(uuid,boolean)')::text f, (select count(*)::int from pg_trigger where tgname = 'lock_member_ratings') g`).then((r) => r.rows[0]);
  log(`  ${t}:`, r, '| nada mudou:', before === after.f && after.g === 0);
  await c.end();
}
{
  const c = await fresh('aj1', files); await seed(c); await applyBase(c);
  log('  12a antes:', await res(c, '12a'), '\n  12b antes:', await res(c, '12b'));
  const s0 = await snapshot(c);
  log('  colar:', await code(c.query(AJX)));
  const s1 = await snapshot(c);
  log('  colar de novo:', await code(c.query(AJX))); await quiet(c);
  const s2 = await snapshot(c);
  log('  nada mudou na segunda colagem:', JSON.stringify(s1) === JSON.stringify(s2), '| mudou na primeira:', JSON.stringify(s0) !== JSON.stringify(s1), JSON.stringify(s1));
  log('  12a depois:', await res(c, '12a'), '\n  12b depois:', await res(c, '12b'));
  log('  bloco 1 (verify.sql):', await res(c, '1'));
  await c.end();
}

log('── B. Antes e depois, no mesmo banco');
const c = await fresh('aj2', files); await seed(c); await applyBase(c);
await root(c);
await c.query('update public.profiles set name = $1 where id = $2', ['Joa\u0303o Silva', U(4)]);
await c.query('update public.profiles set name = $1 where id = $2', ['João Ção', U(3)]);
const users = async (q) => { await as(c, U(20)); return (await c.query('select name from public.admin_users($1) order by name', [q])).rows.map((r) => r.name); };
const plain = async (s) => { await root(c); return n(c, 'select public.plain_text($1) n', [s]); };
const samples = ['João Ção', 'Joa\u0303o', 'ÁÉÍÓÚ ÀÂÃÊÔ Ü Ç Ñ', 'ação', 'Ação', 'ÇÃO', 'cafe\u0301', 'Zé', 'ñandú', 'ǅ', 'Åsa', 'Ø', 'abc', '', 'İstanbul', 'ﬁ'];
const diff = async () => { const o = []; for (const s of samples) { const a = await plain(s); if (a !== plainText(s)) o.push([s, a, plainText(s)]); } return o; };
log('  IN-02 antes: busca "joao"', await users('joao'), '| plain_text diferente do plainText em', JSON.stringify(await diff()));
log('  WR-05 antes: nulo desbloqueia?', await (async () => { await as(c, U(20)); await c.query('select public.set_user_blocked($1,true)', [U(5)]); await c.query('select public.set_user_blocked($1,null)', [U(5)]); await root(c); return n(c, 'select count(*)::int n from public.blocked_users where user_id = $1', [U(5)]); })(), '(0 = desbloqueou)');
// WR-03 antes: os convites de dois momentos.
const tk = (i) => `2000000${i}-0000-4000-8000-00000000000${i}`;
const seedInvites = async () => {
  await root(c); await c.query('delete from public.team_invites');
  await c.query(`insert into public.team_invites (token, team_id, created_by, created_at, expires_at) values
    ($1,$4,$5, now() - interval '3 hours', now() + interval '1 day'), ($2,$4,$5, now() - interval '2 hours', now() + interval '1 day'),
    ($3,$4,$5, now() - interval '1 hour', now() + interval '1 day')`, [tk(1), tk(2), tk(3), T, U(1)]);
};

log('  colar a 20261219 neste banco:', await code(c.query(AJX)));

log('── C. WR-05 · set_user_blocked');
await as(c, U(20)); await c.query('select public.set_user_blocked($1,true)', [U(5)]);
log('  nulo (admin):', await code(c.query('select public.set_user_blocked($1,null)', [U(5)])), '| bloqueio de U5 continua:', (await (async () => { await root(c); return n(c, 'select count(*)::int n from public.blocked_users where user_id = $1', [U(5)]); })()) === 1 ? 'sim' : 'NÃO');
log('  nulo com argumentos nomeados:', await code(c.query('select public.set_user_blocked(p_user => $1, p_blocked => null)', [U(5)])));
log('  nulo (não admin):', await (async () => { await as(c, U(2)); return code(c.query('select public.set_user_blocked($1,null)', [U(5)])); })());
await as(c, U(20));
log('  false desbloqueia:', await code(c.query('select public.set_user_blocked($1,false)', [U(5)])), '| true bloqueia:', await code(c.query('select public.set_user_blocked($1,true)', [U(5)])), '| outro admin:', await code(c.query('select public.set_user_blocked($1,true)', [U(20)])), '| false de novo:', await code(c.query('select public.set_user_blocked($1,false)', [U(5)])));
await c.query('reset role; set role anon'); log('  anon:', await code(c.query('select public.set_user_blocked($1,true)', [U(5)]))); await root(c);

log('── D. IN-02 · plain_text');
log('  busca "joao":', await users('joao'), '| "JOAO SILVA":', await users('JOAO SILVA'), '| "ção":', await users('ção'), '| "cao":', await users('cao'));
log('  diferenças para o plainText do app (esperado: nenhuma):', JSON.stringify(await diff()));
log('  nulo:', await plain(null), '| execute para authenticated/anon:', (await c.query(`select has_function_privilege('authenticated','public.plain_text(text)','execute') a, has_function_privilege('anon','public.plain_text(text)','execute') b`)).rows[0]);

log('── E. WR-03 · admin_revoke_invites');
const left = async () => { await root(c); return (await c.query('select right(token::text,1) t from public.team_invites order by token')).rows.map((r) => r.t).join(''); };
const mid = async () => { await root(c); return (await c.query(`select created_at::text s from public.team_invites where token = $1`, [tk(2)])).rows[0].s; };
await seedInvites(); await as(c, U(20));
log('  só (p_team): apaga todos', await n(c, 'select public.admin_revoke_invites($1) n', [T]), 'restam', await left());
await seedInvites(); await as(c, U(20));
log('  (p_team, p_ref): um', await n(c, 'select public.admin_revoke_invites($1,$2) n', [T, tk(1).slice(-12)]), 'restam', await left(), '| nomeado', await n(c, 'select public.admin_revoke_invites(p_team => $1, p_ref => $2) n', [T, tk(2).slice(-12)]), 'restam', await left(), '| p_ref nulo nomeado', await n(c, 'select public.admin_revoke_invites(p_team => $1, p_ref => null) n', [T]), 'restam', await left());
await seedInvites(); const before = await mid(); await as(c, U(20));
log('  p_before = o link do meio (3 links, o 3 é "novo"): apaga', await n(c, 'select public.admin_revoke_invites($1, null, $2) n', [T, before]), 'restam', await left(), '| de novo', await n(c, 'select public.admin_revoke_invites($1, null, $2) n', [T, before]));
await seedInvites(); await as(c, U(20));
log('  p_before antes de todos: apaga', await n(c, `select public.admin_revoke_invites(p_team => $1, p_before => now() - interval '10 hours') n`, [T]), '| p_before + p_ref de um que passou do limite:', await n(c, 'select public.admin_revoke_invites($1,$2,$3) n', [T, tk(3).slice(-12), before]), 'restam', await left(), '| p_before + p_ref dentro:', await n(c, 'select public.admin_revoke_invites($1,$2,$3) n', [T, tk(1).slice(-12), before]), 'restam', await left());
await seedInvites(); await root(c); await c.query(`update public.team_invites set expires_at = now() - interval '1 minute' where token = $1`, [tk(1)]); await as(c, U(20));
log('  vencido não conta:', await n(c, 'select public.admin_revoke_invites($1) n', [T]), 'restam', await left());
await as(c, U(2)); log('  membro:', await code(c.query('select public.admin_revoke_invites($1,null,now())', [T])), '| dono:', await (async () => { await as(c, U(1)); return code(c.query('select public.admin_revoke_invites($1)', [T])); })());
await c.query('reset role; set role anon'); log('  anon:', await code(c.query('select public.admin_revoke_invites($1)', [T]))); await root(c);
log('  versões:', await n(c, `select count(*)::int n from pg_proc where proname = 'admin_revoke_invites'`), '| tipo do p_before:', await n(c, `select pg_get_function_arguments(oid) n from pg_proc where proname='admin_revoke_invites'`));

log('── F. A trava de notas');
const sk = (await c.query("select key from public.skills where sport = 'futsal' and active order by sort, key limit 3")).rows.map((r) => r.key);
const rate = async (r, d) => { for (const k of sk) await c.query('insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score) values ($1,$2,$3,$4,70) on conflict do nothing', [T, U(r), U(d), k]); };
await root(c); for (const [r, d] of [[2, 3], [3, 2], [4, 2], [2, 4], [5, 6], [6, 5]]) await rate(r, d);
const ratings = async () => { await root(c); return n(c, 'select count(*)::int n from public.peer_ratings where team_id = $1', [T]); };
log('  notas', await ratings(), '| execute da função: anon', await n(c, `select has_function_privilege('anon','public.lock_member_ratings()','execute') n`), 'authenticated', await n(c, `select has_function_privilege('authenticated','public.lock_member_ratings()','execute') n`), '| chamada direta:', await (async () => { await as(c, U(2)); return code(c.query('select public.lock_member_ratings()')); })());
await as(c, U(2)); log('  U2 sai sozinho (3 trocas de nota): linhas', (await c.query('delete from public.team_members where team_id = $1 and user_id = $2', [T, U(2)])).rowCount, '| notas que sobram', await ratings(), '(esperado 6 = 18 - 12 que eram dele)');
const ins = (who, r, d) => async () => { await as(c, who); return code(c.query('insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score) values ($1,$2,$3,$4,80)', [T, r, d, sk[0]])); };
log('  nota pela RLS: U3 avalia U4 (membros)', await ins(U(3), U(3), U(4))(), '| de novo (conflito)', await ins(U(3), U(3), U(4))(), '| U3 avalia o U2 que saiu', await ins(U(3), U(3), U(2))(), '| de outra pessoa', await ins(U(3), U(8), U(4))(), '| quem não é do time', await ins(U(16), U(16), U(4))());
await as(c, U(1)); await c.query('select public.set_team_manager($1,$2,true)', [T, U(7)]);
await as(c, U(7)); log('  administrador do time tira U5 (nota de outros, RLS só mostra as dele)', (await c.query('delete from public.team_members where team_id = $1 and user_id = $2', [T, U(5)])).rowCount, '| notas que sobram', await ratings(), '(esperado 1: sobra a de U3 para U4; saíram as duas de U5 e U6)');
await as(c, U(3)); log('  jogador comum tira outro (negado pela RLS)', (await c.query('delete from public.team_members where team_id = $1 and user_id = $2', [T, U(4)])).rowCount, '| notas', await ratings(), '(1)');
await rate(3, 4); await rate(4, 3); await as(c, U(20));
log('  admin apaga o time: ', await code(c.query('select public.admin_delete_team($1)', [T])), '| sobrou', JSON.stringify((await (async () => { await root(c); return c.query('select (select count(*) from public.peer_ratings)::int r, (select count(*) from public.team_members)::int m, (select count(*) from public.teams)::int t'); })()).rows[0]));

log('── G. Os blocos do verify.sql, com tudo aplicado');
log('  bloco 1:', await res(c, '1'), '| 12a:', await res(c, '12a'), '| 12b:', await res(c, '12b'));
// Os cinco defeitos que o 12b tem de apontar.
const sab = async (t, sql) => { await c.query('begin'); await c.query(sql); log(`  12b sabotado (${t}):`, await res(c, '12b')); await c.query('rollback'); };
await sab('set_user_blocked antigo', `create or replace function public.set_user_blocked(p_user uuid, p_blocked boolean) returns void language plpgsql security definer set search_path = '' as $$ begin if not public.is_admin() then raise exception 'x'; end if; end $$`);
await sab('plain_text antigo', `create or replace function public.plain_text(t text) returns text language sql immutable set search_path = '' as $$ select translate(lower(t), 'á', 'a') $$`);
await sab('admin_revoke_invites repetida', `create function public.admin_revoke_invites(p_team uuid) returns int language sql as 'select 1'`);
await sab('gatilho desligado', 'alter table public.team_members disable trigger lock_member_ratings');
await sab('função aberta', 'grant execute on function public.lock_member_ratings() to authenticated');
await sab('gatilho de nota desligado', 'alter table public.peer_ratings disable trigger lock_rating_team');
await sab('função de nota aberta', 'grant execute on function public.lock_rating_team() to anon');
await c.end();
