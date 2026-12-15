// D-15, notas abertas no time, e set_lineup_two da nova 20261218000000. Roda depois de seed + admin + 20261218, como t5.
import { fresh, files, read, as, root, code, client, applyNew } from './lib.mjs';
import { seed, U, T, T2 } from './seed.mjs';
const db = 'dnotas';
const c = await fresh(db, files); await seed(c); await applyNew(c);
const log = (...x) => console.log(...x);
const n = async (q, p) => { try { return (await c.query(q, p)).rows[0]?.n; } catch (e) { return e.code + ' ' + e.message; } };
const rows = async (q, p) => { try { return (await c.query(q, p)).rowCount; } catch (e) { return e.code + ' ' + e.message; } };
const ok = (q, p) => code(c.query(q, p));
const mine = async (team = T) => { try { return (await c.query('select * from public.my_team_ratings($1)', [team])).rows; } catch (e) { return e.code + ' ' + e.message; } };
const flip = (on, team = T) => ok('select public.set_team_ratings_visible($1,$2)', [team, on]);
const skills = (await c.query("select key from public.skills where sport = 'futsal' and active order by sort, key")).rows.map((r) => r.key);
// Cada um de U2..U8 dá nota a U2..U8 (menos a si) em todas as habilidades: valor = 40 + rater*5 + rated.
await root(c);
for (let r = 2; r <= 8; r++) for (let d = 2; d <= 8; d++) if (r !== d) for (const k of skills)
  await c.query('insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score) values ($1,$2,$3,$4,$5)', [T, U(r), U(d), k, 40 + r * 5 + d]);
// A verdade, lida como dono do banco: para quem recebeu, um autor por linha com as notas.
const truth = async (rated) => { await root(c); return (await c.query(`select r.rater_id, p.name rater_name, jsonb_object_agg(r.skill, r.score) scores
  from public.peer_ratings r join public.profiles p on p.id = r.rater_id where r.team_id = $1 and r.rated_id = $2 group by 1, 2 order by p.name, r.rater_id`, [T, rated])).rows; };
const same = (a, b) => Array.isArray(a) && JSON.stringify(a.map((x) => [x.rater_id, x.rater_name, x.scores])) === JSON.stringify(b.map((x) => [x.rater_id, x.rater_name, x.scores]));

log('── A. Chave desligada (padrão): ninguém vê autor nem nota de outra pessoa');
await root(c); log('padrão', (await c.query('select ratings_visible from public.teams where id = $1', [T])).rows[0].ratings_visible);
for (const u of [2, 1, 3]) {
  await as(c, U(u));
  log(`U${u}: my_team_ratings`, (await mine()).length, '| peer_ratings recebidas', await n('select count(*)::int n from public.peer_ratings where rated_id = $1', [U(u)]),
    '| peer_ratings de outros', await n('select count(*)::int n from public.peer_ratings where rater_id <> $1', [U(u)]),
    '| admin_player_ratings', await n('select count(*)::int n from public.admin_player_ratings($1,$2)', [T, U(u)]),
    '| update returning', await rows('update public.peer_ratings set score = score where rated_id = $1 returning rater_id', [U(u)]),
    '| delete returning', await rows('delete from public.peer_ratings where rated_id = $1 and rater_id <> $1 returning rater_id', [U(u)]));
}
await as(c, U(2)); log('colunas da média', (await c.query('select * from public.team_skill_averages limit 1')).fields.map((f) => f.name).join(','));
await root(c); log('funções que leem peer_ratings', (await c.query(`select proname::text || case when prosrc ~ 'is_admin\\(' then ' (só admin)' when prosrc ~ 'avg\\(' then ' (só média)' when prosrc ~ 'ratings_visible' then ' (chave)' else ' (?)' end f
  from pg_proc where pronamespace = 'public'::regnamespace and prosrc ~ 'peer_ratings' order by 1`)).rows.map((r) => r.f));

