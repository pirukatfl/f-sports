// Prova local da fase 7 (MVP da partida) num PostgreSQL 16 portátil. Nada daqui roda no banco hospedado.
// PGPORT = porta do servidor local (127.0.0.1); MIGDIR = pasta das migrations (padrão: a deste repositório).
// O driver pg vem de um projeto vizinho já instalado; nada é instalado neste repositório.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('C:/Users/iagok/Documents/projetos/lupa-vagas/web/package.json');
const pg = require('pg');
const here = new URL('.', import.meta.url);
export const MIG = (process.env.MIGDIR ?? 'C:/Users/iagok/Documents/projetos/f-sports/supabase/migrations').replace(/\/?$/, '/');
export const NEW = '20261223000000_mvp_da_partida.sql';
export const client = async (database) => {
  const c = new pg.Client({ host: '127.0.0.1', port: Number(process.env.PGPORT), user: 'postgres', database });
  await c.connect();
  return c;
};
export const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
export const migrations = () => fs.readdirSync(MIG).filter((f) => f.endsWith('.sql')).sort();
const stub = () => read(new URL('stub.sql', here)).replace(/create role (\w+) ([^;]*);/g,
  (_, r, o) => `do $r$ begin if not exists (select 1 from pg_roles where rolname='${r}') then create role ${r} ${o}; end if; end $r$;`);
// Banco novo: o stub (papéis e esquemas do Supabase) e depois cada migration, em ordem de nome; a nova por último.
export async function fresh(name, { upTo } = {}) {
  const r = await client('postgres');
  await r.query(`drop database if exists ${name} with (force)`);
  await r.query(`create database ${name}`);
  await r.end();
  const c = await client(name);
  await c.query(stub());
  for (const f of migrations()) {
    if (upTo && f > upTo) break;
    try { await c.query(read(MIG + f)); } catch (e) { throw new Error(f + ': ' + e.message); }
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
// 'ok' ou 'SQLSTATE mensagem'
export const code = async (p) => { try { await p; return 'ok'; } catch (e) { return e.code + ' ' + e.message; } };
export const sqlstate = async (p) => { try { await p; return 'ok'; } catch (e) { return e.code; } };
// A prova usa "um minuto atrás" como início do jogo: perto da meia-noite de Brasília a janela fecharia no meio dela.
export async function waitForSafeClock(c) {
  for (;;) {
    const { rows } = await c.query(`select extract(hour from now() at time zone 'America/Sao_Paulo')::int h, extract(minute from now() at time zone 'America/Sao_Paulo')::int m`);
    const { h, m } = rows[0];
    if (!((h === 23 && m >= 50) || (h === 0 && m < 10))) return;
    await new Promise((r) => setTimeout(r, 30000));
  }
}
