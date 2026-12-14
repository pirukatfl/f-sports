import { fresh, files, read } from './lib.mjs'; import { seed, U, T } from './seed.mjs';
const c = await fresh('p4', files); await seed(c); const q = read('after.sql');
const show = async (t) => { const r = (await c.query(q)).rows; console.log(t, r.length, r.slice(0, 5).map((x) => x.resultado)); };
await c.query("create function public.rls_auto() returns event_trigger language plpgsql security definer as 'begin end'"); await show('antes'); await c.query(read('admin.sql')); await show('depois');
await c.query('create table public.nova (id int)'); await c.query("create function public.nova_fn() returns int language sql security definer as 'select 1'"); await show('sabotado');
await c.end();