log('── B. Quem liga e desliga');
await as(c, U(1)); log('dono marca U3 administrador do time', await ok('select public.set_team_manager($1,$2,true)', [T, U(3)]));
await as(c, U(3)); log('administrador do time liga', await flip(true), '| direto na tabela', await ok('update public.teams set ratings_visible = true where id = $1', [T]));
await as(c, U(4)); log('jogador liga', await flip(true), '| direto', await ok('update public.teams set ratings_visible = true where id = $1', [T]));
await c.query('reset role; set role anon'); log('anon liga', await flip(true), '| anon lê', await ok('select * from public.my_team_ratings($1)', [T]));
await as(c, U(15)); log('fora do time liga', await flip(true));
await as(c, U(1)); log('dono: sem sim/não', await flip(null), '| time que não existe', await flip(true, T2), '| direto na tabela', await ok('update public.teams set ratings_visible = true where id = $1', [T]));
await root(c); log('ainda desligada', (await c.query('select ratings_visible from public.teams where id = $1', [T])).rows[0].ratings_visible);
await as(c, U(20)); log('admin: time que não existe', await flip(true, T2), '| admin liga', await flip(true), '| admin desliga', await flip(false));
await as(c, U(20)); log('admin_team', JSON.stringify((await c.query('select ratings_visible, lineup_two from public.admin_team($1)', [T])).rows[0]));
await as(c, U(2)); log('jogador chama admin_team', (await c.query('select * from public.admin_team($1)', [T])).rows.length);
await as(c, U(1)); log('dono liga', await flip(true));
await as(c, U(2)); log('jogador lê a chave', (await c.query('select ratings_visible from public.teams where id = $1', [T])).rows[0]?.ratings_visible);

log('── C. Chave ligada: só as notas recebidas, com quem deu');
for (const u of [2, 5, 8]) { await as(c, U(u)); const got = await mine(); const exp = await truth(U(u)); log(`U${u}: linhas`, got.length, 'autores esperados', exp.length, 'igual', same(got, exp), '| nenhuma dele mesmo', got.every((x) => x.rater_id !== U(u))); }
await as(c, U(2)); const g2 = await mine(); log('exemplo U2', g2[0]?.rater_name, JSON.stringify(g2[0]?.scores), '| datas', g2.every((x) => x.updated_at instanceof Date));
await as(c, U(1)); log('dono sem notas recebidas', (await mine()).length, '| U9 sem notas', await (async () => { await as(c, U(9)); return (await mine()).length; })());
await as(c, U(2)); log('outro time', (await mine(T2)).length, '| id inválido', await ok('select * from public.my_team_ratings($1)', ['x']));
await as(c, U(2)); log('peer_ratings continua só as que dei', await n('select count(*)::int n from public.peer_ratings where rater_id <> $1', [U(2)]));
await as(c, U(15)); log('fora do time', (await mine()).length);
// Notas dadas antes de ligar (todas acima) aparecem; nota nova também.
await as(c, U(9)); await c.query(`insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score) values ($1,$2,$3,$4,77)`, [T, U(9), U(2), skills[0]]);
await as(c, U(2)); log('nota nova de U9 aparece', (await mine()).some((x) => x.rater_id === U(9) && x.scores[skills[0]] === 77));

log('── D. Conta bloqueada');
await as(c, U(20)); await c.query('select public.set_user_blocked($1,true)', [U(2)]);
await as(c, U(2)); log('U2 bloqueado lê', (await mine()).length);
await as(c, U(20)); await c.query('select public.set_user_blocked($1,false)', [U(2)]); await as(c, U(2)); log('desbloqueado', (await mine()).length);
await as(c, U(20)); await c.query('select public.set_user_blocked($1,true)', [U(1)]); await as(c, U(1)); log('dono bloqueado desliga', await flip(false));
await as(c, U(20)); await c.query('select public.set_user_blocked($1,false)', [U(1)]);
await as(c, U(20)); await c.query('select public.set_user_blocked($1,true)', [U(7)]); await as(c, U(2)); log('autor bloqueado continua com nome', (await mine()).some((x) => x.rater_id === U(7) && x.rater_name === 'P7'));
await as(c, U(20)); await c.query('select public.set_user_blocked($1,false)', [U(7)]);

log('── E. Autor que saiu do time');
await as(c, U(2)); const before = (await mine()).length;
await as(c, U(6)); log('U6 sai', await rows('delete from public.team_members where team_id = $1 and user_id = $2', [T, U(6)]));
await as(c, U(2)); const after = await mine(); log('U2 antes', before, 'depois', after.length, '| U6 sumiu', !after.some((x) => x.rater_id === U(6)));
await root(c); log('notas de U6 no time', (await c.query('select count(*)::int n from public.peer_ratings where team_id = $1 and (rater_id = $2 or rated_id = $2)', [T, U(6)])).rows[0].n);
await root(c); await c.query('insert into public.team_members (team_id, user_id) values ($1,$2)', [T, U(6)]);
await as(c, U(2)); log('U6 volta sem notas antigas', !(await mine()).some((x) => x.rater_id === U(6)));
// Habilidade desativada: a nota continua guardada e aparece.
await as(c, U(20)); await c.query(`update public.skills set active = false where sport = 'futsal' and key = $1`, [skills[1]]);
await as(c, U(2)); log('habilidade desativada aparece', (await mine()).some((x) => skills[1] in x.scores));
await as(c, U(20)); await c.query(`update public.skills set active = true where sport = 'futsal' and key = $1`, [skills[1]]);

