'use server';

// Actions da noite de pelada (fase 14), usadas pelo time e pelo /admin: quem pode o quê é decidido no banco.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { BLOCKED_PATH, isBlockedNow } from '@/lib/blocked';
import { isUuid } from '@/lib/lineup';
import { nightError, type NightEvent, type NightRules, type NightState } from '@/lib/night';
import type { Sent } from '@/lib/night-queue';
import { readNight, writeEndNight, writeEvents, writeNight, writeRules, writeTake, type NewSide } from '@/lib/night-write';
import { SESSION_EXPIRED } from '@/lib/ratings';
import { createClient } from '@/lib/supabase/server';
import type { TeamResult } from '@/lib/team';

async function signedIn() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user && (await isBlockedNow(supabase))) redirect(BLOCKED_PATH);
  return user && supabase;
}

/** Autentica, confere os ids e, em qualquer desfecho, atualiza as telas do time. */
async function change(teamId: string, id: string, write: (db: NonNullable<Awaited<ReturnType<typeof signedIn>>>) => Promise<TeamResult>): Promise<TeamResult> {
  const db = await signedIn();
  if (!db) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || !isUuid(id)) return { ok: false, msg: nightError('22023') };
  const result = await write(db);
  revalidatePath(`/times/${teamId}`);
  revalidatePath(`/admin/times/${teamId}`);
  return result;
}

export async function buildNight(teamId: string, gameId: string, sides: NewSide[], presence: string) {
  return change(teamId, gameId, (db) => writeNight(db, gameId, sides, presence));
}

export async function saveNightRules(teamId: string, rules: NightRules) {
  return change(teamId, teamId, (db) => writeRules(db, teamId, rules));
}

export async function takeBoard(teamId: string, gameId: string) {
  return change(teamId, gameId, (db) => writeTake(db, gameId));
}

export async function finishNight(teamId: string, gameId: string) {
  return change(teamId, gameId, (db) => writeEndNight(db, gameId));
}

/** Correção pela tela de gestão: assume o placar (o operador anterior deixa de mandar) e aplica os eventos. */
export async function correctNight(teamId: string, gameId: string, events: NightEvent[]): Promise<TeamResult> {
  return change(teamId, gameId, async (db) => {
    // Dizer o autor de um gol não precisa tomar o placar de quem está marcando.
    const onlyAuthor = events.every((e) => e.kind === 'author');
    if (!onlyAuthor) {
      const taken = await writeTake(db, gameId);
      if (!taken.ok) return taken;
    }
    const now = new Date().toISOString();
    const sent = await writeEvents(db, gameId, events.map((e) => ({ ...e, at: now })));
    return sent.ok && sent.rejected.length === 0 ? { ok: true, msg: onlyAuthor ? 'Gol atualizado.' : 'Placar corrigido.' } : { ok: false, msg: nightError(undefined) };
  });
}

/** Modo quadra: manda um lote de toques. Sem revalidar a cada gol. */
export async function sendNight(gameId: string, events: NightEvent[]): Promise<Sent> {
  const db = await signedIn();
  if (!db) return { ok: false, final: false };
  if (!isUuid(gameId) || !Array.isArray(events) || events.length > 100) return { ok: false, final: true };
  return writeEvents(db, gameId, events);
}

export async function loadNight(gameId: string): Promise<NightState | null> {
  const db = await signedIn();
  if (!db || !isUuid(gameId)) throw new Error('noite: leitura falhou');
  return readNight(db, gameId);
}
