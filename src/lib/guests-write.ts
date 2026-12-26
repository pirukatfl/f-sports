// Escritas de quem administra (dono, administrador do time e admin), iguais nas duas telas. Só páginas e actions que já
// autenticaram chamam estas funções; permissão, vagas e limites são do banco.
import { guestName, manageGuestError, type GuestResult } from './guests';
import type { createClient } from './supabase/server';

type Db = Awaited<ReturnType<typeof createClient>>;

const fail = (code: string | undefined): GuestResult => ({ ok: false, msg: manageGuestError(code) });

/** Nível do sorteio vindo do navegador; fora da faixa do banco = sem nível. */
const level = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 40 && v <= 99 ? v : null);
const answer = (v: unknown) => (v === 'goal' ? 'goal' : 'line');

export async function writeGuestAdd(db: Db, gameId: string, name: unknown, how: unknown, lvl: unknown): Promise<GuestResult> {
  const clean = guestName(name);
  if (!clean) return fail('22023');
  const { error } = await db.rpc('add_guest', { p_game: gameId, p_name: clean, p_answer: answer(how), p_level: level(lvl) });
  return error ? fail(error.code) : { ok: true, msg: `${clean} entrou na lista.` };
}

export async function writeGuest(db: Db, guestId: string, name: unknown, how: unknown, lvl: unknown): Promise<GuestResult> {
  const clean = guestName(name);
  if (!clean) return fail('22023');
  const { error } = await db.rpc('update_guest', { p_guest: guestId, p_name: clean, p_answer: answer(how), p_level: level(lvl) });
  return error ? fail(error.code) : { ok: true, msg: 'Convidado atualizado.' };
}

export async function writeGuestRemoval(db: Db, guestId: string): Promise<GuestResult> {
  const { error } = await db.rpc('remove_guest', { p_guest: guestId });
  return error ? fail(error.code) : { ok: true, msg: 'Convidado removido.' };
}

export async function writeGuestLink(db: Db, teamId: string, active: unknown, rotate: unknown): Promise<GuestResult> {
  if (typeof active !== 'boolean') return fail(undefined);
  const { error } = await db.rpc('set_guest_link', { p_team: teamId, p_active: active, p_rotate: rotate === true });
  if (error) return fail(error.code);
  return { ok: true, msg: rotate === true ? 'Link trocado. O antigo não vale mais.' : active ? 'Link ligado.' : 'Link desligado.' };
}

/** O link do time (só quem administra lê). Falha ou banco sem a migration = como se nunca tivesse sido ligado. */
export async function readGuestLink(db: Db, teamId: string): Promise<{ token: string; active: boolean } | null> {
  const { data } = await db.from('team_guest_links').select('token, active').eq('team_id', teamId).maybeSingle();
  return (data as { token: string; active: boolean } | null) ?? null;
}
