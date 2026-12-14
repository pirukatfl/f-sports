import { fresh, files, read, as, root, code } from './lib.mjs'; import { seed, U, T } from './seed.mjs';
import { presenceKey } from 'file:///C:/Users/iagok/Documents/projetos/f-sports/src/lib/game.ts';
const c = await fresh('dnew3', files); await seed(c); await c.query(read('admin.sql'));
const n = async (q, p) => (await c.query(q, p)).rows[0]?.n; const log = (...x) => console.log(...x);
// convites
const tok = ['a', 'b', 'c'].map((x) => `2000000${x}-0000-4000-8000-00000000000${x}`);
await c.query(`insert into public.team_invites (token,team_id,created_by,expires_at) values ($1,$4,$5,now()+interval '1 day'),($2,$4,$5,now()+interval '2 day'),($3,$4,$5,now()-interval '1 day')`, [...tok, T, U(1)]);
await as(c, U(20));
log('convites vistos', (await c.query('select * from public.admin_team_invites($1)', [T])).rows.map((r) => r.ref));
log('revogar vencido', await n('select public.admin_revoke_invites($1,$2) n', [T, tok[2].slice(-12)]), 'um', await n('select public.admin_revoke_invites($1,$2) n', [T, tok[0].slice(-12)]), 'de novo', await n('select public.admin_revoke_invites($1,$2) n', [T, tok[0].slice(-12)]), 'todos', await n('select public.admin_revoke_invites($1) n', [T]));
await as(c, U(2)); log('membro: convites', (await c.query('select * from public.admin_team_invites($1)', [T])).rows.length, 'revogar', await code(c.query('select public.admin_revoke_invites($1)', [T])));
await root(c); await c.query(`insert into public.team_invites (token,team_id,created_by) values ($1,$2,$3)`, [tok[0], T, U(1)]);
await as(c, U(16)); log('novo entra:', await n('select public.invite_team_name($1) n', [tok[0]]), await code(c.query('select public.accept_invite($1)', [tok[0]])));
await c.query('reset role; set role anon'); log('anon accept:', await code(c.query('select public.accept_invite($1)', [tok[0]])));
// usuários
await as(c, U(20)); log('admin_users', await n('select count(*)::int n from public.admin_users()'), 'joao', (await c.query("select name,teams,total from public.admin_users('joao cao')")).rows, '%', await n("select count(*)::int n from public.admin_users('%')"));
await as(c, U(2)); log('membro admin_users', await n('select count(*)::int n from public.admin_users()'), 'ler auth.users', await code(c.query('select email from auth.users')));
// bloqueio
const reads = async (id) => { await as(c, id); const o = {}; for (const t of ['profiles', 'teams', 'team_members', 'sports', 'skills', 'team_slots']) o[t] = await n(`select count(*)::int n from public.${t}`); o.blocked = await n('select public.is_blocked() n'); return JSON.stringify(o); };
log('antes', await reads(U(2)));
await as(c, U(20)); log('bloquear', await code(c.query('select public.set_user_blocked($1,true)', [U(2)])), 'a si', await code(c.query('select public.set_user_blocked($1,true)', [U(20)])), 'inexistente', await code(c.query('select public.set_user_blocked($1,true)', [U(77)])));
log('bloqueado', await reads(U(2)), await code(c.query('select public.accept_invite($1)', [tok[0]])), await code(c.query("update public.profiles set name='x' where id=$1", [U(2)])), await code(c.query("insert into public.teams (name,owner_id,sport) values ('n',$1,'futsal')", [U(2)])));
await as(c, U(1)); log('dono vê o bloqueado no elenco', await n('select count(*)::int n from public.team_members where user_id=$1', [U(2)]), 'lê blocked_users', await code(c.query('select * from public.blocked_users')));
await as(c, U(20)); log('virar dono bloqueado', await code(c.query('select public.admin_set_team_owner($1,$2)', [T, U(2)])), 'desbloquear', await code(c.query('select public.set_user_blocked($1,false)', [U(2)]))); log('depois', await reads(U(2)));
// sorteio com presença
await as(c, U(1)); const g = await n(`select public.open_team_game($1,(now() at time zone 'America/Sao_Paulo')+interval '3 days','Quadra',4) n`, [T]);
for (const [i, a] of [[1, 'line'], [11, 'line'], [3, 'goal'], [9, 'line'], [10, 'out']]) await c.query('select * from public.set_game_presence($1,$2,$3)', [g, U(i), a]);
const list = (await c.query('select * from public.team_game_list($1)', [g])).rows; const key = presenceKey(list);
const picks = JSON.stringify([{ user_id: U(1), side: 1, slot: 1 }, { user_id: U(3), side: 2, slot: 1 }]);
const f = await (async () => { await root(c); const r = (await c.query('select coalesce(t.formation,s.formation) f, s.has_goalkeeper g from public.teams t join public.sports s on s.key=t.sport where t.id=$1', [T])).rows[0]; await as(c, U(1)); return r; })();
const save = (k, gm = g) => code(c.query('select public.save_team_draw(p_team=>$1,p_mode=>$2,p_picks=>$3,p_formation=>$4,p_goalkeeper=>$5,p_game=>$6,p_presence=>$7)', [T, 'aleatorio', picks, f.f, f.g, gm, k]));
log('chave', key.split(',').length, 'salvar', await save(key)); await c.query('select * from public.set_game_presence($1,$2,$3)', [g, U(9), 'out']); log('mudou', await save(key), 'sem jogo', await save(null, null));
log('app de hoje (5 argumentos)', await code(c.query('select public.save_team_draw(p_team=>$1,p_mode=>$2,p_picks=>$3,p_formation=>$4,p_goalkeeper=>$5)', [T, 'aleatorio', picks, f.f, f.g])));
// dono, nome, apagar, notas
await as(c, U(2)); log('membro chama admin_*', await code(c.query('select public.admin_rename_team($1,$2)', [T, 'x'])), await code(c.query('select public.admin_delete_team($1)', [T])), await code(c.query('select public.admin_set_team_owner($1,$2)', [T, U(2)])), 'notas', (await c.query('select * from public.admin_player_ratings($1,$2)', [T, U(1)])).rows.length);
await as(c, U(2)); await c.query(`insert into public.peer_ratings (team_id,rater_id,rated_id,skill,score) select $1,$2,$3,key,70 from public.skills where sport='futsal' limit 2`, [T, U(2), U(1)]).catch((e) => log('nota', e.message));
await as(c, U(20)); log('notas admin', (await c.query('select rater_name,scores from public.admin_player_ratings($1,$2)', [T, U(1)])).rows, 'apagar', await n('select public.admin_delete_ratings($1,$2,$3) n', [T, U(2), U(1)]), 'de novo', await n('select public.admin_delete_ratings($1,$2,$3) n', [T, U(2), U(1)]));
log('nome curto', await code(c.query('select public.admin_rename_team($1,$2)', [T, ' '])), 'nome', await code(c.query('select public.admin_rename_team($1,$2)', [T, ' Novo '])), 'dono', await code(c.query('select public.admin_set_team_owner($1,$2)', [T, U(4)])), 'tirar o antigo dono', (await c.query('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(1)])).rowCount, 'tirar o dono', (await c.query('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(4)])).rowCount);
log('perfil de outro', (await c.query("update public.profiles set name='Nome Novo' where id=$1", [U(7)])).rowCount, 'id do perfil', await code(c.query('update public.profiles set id=id where id=$1', [U(7)])), 'foto de outro', await code(c.query("insert into storage.objects (bucket_id,name) values ('avatars',$1)", [`${U(7)}/avatar.webp`])));
await as(c, U(8)); log('membro troca foto de outro', await code(c.query("insert into storage.objects (bucket_id,name) values ('avatars',$1)", [`${U(9)}/avatar.webp`])), 'apaga', (await c.query("delete from storage.objects where name=$1", [`${U(7)}/avatar.webp`])).rowCount, 'perfil', (await c.query("update public.profiles set name='x' where id=$1", [U(7)])).rowCount);
await as(c, U(20)); log('apagar time', await code(c.query('select public.admin_delete_team($1)', [T])), 'de novo', await code(c.query('select public.admin_delete_team($1)', [T]))); await root(c); log('restos', (await c.query('select (select count(*) from public.team_members)::int m,(select count(*) from public.team_games)::int g,(select count(*) from public.team_draws)::int d,(select count(*) from public.peer_ratings)::int r,(select count(*) from public.profiles)::int p')).rows[0]);
await c.end();