log('── F. Chave mudando durante a leitura (duas conexões)');
const A = await client(db), B = await client(db);
for (const k of [A, B]) k.pid_ = (await k.query('select pg_backend_pid() p')).rows[0].p;
await as(A, U(2)); await as(B, U(1));
const full = (await A.query('select * from public.my_team_ratings($1)', [T])).rows.length;
await B.query('begin'); await B.query('select public.set_team_ratings_visible($1,false)', [T]);
const f1 = (await A.query('select * from public.my_team_ratings($1)', [T])).rows.length; await B.query('commit');
const f2 = (await A.query('select * from public.my_team_ratings($1)', [T])).rows.length;
log('F1 desligando sem gravar:', f1, '| depois de gravar:', f2, '| cheia =', full);
await B.query('select public.set_team_ratings_visible($1,true)', [T]);
await A.query('begin isolation level repeatable read'); const f3 = (await A.query('select * from public.my_team_ratings($1)', [T])).rows.length;
await B.query('select public.set_team_ratings_visible($1,false)', [T]); const f4 = (await A.query('select * from public.my_team_ratings($1)', [T])).rows.length; await A.query('commit');
const f5 = (await A.query('select * from public.my_team_ratings($1)', [T])).rows.length;
log('F2 numa transação de leitura:', f3, f4, '| depois:', f5);
// F3: 4 leitores e 2 conexões trocando a chave por 15 s: cada leitura volta cheia ou vazia, nunca pela metade.
await B.query('select public.set_team_ratings_visible($1,true)', [T]);
const sizes = {}; let flips = 0; const end = Date.now() + 15000;
const readers = await Promise.all([2, 3, 4, 5].map(async (u) => { const k = await client(db); await as(k, U(u)); return k; }));
const expect = {}; for (let i = 0; i < 4; i++) expect[i] = (await readers[i].query('select * from public.my_team_ratings($1)', [T])).rows.length;
await Promise.all([
  ...readers.map(async (k, i) => { while (Date.now() < end) { const l = (await k.query('select * from public.my_team_ratings($1)', [T])).rows.length; const key = l === 0 ? 'vazia' : l === expect[i] ? 'cheia' : 'METADE ' + l; sizes[key] = (sizes[key] || 0) + 1; } }),
  ...[B, A].map(async (k, i) => { await as(k, i ? U(20) : U(1)); while (Date.now() < end) { await k.query('select public.set_team_ratings_visible($1,$2)', [T, Math.random() < 0.5]); flips++; } }),
]);
log('F3 leituras', sizes, '| trocas', flips);
for (const k of readers) await k.end();

log('── G. set_lineup_two: quem muda e o Time B');
await as(A, U(1)); await A.query('select public.set_team_ratings_visible($1,true)', [T]);
const two = (on, team = T) => ok('select public.set_lineup_two($1,$2)', [team, on]);
await as(c, U(1)); log('dono liga 2 times', await two(true), '| desliga', await two(false));
await as(c, U(3)); log('administrador do time liga', await two(true), '| desliga', await two(false));
await as(c, U(4)); log('jogador liga', await two(true));
await as(c, U(20)); log('admin liga', await two(true), '| time que não existe', await two(true, T2));
await as(c, U(1)); log('dono: time que não existe', await two(true, T2));
await c.query('reset role; set role anon'); log('anon', await two(true));
await as(c, U(3)); log('U5 no Time B', await ok('select public.set_lineup_slot($1,$2,1,2)', [T, U(5)]), '| voltar a 1 time', await two(false));
await as(c, U(20)); await c.query('select public.set_user_blocked($1,true)', [U(3)]); await as(c, U(3)); log('administrador bloqueado', await two(true));
await as(c, U(20)); await c.query('select public.set_user_blocked($1,false)', [U(3)]);
await as(c, U(3)); await c.query('select public.set_lineup_slot($1,$2,null,1)', [T, U(5)]); log('U5 no banco, volta a 1 time', await two(false));
await as(c, U(1)); log('dono desmarca U3', await ok('select public.set_team_manager($1,$2,false)', [T, U(3)])); await as(c, U(3)); log('U3 desmarcado liga', await two(true));

