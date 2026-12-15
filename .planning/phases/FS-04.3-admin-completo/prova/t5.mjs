// D-14, administradores do time: o que o administrador faz, o que só o dono faz, bloqueio, desmarcar no meio de uma ação,
// o dono que não sai, passar o time e apagar. Roda depois de seed + admin.sql, como t3.mjs.
import { fresh, files, read, as, root, code, client } from './lib.mjs';
import { seed, U, T, T2 } from './seed.mjs';
import { presenceKey } from 'file:///C:/Users/iagok/Documents/projetos/f-sports/src/lib/game.ts';
const db = 'dmgr';
const c = await fresh(db, files); await seed(c); await c.query(read('admin.sql'));
const log = (...x) => console.log(...x);
const n = async (q, p) => { try { return (await c.query(q, p)).rows[0]?.n; } catch (e) { return e.code + ' ' + e.message; } };
const rows = async (q, p) => { try { return (await c.query(q, p)).rowCount; } catch (e) { return e.code + ' ' + e.message; } };
const ok = (q, p) => code(c.query(q, p));
const roles = async () => { await root(c); return Object.fromEntries((await c.query('select user_id, role from public.team_members where team_id = $1 and role <> $2 order by user_id', [T, 'member'])).rows.map((r) => [r.user_id.slice(-2), r.role])); };
const setMgr = (u, on) => ok('select public.set_team_manager($1, $2, $3)', [T, u, on]);
const slot = (u, s, side) => ok(side === undefined ? 'select public.set_lineup_slot(p_team=>$1,p_user=>$2,p_slot=>$3)' : 'select public.set_lineup_slot($1,$2,$3,$4)', side === undefined ? [T, u, s] : [T, u, s, side]);
const draw = () => ok(`select public.save_team_draw(p_team=>$1,p_mode=>'aleatorio',p_picks=>$2)`, [T, JSON.stringify([{ user_id: U(5), side: 1, slot: 1 }, { user_id: U(6), side: 2, slot: 1 }])]);
const future = `(now() at time zone 'America/Sao_Paulo') + interval '3 days'`;
let g;

log('── A. O dono marca e desmarca');
await as(c, U(1));
log('marca U2', await setMgr(U(2), true), 'marca U3', await setMgr(U(3), true), 'marca a si', await setMgr(U(1), true), 'fora do time', await setMgr(U(15), true),
  'sem sim/não', await setMgr(U(4), null), 'time que não existe', await code(c.query('select public.set_team_manager($1,$2,true)', [T2, U(2)])));
log('papéis', await roles());
await as(c, U(2)); log('U2 is_team_manager', await n('select public.is_team_manager($1) n', [T]), 'is_team_owner', await n('select public.is_team_owner($1) n', [T]));
await as(c, U(4)); log('U4 is_team_manager', await n('select public.is_team_manager($1) n', [T]));
await c.query('reset role; set role anon'); log('anon is_team_manager', await ok('select public.is_team_manager($1)', [T]), 'anon set_team_manager', await setMgr(U(4), true));

