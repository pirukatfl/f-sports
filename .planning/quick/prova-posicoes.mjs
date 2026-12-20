// Prova local de 20261226000000_varias_posicoes.sql num PostgreSQL 16 portátil. Nada daqui roda no banco hospedado.
// Uso: PGPORT=<porta> MIGDIR=<pasta das migrations, com barras normais> node .planning/quick/prova-posicoes.mjs
// Reaproveita o banco de prova da fase 7 (stub do Supabase + todas as migrations em ordem, a nova por último).
// Imprime "ok" ou "FALHOU" por caso e sai com código 1 se algum falhar.
import { fresh, root, as, sqlstate, read, migrations } from '../phases/FS-07-mvp-da-partida/prova/lib.mjs';
import { seed, U, T } from '../phases/FS-07-mvp-da-partida/prova/seed.mjs';

let fails = 0;
const check = (nome, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) fails++;
  console.log(`${pass ? 'ok    ' : 'FALHOU'} ${nome}${pass ? '' : ' -> ' + JSON.stringify(got) + ' esperado ' + JSON.stringify(want)}`);
};

check('a migration nova é a última', migrations().at(-1), '20261226000000_varias_posicoes.sql');
const verify = read(new URL('varias-posicoes-verify.sql', import.meta.url));
const block0 = verify.slice(verify.indexOf('-- 0. Pré-voo'), verify.indexOf('-- 1. Conferência'));
const block1 = verify.slice(verify.indexOf('-- 1. Conferência'));
{
  // Bloco 0 antes de aplicar: o banco com tudo até a 20261224000000_mvp_congelado.sql.
  const b = await fresh('variasposicoesantes', { upTo: '20261224000000_mvp_congelado.sql' });
  check('bloco 0 do verify (antes de aplicar)', (await b.query(block0)).rows[0].resultado, 'PODE APLICAR a 20261226000000_varias_posicoes.sql');
  await b.end();
}
const c = await fresh('variasposicoes'); // aplica tudo; um erro em qualquer arquivo para a prova aqui
check('todas as migrations aplicam num banco novo', true, true);
await seed(c, 8);
await root(c);
// U1 dono, U2 administrador do time, U3..U8 jogadores comuns, U20 admin do app, U9 fora do time.
await c.query(`update public.team_members set role = 'manager' where team_id = $1 and user_id = $2`, [T, U(2)]);

const set = (main, extra, user) => c.query('select public.set_member_positions($1, $2, $3, $4)', [T, user, main, extra]);
const mine = async (user) => {
  await root(c);
  const m = (await c.query('select position from public.team_members where team_id = $1 and user_id = $2', [T, user])).rows[0];
  const x = (await c.query('select position from public.team_member_positions where team_id = $1 and user_id = $2 order by position', [T, user])).rows;
  return m ? [m.position, x.map((r) => r.position)] : null;
};

// 1. O jogador escolhe as próprias posições.
await as(c, U(3));
check('jogador: as próprias posições', await sqlstate(set('GOL', ['ALA', 'PIV', 'ALA', 'GOL'], U(3))), 'ok');
check('jogador: principal + outras sem repetir', await mine(U(3)), ['GOL', ['ALA', 'PIV']]);
await as(c, U(3));
check('jogador: troca as outras de uma vez', await sqlstate(set('ALA', ['FIX'], U(3))), 'ok');
check('jogador: as outras de antes saem', await mine(U(3)), ['ALA', ['FIX']]);
await as(c, U(3));
check('jogador: o time lê as outras posições', (await c.query('select count(*)::int n from public.team_member_positions where team_id = $1', [T])).rows[0].n, 1);

// 2. Quem administra (dono, administrador do time) e o admin escolhem as de qualquer um.
await as(c, U(2));
check('administrador do time: posições de outro', await sqlstate(set('FIX', ['GOL'], U(4))), 'ok');
check('administrador do time: gravou', await mine(U(4)), ['FIX', ['GOL']]);
await as(c, U(1));
check('dono: posições de outro', await sqlstate(set('PIV', null, U(4))), 'ok');
check('dono: null = nenhuma outra', await mine(U(4)), ['PIV', []]);
await as(c, U(20));
check('admin do app: posições de outro', await sqlstate(set('ALA', ['GOL'], U(5))), 'ok');