log('── H. set_lineup_two × set_lineup_slot no Time B (duas conexões)');
const waiting = async (k) => { for (let i = 0; i < 50; i++) { const w = (await c.query('select wait_event_type from pg_stat_activity where pid=$1', [k.pid_])).rows[0]?.wait_event_type; if (w === 'Lock') return true; await new Promise((r) => setTimeout(r, 20)); } return false; };
await root(c); await as(A, U(1)); await as(B, U(1));
await A.query('select public.set_lineup_two($1,true)', [T]);
// H1: alguém vai para o Time B e ainda não gravou; voltar a 1 time espera e é recusado.
await A.query('begin'); await A.query('select public.set_lineup_slot($1,$2,2,2)', [T, U(8)]);
const h1 = code(B.query('select public.set_lineup_two($1,false)', [T])); const h1w = await waiting(B); await A.query('commit');
log('H1 escala no Time B primeiro: voltar a 1 time esperou', h1w, '| resultado', await h1);
await A.query('select public.set_lineup_slot($1,$2,null,1)', [T, U(8)]);
// H2: voltar a 1 time primeiro; a escalação no Time B espera e entra depois (set_lineup_slot não olha o modo, como antes).
await B.query('begin'); await B.query('select public.set_lineup_two($1,false)', [T]);
const h2 = code(A.query('select public.set_lineup_slot($1,$2,2,2)', [T, U(8)])); const h2w = await waiting(A); await B.query('commit');
await root(c); log('H2 volta a 1 time primeiro: a escalação esperou', h2w, '| resultado', await h2, '| estado', JSON.stringify((await c.query('select lineup_two, (select count(*)::int from public.team_members where team_id = $1 and side = 2 and slot is not null) b from public.teams where id = $1', [T])).rows[0]));
await A.query('select public.set_lineup_slot($1,$2,null,1)', [T, U(8)]);
await A.end(); await B.end();
// H3: a primeira versão (sem trava), no mesmo caso de H1, deixava voltar a 1 time com alguém entrando no Time B.
{
  const o = await fresh('dold18', files); await seed(o); await o.query(read('20261218000000_primeira_versao.sql'));
  const a = await client('dold18'), b = await client('dold18'); b.pid_ = (await b.query('select pg_backend_pid() p')).rows[0].p;
  await as(a, U(1)); await as(b, U(1)); await a.query('select public.set_lineup_two($1,true)', [T]);
  await a.query('begin'); await a.query('select public.set_lineup_slot($1,$2,2,2)', [T, U(8)]);
  const r = code(b.query('select public.set_lineup_two($1,false)', [T]));
  let w = false; for (let i = 0; i < 25; i++) { const x = (await o.query('select wait_event_type from pg_stat_activity where pid=$1', [b.pid_])).rows[0]?.wait_event_type; if (x === 'Lock') { w = true; break; } await new Promise((s) => setTimeout(s, 20)); }
  const res = await r; await a.query('commit');
  await root(o); log('H3 primeira versão: esperou', w, '| resultado', res, '| estado', JSON.stringify((await o.query('select lineup_two, (select count(*)::int from public.team_members where team_id = $1 and side = 2 and slot is not null) b from public.teams where id = $1', [T])).rows[0]));
  await a.end(); await b.end(); await o.end();
}

log('── I. Prévia do convite');
await root(c); const tok = '20000000-0000-4000-8000-00000000000f';
await c.query(`insert into public.team_invites (token, team_id, created_by) values ($1,$2,$3)`, [tok, T, U(1)]);
await c.query('reset role; set role anon'); log('sem entrar', (await c.query('select team_name, inviter_name, members from public.invite_preview($1)', [tok])).rows);
await as(c, U(16)); log('logado', (await c.query('select * from public.invite_preview($1)', [tok])).rows.length);
await as(c, U(20)); await c.query('select public.set_user_blocked($1,true)', [U(16)]); await as(c, U(16)); log('bloqueado', (await c.query('select * from public.invite_preview($1)', [tok])).rows.length);
await as(c, U(20)); await c.query('select public.set_user_blocked($1,false)', [U(16)]);

log('── J. Bloco 1');
await root(c); log((await c.query(read('after.sql'))).rows.map((r) => r.resultado));
await c.end();