log('── B. O administrador do time faz o dia a dia');
await as(c, U(2));
log('escala', await slot(U(5), 1, 1), 'sem p_side', await slot(U(6), 2), 'banco', await slot(U(6), null, 1), 'Time B', await slot(U(8), 1, 2), 'escala o dono', await slot(U(1), 3, 1));
log('posição', await rows(`update public.team_members set position='ALA' where team_id=$1 and user_id=$2`, [T, U(5)]), 'número', await rows('update public.team_members set number=10 where team_id=$1 and user_id=$2', [T, U(5)]), 'número do dono', await rows('update public.team_members set number=1 where team_id=$1 and user_id=$2', [T, U(1)]));
log('formação', await n(`select public.set_team_formation($1,'2-2') n`, [T]), 'volta', await n('select public.set_team_formation($1,null) n', [T]));
log('sorteio', await draw(), 'apaga sorteio', await ok('select public.clear_team_draw($1)', [T]));
g = await n(`select public.open_team_game($1, ${future}, 'Quadra', 2) n`, [T]); log('abre jogo', typeof g === 'string' && g.length === 36 ? 'ok' : g);
log('edita jogo', await ok(`select public.update_team_game($1, ${future}, 'Quadra 2', 3)`, [g]), 'presença de outro', await ok(`select * from public.set_game_presence($1,$2,'line')`, [g, U(6)]), 'a própria', await ok(`select * from public.set_game_presence($1,$2,'goal')`, [g, U(2)]));
const key = presenceKey((await c.query('select * from public.team_game_list($1)', [g])).rows);
log('sorteio com a lista', await ok(`select public.save_team_draw(p_team=>$1,p_mode=>'aleatorio',p_picks=>$2,p_game=>$3,p_presence=>$4)`, [T, JSON.stringify([{ user_id: U(6), side: 1, slot: 1 }]), g, key]));
log('cria convite', await ok('insert into public.team_invites (team_id, created_by) values ($1, $2)', [T, U(2)]), 'remove jogador comum', await rows('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(7)]));
log('cancela jogo', await ok('select public.cancel_team_game($1)', [g]));
g = await n(`select public.open_team_game($1, ${future}, 'Quadra', 2) n`, [T]); log('reabre e encerra', await ok('select public.close_team_game($1)', [g]));
g = await n(`select public.open_team_game($1, ${future}, 'Quadra', 2) n`, [T]);

log('── C. O administrador do time é recusado no que é só do dono');
await as(c, U(2));
log('marca outro', await setMgr(U(4), true), 'desmarca outro administrador', await setMgr(U(3), false), 'desmarca a si', await setMgr(U(2), false));
log('remove outro administrador', await rows('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(3)]), 'remove o dono', await rows('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(1)]));
log('renomeia', await rows(`update public.teams set name='Outro' where id=$1`, [T]), 'apaga o time', await rows('delete from public.teams where id=$1', [T]), 'muda o papel direto', await rows(`update public.team_members set role='owner' where team_id=$1 and user_id=$2`, [T, U(2)]), 'formação direto', await rows(`update public.teams set formation='2-2' where id=$1`, [T]));
log('admin_set_team_owner', await ok('select public.admin_set_team_owner($1,$2)', [T, U(2)]), 'admin_rename_team', await ok(`select public.admin_rename_team($1,'X')`, [T]), 'admin_delete_team', await ok('select public.admin_delete_team($1)', [T]), 'admin_revoke_invites', await ok('select public.admin_revoke_invites($1)', [T]));

log('── D. Jogador comum continua recusado');
await as(c, U(4));
log('escala', await slot(U(5), 2, 1), 'formação', await ok(`select public.set_team_formation($1,'2-2')`, [T]), 'sorteio', await draw(), 'apaga sorteio', await ok('select public.clear_team_draw($1)', [T]), 'abre jogo', await ok(`select public.open_team_game($1, ${future}, 'Q', 2)`, [T]), 'edita jogo', await ok(`select public.update_team_game($1, ${future}, 'Q', 2)`, [g]));
log('presença de outro', await ok(`select * from public.set_game_presence($1,$2,'line')`, [g, U(6)]), 'a própria', await ok(`select * from public.set_game_presence($1,$2,'line')`, [g, U(4)]), 'posição de outro', await rows(`update public.team_members set position='PIV' where team_id=$1 and user_id=$2`, [T, U(5)]), 'remove outro', await rows('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(6)]), 'marca', await setMgr(U(4), true));

log('── E. Administrador do time bloqueado não faz nada');
await as(c, U(20)); log('bloqueia U3', await ok('select public.set_user_blocked($1,true)', [U(3)]));
await as(c, U(3));
log('is_team_manager', await n('select public.is_team_manager($1) n', [T]), 'escala', await slot(U(5), 2, 1), 'formação', await ok(`select public.set_team_formation($1,'2-2')`, [T]), 'sorteio', await draw(), 'apaga sorteio', await ok('select public.clear_team_draw($1)', [T]), 'abre jogo', await ok(`select public.open_team_game($1, ${future}, 'Q', 2)`, [T]));
log('edita jogo', await ok(`select public.update_team_game($1, ${future}, 'Q', 2)`, [g]), 'presença de outro', await ok(`select * from public.set_game_presence($1,$2,'out')`, [g, U(6)]), 'posição', await rows(`update public.team_members set position='PIV' where team_id=$1 and user_id=$2`, [T, U(5)]), 'remove', await rows('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(6)]), 'lê o elenco', await n('select count(*)::int n from public.team_members'), 'convite', await ok('insert into public.team_invites (team_id, created_by) values ($1,$2)', [T, U(3)]));
await as(c, U(20)); log('desbloqueia', await ok('select public.set_user_blocked($1,false)', [U(3)])); await as(c, U(3)); log('U3 escala de novo', await slot(U(5), 2, 1));
await as(c, U(20)); await c.query('select public.set_user_blocked($1,true)', [U(1)]); await as(c, U(1)); log('dono bloqueado marca', await setMgr(U(4), true), 'escala', await slot(U(5), 3, 1)); await as(c, U(20)); await c.query('select public.set_user_blocked($1,false)', [U(1)]);

log('── F. Desmarcado, recusado na hora seguinte');
await as(c, U(1)); log('desmarca U2', await setMgr(U(2), false));
await as(c, U(2)); log('escala', await slot(U(5), 1, 1), 'posição', await rows(`update public.team_members set position='PIV' where team_id=$1 and user_id=$2`, [T, U(5)]), 'remove', await rows('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(6)]), 'formação', await ok(`select public.set_team_formation($1,'2-2')`, [T]), 'presença de outro', await ok(`select * from public.set_game_presence($1,$2,'out')`, [g, U(6)]));
await as(c, U(1)); await setMgr(U(2), true);

log('── G. Desmarcar enquanto o administrador do time age (duas conexões)');
const A = await client(db), B = await client(db);
// O pid é lido antes: uma conexão que espera uma trava não responde a mais nada.
for (const k of [A, B]) k.pid_ = (await k.query('select pg_backend_pid() p')).rows[0].p;
const waiting = async (k) => { const pid = k.pid_; for (let i = 0; i < 50; i++) { const w = (await c.query('select wait_event_type from pg_stat_activity where pid=$1', [pid])).rows[0]?.wait_event_type; if (w === 'Lock') return true; await new Promise((r) => setTimeout(r, 20)); } return false; };
await root(c);
// G1: a escalação começa antes (trava o time); o dono espera e desmarca depois.
await as(A, U(2)); await as(B, U(1));
await A.query('begin'); const g1a = await code(A.query('select public.set_lineup_slot($1,$2,2,1)', [T, U(9)]));
const g1b = code(B.query('select public.set_team_manager($1,$2,false)', [T, U(2)])); const g1w = await waiting(B); await A.query('commit');
log('G1 escala primeiro:', g1a, '| o dono esperou:', g1w, '| desmarcou:', await g1b, '| depois escala:', await code(A.query('select public.set_lineup_slot($1,$2,3,1)', [T, U(9)])));
await as(B, U(1)); await B.query('select public.set_team_manager($1,$2,true)', [T, U(2)]);
// G2: o dono desmarca antes (trava o time); a escalação já passou da conferência e espera a trava.
await B.query('begin'); await B.query('select public.set_team_manager($1,$2,false)', [T, U(2)]);
const g2a = code(A.query('select public.set_lineup_slot($1,$2,4,1)', [T, U(9)])); const g2w = await waiting(A); await B.query('commit');
log('G2 desmarca primeiro: a escalação esperou:', g2w, '| resultado:', await g2a, '| depois:', await code(A.query('select public.set_lineup_slot($1,$2,5,1)', [T, U(9)])));
await B.query('select public.set_team_manager($1,$2,true)', [T, U(2)]);
// G3: posição pela RLS enquanto a desmarcação ainda não foi gravada.
await B.query('begin'); await B.query('select public.set_team_manager($1,$2,false)', [T, U(2)]);
const g3 = await A.query(`update public.team_members set position='FIX' where team_id=$1 and user_id=$2`, [T, U(9)]).then((r) => r.rowCount, (e) => e.code); await B.query('commit');
log('G3 posição durante a desmarcação:', g3, 'linha | depois:', (await A.query(`update public.team_members set position='PIV' where team_id=$1 and user_id=$2`, [T, U(9)])).rowCount, 'linhas');
await B.query('select public.set_team_manager($1,$2,true)', [T, U(2)]);
// G4: o administrador do time remove U10 enquanto o dono marca U10 (a linha de U10 travada): a remoção espera e não apaga.
await B.query('begin'); await B.query('select public.set_team_manager($1,$2,true)', [T, U(10)]);
const g4 = A.query('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(10)]).then((r) => r.rowCount, (e) => e.code); const g4w = await waiting(A); await B.query('commit');
log('G4 remover quem acabou de virar administrador do time: esperou', g4w, '| linhas apagadas', await g4);
await A.end(); await B.end();

log('── H. Admin do app marca, desmarca e remove administradores');
await as(c, U(20)); log('marca U4', await setMgr(U(4), true), 'desmarca U4', await setMgr(U(4), false), 'remove administrador U3', await rows('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(3)]));
await root(c); await c.query('insert into public.team_members (team_id,user_id,role) values ($1,$2,$3)', [T, U(3), 'manager']);

log('── I. Remover e sair');
await as(c, U(1)); log('dono remove administrador U3', await rows('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(3)]));
await as(c, U(2)); log('administrador U2 sai', await rows('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(2)]));
await as(c, U(1)); log('dono sai', await rows('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(1)]), '| ainda dono', await n('select count(*)::int n from public.team_members where team_id=$1 and user_id=$2 and role=$3', [T, U(1), 'owner']));
await as(c, U(20)); log('admin remove o dono', await rows('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(1)]));

log('── J. Passar o time para um administrador');
await as(c, U(1)); await setMgr(U(5), true);
await as(c, U(20)); log('passa para U5', await ok('select public.admin_set_team_owner($1,$2)', [T, U(5)]), 'papéis', await roles());
await root(c); log('donos', (await c.query('select count(*)::int n, bool_and(m.user_id = t.owner_id) bate from public.team_members m join public.teams t on t.id = m.team_id where m.team_id=$1 and m.role=$2', [T, 'owner'])).rows[0]);
await as(c, U(1)); log('antigo dono escala', await slot(U(6), 1, 1), 'marca', await setMgr(U(4), true));
await as(c, U(5)); log('novo dono marca o antigo', await setMgr(U(1), true)); await as(c, U(1)); log('antigo dono, agora administrador, escala', await slot(U(6), 1, 1));

log('── K. Apagar o time com administradores');
await as(c, U(5)); await setMgr(U(4), true);
await as(c, U(20)); log('apagar', await ok('select public.admin_delete_team($1)', [T]));
await root(c); log('restos', (await c.query('select (select count(*) from public.team_members)::int m, (select count(*) from public.team_games)::int g, (select count(*) from public.team_draws)::int d, (select count(*) from public.team_invites)::int i')).rows[0]);
await as(c, U(1)); await c.query(`insert into public.teams (id,name,owner_id,sport) values ($1,'Time 2',$2,'futsal')`, [T2, U(1)]);
await root(c); await c.query('insert into public.team_members (team_id,user_id) values ($1,$2),($1,$3)', [T2, U(2), U(3)]);
await as(c, U(1)); log('marca no time 2', await ok('select public.set_team_manager($1,$2,true)', [T2, U(2)]));
await as(c, U(2)); log('administrador apaga o time 2', await rows('delete from public.teams where id=$1', [T2]), 'renomeia', await rows(`update public.teams set name='Novo' where id=$1`, [T2]));
await as(c, U(1)); log('dono renomeia', await rows(`update public.teams set name='Novo' where id=$1`, [T2]), 'dono apaga', await rows('delete from public.teams where id=$1', [T2]));
await root(c); log('restos', (await c.query('select (select count(*) from public.team_members)::int m, (select count(*) from public.teams)::int t')).rows[0]);

log('── L. Bloco 1');
log((await c.query(read('after.sql'))).rows.map((r) => r.resultado));
await c.end();