// 3. Jogador comum não mexe nas posições de outro; quem não é do time também não.
await as(c, U(6));
check('jogador comum: posições de outro = 42501', await sqlstate(set('GOL', [], U(5))), '42501');
check('jogador comum: nada mudou', await mine(U(5)), ['ALA', ['GOL']]);
await as(c, U(9));
check('fora do time: as próprias = 42501', await sqlstate(set('GOL', [], U(9))), '42501');
check('fora do time: não lê as posições do time', (await c.query('select count(*)::int n from public.team_member_positions')).rows[0].n, 0);

// 4. Conta bloqueada não grava nem lê, nem nas próprias posições, nem como administrador do time.
await root(c);
await c.query('insert into public.blocked_users (user_id) values ($1), ($2)', [U(7), U(2)]);
await as(c, U(7));
check('bloqueado: as próprias = 42501', await sqlstate(set('GOL', [], U(7))), '42501');
check('bloqueado: não lê as posições', (await c.query('select count(*)::int n from public.team_member_positions')).rows[0].n, 0);
await as(c, U(2));
check('administrador do time bloqueado: de outro = 42501', await sqlstate(set('GOL', [], U(8))), '42501');
await root(c);
await c.query('delete from public.blocked_users');

// 5. Sigla fora do esporte, desativada ou inválida.
await root(c);
await c.query(`insert into public.sports (key, label, sort, formation, has_goalkeeper, shape) values ('volei', 'Vôlei', 2, '3-3', false, 'volei') on conflict do nothing`);
await c.query(`insert into public.positions (sport, key, label, sort) values ('volei', 'LEV', 'Levantador', 1) on conflict do nothing`);
await as(c, U(3));
check('sigla de outro esporte = 23503', await sqlstate(set('ALA', ['LEV'], U(3))), '23503');
check('sigla que não existe = 23503', await sqlstate(set('XYZ', [], U(3))), '23503');
check('sem principal = 22023', await sqlstate(set(null, ['ALA'], U(3))), '22023');
check('sigla vazia nas outras = 22023', await sqlstate(set('ALA', [''], U(3))), '22023');
check('nada mudou depois das recusas', await mine(U(3)), ['ALA', ['FIX']]);
await root(c);
await c.query(`update public.positions set active = false where sport = 'futsal' and key = 'FIX'`);
await as(c, U(3));
check('desativada que o jogador já tinha: continua', await sqlstate(set('ALA', ['FIX', 'PIV'], U(3))), 'ok');
await as(c, U(1));
check('desativada nova, pelo dono = 23503', await sqlstate(set('FIX', [], U(8))), '23503');
await root(c);
await c.query(`update public.positions set active = true where sport = 'futsal' and key = 'FIX'`);
await as(c, U(1));
check('jogador fora do time, pelo dono = P0002', await sqlstate(set('GOL', [], U(9))), 'P0002');

// 6. A principal que muda por outro caminho sai das outras (gatilho).
await root(c);
await c.query(`update public.team_members set position = null where team_id = $1 and user_id = $2`, [T, U(8)]);
await as(c, U(8));
await set('ALA', ['GOL'], U(8));
await as(c, U(1));
await c.query(`update public.team_members set position = 'GOL' where team_id = $1 and user_id = $2`, [T, U(8)]);
check('principal nova sai das outras (update do dono)', await mine(U(8)), ['GOL', []]);

// 7. Sair do time leva as outras posições junto.
await root(c);
check('antes de sair: tem outras', (await mine(U(3)))[1].length > 0, true);
await as(c, U(3));
await c.query('delete from public.team_members where team_id = $1 and user_id = $2', [T, U(3)]);
check('saiu do time: as outras saem junto', (await c.query('select count(*)::int n from public.team_member_positions where user_id = $1', [U(3)])).rows[0].n, 0);
await root(c);
check('saiu do time: nada sobrou (root)', (await c.query('select count(*)::int n from public.team_member_positions where user_id = $1', [U(3)])).rows[0].n, 0);

// 8. Ninguém grava direto na tabela.
await as(c, U(1));
check('insert direto = 42501', await sqlstate(c.query(`insert into public.team_member_positions values ($1, $2, 'futsal', 'PIV')`, [T, U(5)])), '42501');

// 9. Bloco 1 do SQL de conferência: TUDO CERTO.
await root(c);
check('bloco 1 do verify', (await c.query(block1)).rows.map((r) => r.resultado), ['TUDO CERTO']);
check('bloco 0 do verify (depois de aplicar)', (await c.query(block0)).rows[0].resultado, 'JÁ APLICADA: rode o bloco 1');

await c.end();
console.log(fails ? `${fails} FALHOU` : 'TUDO OK');
process.exit(fails ? 1 : 0);
