// Bloco 1 só com a admin (antes da nova 20261218), e as chamadas que o app faz hoje, com os nomes dos argumentos.
import { fresh, files, read, as, root, code } from './lib.mjs'; import { seed, U, T } from './seed.mjs';
const c = await fresh('p7', files); await seed(c); await c.query(read('20261218000000_primeira_versao.sql')); await c.query(read('04.3-admin.sql'));
console.log('bloco 1 com a admin e a primeira 20261218:', (await c.query(read('after.sql'))).rows.map((r) => r.resultado));
await c.query(read('04.3-modo_dois_times.sql'));
const tok = '20000000-0000-4000-8000-00000000000e';
await root(c); await c.query('insert into public.team_invites (token, team_id, created_by) values ($1,$2,$3)', [tok, T, U(1)]);
await as(c, U(1));
console.log('set_lineup_two(p_team, p_two)', await code(c.query('select public.set_lineup_two(p_team => $1, p_two => $2)', [T, true])));
console.log('set_lineup_slot com e sem p_side', await code(c.query('select public.set_lineup_slot(p_team => $1, p_user => $2, p_slot => $3, p_side => $4)', [T, U(2), 1, 2])), await code(c.query('select public.set_lineup_slot(p_team => $1, p_user => $2, p_slot => $3)', [T, U(3), 2])));
console.log('save_team_draw com 5 nomes', await code(c.query(`select public.save_team_draw(p_team => $1, p_mode => 'aleatorio', p_picks => $2, p_formation => '1-2-1', p_goalkeeper => true)`, [T, JSON.stringify([{ user_id: U(2), side: 1, slot: 1 }])])));
console.log('invite_preview(invite)', (await c.query('select * from public.invite_preview(invite => $1)', [tok])).rows.length, 'invite_team_name', (await c.query('select public.invite_team_name(invite => $1) n', [tok])).rows[0].n);
console.log('team_skill_averages', await code(c.query('select * from public.team_skill_averages where team_id = $1', [T])), 'team_game_summary', await code(c.query('select * from public.team_game_summary()')));
await as(c, U(20)); console.log('admin_team(p_team)', JSON.stringify((await c.query('select name, owner_name, starters, members, ratings_visible, lineup_two from public.admin_team(p_team => $1)', [T])).rows[0]));
console.log('bloco 1 no fim:', (await c.query(read('after.sql'))).rows.map((r) => r.resultado));
await c.end();
