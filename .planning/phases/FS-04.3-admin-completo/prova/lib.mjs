import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('C:/Users/iagok/Documents/projetos/lupa-vagas/web/package.json');
const pg = require('pg');
export const MIG = 'C:/Users/iagok/Documents/projetos/f-sports/supabase/migrations/';
export const client = async (database) => { const c = new pg.Client({ host: '127.0.0.1', port: 55943, user: 'postgres', database }); await c.connect(); return c; };
export const files = fs.readdirSync(MIG).filter((f) => f.endsWith('.sql')).sort();
export const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
export async function fresh(name, migs) {
  const r = await client('postgres');
  await r.query(`drop database if exists ${name} with (force)`);
  await r.query(`create database ${name}`);
  await r.end();
  const c = await client(name);
  await c.query(stub());
  for (const f of migs) { try { await c.query(read(MIG + f)); } catch (e) { throw new Error(f + ': ' + e.message); } }
  return c;
}
const stub = () => read('stub.sql').replace(/create role (\w+) ([^;]*);/g, (_, r, o) => `do $r$ begin if not exists (select 1 from pg_roles where rolname='${r}') then create role ${r} ${o}; end if; end $r$;`);
export const as = async (c, id) => { await c.query('set role authenticated'); await c.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: id, role: 'authenticated' })]); };
export const root = (c) => c.query('reset role');
export const code = async (p) => { try { await p; return 'ok'; } catch (e) { return e.code + ' ' + e.message; } };
