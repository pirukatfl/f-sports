export const U = (n) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
export const T = '10000000-0000-4000-8000-000000000001', T2 = '10000000-0000-4000-8000-000000000002';
export async function seed(c, players = 14) {
  for (let i = 1; i <= 20; i++) await c.query(`insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,$3)`, [U(i), `u${i}@x.test`, { name: i === 3 ? 'João Ção' : `P${i}` }]);
  await c.query(`insert into public.admins (user_id) values ($1)`, [U(20)]);
  await c.query('set role authenticated'); await c.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: U(1), role: 'authenticated' })]);
  await c.query(`insert into public.teams (id,name,owner_id,sport) values ($1,'Time A',$2,'futsal')`, [T, U(1)]);
  await c.query('reset role');
  for (let i = 2; i <= players; i++) await c.query(`insert into public.team_members (team_id,user_id) values ($1,$2)`, [T, U(i)]);
}
