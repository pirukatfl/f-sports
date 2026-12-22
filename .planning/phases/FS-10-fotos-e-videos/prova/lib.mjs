// Prova local da fase 10 num PostgreSQL 15+ descartável. Nada daqui roda no banco hospedado.
// PGPORT = porta do servidor local (127.0.0.1); PGDEPS = pasta com node_modules/pg.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(path.resolve(process.env.PGDEPS ?? '.', 'x.js'));
const pg = require('pg');
const here = path.dirname(fileURLToPath(import.meta.url));
const MIG = path.join(here, '../../../../supabase/migrations');
export const client = async (database) => {
  const c = new pg.Client({ host: '127.0.0.1', port: Number(process.env.PGPORT ?? 5432), user: 'postgres', database });
  await c.connect();
  return c;
};
export const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const stub = () => read(path.join(here, 'stub.sql')).replace(/create role (\w+) ([^;]*);/g,
  (_, r, o) => `do $r$ begin if not exists (select 1 from pg_roles where rolname='${r}') then create role ${r} ${o}; end if; end $r$;`);
/** Banco novo: o stub do Supabase e cada migration em ordem de nome. */
export async function fresh(name) {
  const r = await client('postgres');
  await r.query(`drop database if exists ${name} with (force)`);
  await r.query(`create database ${name}`);
  await r.end();
  const c = await client(name);
  await c.query(stub());
  for (const f of fs.readdirSync(MIG).filter((f) => f.endsWith('.sql')).sort()) {
    try { await c.query(read(path.join(MIG, f))); } catch (e) { throw new Error(f + ': ' + e.message); }
  }
  return c;
}
export const as = async (c, id) => {
  await c.query('reset role');
  await c.query('set role authenticated');
  await c.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: id, role: 'authenticated' })]);
};
export const asAnon = async (c) => { await c.query('reset role'); await c.query('set role anon'); await c.query("select set_config('request.jwt.claims', '', false)"); };
export const root = (c) => c.query('reset role');
export const sqlstate = async (p) => { try { await p; return 'ok'; } catch (e) { return e.code; } };
