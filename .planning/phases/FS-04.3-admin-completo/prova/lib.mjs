import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('C:/Users/iagok/Documents/projetos/lupa-vagas/web/package.json');
const pg = require('pg');
// MIGDIR (pasta das migrations) e PGPORT vêm do ambiente; o padrão é o da prova original.
export const MIG = (process.env.MIGDIR ?? 'C:/Users/iagok/Documents/projetos/f-sports/supabase/migrations').replace(/\/?$/, '/');
export const AJ = '20261219000000_ajustes_admin.sql';
export const client = async (database) => { const c = new pg.Client({ host: '127.0.0.1', port: Number(process.env.PGPORT ?? 55961), user: 'postgres', database }); await c.connect(); return c; };
// Os arquivos que vêm antes da admin (até 20261217000000_convite_preview.sql). A admin e a nova 20261218000000 vêm de prova/.
export const files = fs.readdirSync(MIG).filter((f) => f.endsWith('.sql') && f < '20261217100000').sort();
export const applyBase = async (c) => { await c.query(read('04.3-admin.sql')); await c.query(read('04.3-modo_dois_times.sql')); };
// Tudo o que é novo na fase: a admin, a 20261218 nova e a 20261219 (ajustes da revisão).
export const applyNew = async (c) => { await applyBase(c); await c.query(read(MIG + AJ)); };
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
