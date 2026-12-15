import { fresh, files, read, as, root, client, applyNew } from './lib.mjs'; import { seed, U, T } from './seed.mjs';
const run = async (db, admin, secs) => {
  const c = await fresh(db, files); await seed(c); if (admin) await applyNew(c);
  const tok = '20000000-0000-4000-8000-00000000000a';
  await c.query(`insert into public.team_invites (token,team_id,created_by) values ($1,$2,$3)`, [tok, T, U(1)]);
  await as(c, U(1)); const g = (await c.query(`select public.open_team_game($1,(now() at time zone 'America/Sao_Paulo')+interval '3 days','Quadra',0) n`, [T])).rows[0].n;
  const R = (n) => Math.floor(Math.random() * n), E = {}, okBy = [], end = Date.now() + secs * 1000; let ops = 0, bad = 0;
  const own = () => U(admin ? 20 : 1);
  const ops_ = [
    async (k) => { await as(k, own()); await k.query('select public.set_lineup_slot($1,$2,$3,$4)', [T, U(2 + R(13)), R(4) ? 1 + R(5) : null, 1 + R(2)]); },
    async (k) => { await as(k, own()); await k.query('select public.set_team_formation($1,$2)', [T, ['2-2', '1-2-1', '3-1', null][R(4)]]); },
    async (k) => { const u = U(2 + R(15)); await as(k, u); await k.query('select public.accept_invite($1)', [tok]); },
    async (k) => { const u = U(2 + R(13)); await as(k, u); await k.query('delete from public.team_members where team_id=$1 and user_id=$2', [T, u]); },
    async (k) => { const u = U(2 + R(13)); await as(k, u); await k.query('select * from public.set_game_presence($1,$2,$3)', [g, u, ['line', 'goal', 'out'][R(3)]]); },
    async (k) => { await as(k, own()); await k.query(`select public.save_team_draw($1,'aleatorio',$2)`, [T, JSON.stringify([{ user_id: U(2 + R(6)), side: 1, slot: 1 }, { user_id: U(8 + R(6)), side: 2, slot: 1 }])]); },
    async (k) => { await as(k, U(20)); await k.query(`update public.sports set formation=$1 where key='futsal'`, [['2-2', '1-2-1'][R(2)]]); },
  ];
  if (admin) { await as(c, U(1)); for (const i of [2, 3]) await c.query('select public.set_team_manager($1,$2,true)', [T, U(i)]); }
  if (admin) ops_.push(
    async (k) => { await as(k, U(20)); await k.query('select public.admin_set_team_owner($1,$2)', [T, U(1 + R(14))]); },
    async (k) => { const u = U(2 + R(13)); await as(k, U(20)); await k.query('select public.set_user_blocked($1,$2)', [u, R(3) === 0]); },
    async (k) => { await as(k, U(20)); await k.query('select public.admin_revoke_invites($1,$2)', [T, 'nada']); },
    // D-14: U2 a U5 entram e saem como administradores do time (pelo admin e pelo dono do momento) e agem como o dono no dia a dia.
    async (k) => { await as(k, U(20)); await k.query('select public.set_team_manager($1,$2,$3)', [T, U(2 + R(4)), R(3) > 0]); },
    async (k) => { await root(k); const o = (await k.query('select owner_id from public.teams where id=$1', [T])).rows[0].owner_id; await as(k, o); await k.query('select public.set_team_manager($1,$2,$3)', [T, U(2 + R(4)), R(3) > 0]); },
    async (k) => { await as(k, U(2 + R(4))); await k.query('select public.set_lineup_slot($1,$2,$3,$4)', [T, U(2 + R(13)), R(4) ? 1 + R(5) : null, 1 + R(2)]); },
    async (k) => { await as(k, U(2 + R(4))); await k.query('select public.set_team_formation($1,$2)', [T, ['2-2', '1-2-1', '3-1', null][R(4)]]); },
    async (k) => { await as(k, U(2 + R(4))); await k.query('select * from public.set_game_presence($1,$2,$3)', [g, U(2 + R(13)), ['line', 'goal', 'out'][R(3)]]); },
    async (k) => { await as(k, U(2 + R(4))); await k.query(`select public.save_team_draw($1,'aleatorio',$2)`, [T, JSON.stringify([{ user_id: U(2 + R(6)), side: 1, slot: 1 }, { user_id: U(8 + R(6)), side: 2, slot: 1 }])]); },
    async (k) => { await as(k, U(2 + R(4))); await k.query('delete from public.team_members where team_id=$1 and user_id=$2', [T, U(2 + R(13))]); },
    async (k) => { await as(k, U(2 + R(4))); await k.query(`update public.team_members set position=$3, number=$4 where team_id=$1 and user_id=$2`, [T, U(2 + R(13)), ['GOL', 'FIX', 'ALA', 'PIV', null][R(5)], R(99)]); },
    // 20261218000000: modo 2 times pelo dono do momento, por administradores do time e pelo admin, junto com o Time B.
    async (k) => { await root(k); const o = (await k.query('select owner_id from public.teams where id=$1', [T])).rows[0].owner_id; await as(k, [o, U(2 + R(4)), U(20)][R(3)]); await k.query('select public.set_lineup_two($1,$2)', [T, R(2) === 0]); },
    async (k) => { await as(k, U(2 + R(4))); await k.query('select public.set_lineup_slot($1,$2,$3,2)', [T, U(2 + R(13)), R(3) ? 1 + R(5) : null]); },
    // D-15: a chave pelo dono do momento e pelo admin, leituras das notas recebidas e notas novas.
    async (k) => { await root(k); const o = (await k.query('select owner_id from public.teams where id=$1', [T])).rows[0].owner_id; await as(k, R(2) ? o : U(20)); await k.query('select public.set_team_ratings_visible($1,$2)', [T, R(2) === 0]); },
    async (k) => { await as(k, U(2 + R(13))); await k.query('select * from public.my_team_ratings($1)', [T]); },
    async (k) => { const r = 2 + R(13); let d = 2 + R(13); if (d === r) d = r === 14 ? 2 : r + 1; await as(k, U(r)); await k.query(`insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score) values ($1,$2,$3,$4,$5) on conflict (team_id, rater_id, rated_id, skill) do update set score = excluded.score`, [T, U(r), U(d), ['chute', 'passe', 'drible'][R(3)], 40 + R(60)]); });
  await Promise.all(Array.from({ length: 12 }, async () => {
    const k = await client(db);
    while (Date.now() < end) { const i = R(ops_.length); try { await ops_[i](k); ops++; okBy[i] = (okBy[i] || 0) + 1; } catch (e) { E[e.code] = (E[e.code] || 0) + 1; } }
    await k.end();
  }));
  await root(c);
  const o = (await c.query(`select (select count(*) from public.team_members where role='owner')::int donos, (select owner_id from public.teams) = (select user_id from public.team_members where role='owner') bate,
    (select count(*) from public.team_members where role='manager')::int administradores,
    (select count(*) from public.team_members m where slot is not null and not exists (select 1 from public.team_slots s where s.team_id=m.team_id and s.slot=m.slot))::int vaga_fantasma,
    (select count(*) from public.peer_ratings r where not exists (select 1 from public.team_members m where m.team_id=r.team_id and m.user_id=r.rater_id) or not exists (select 1 from public.team_members m where m.team_id=r.team_id and m.user_id=r.rated_id))::int nota_orfa,
    (select count(*)::int from public.peer_ratings) notas, (select ratings_visible from public.teams) chave, (select lineup_two from public.teams) dois_times`)).rows[0];
  console.log(db, 'ok', ops, 'erros', E, o, 'acertos por ação', okBy.join(' ')); await c.end();
};
await run('snew', true, 90);
