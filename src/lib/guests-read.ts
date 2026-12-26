import { cache } from 'react';
import { createClient } from './supabase/server';
import type { GuestGame } from './guests';

/**
 * O que o link público mostra agora. `error` = código curto de guestError: link desligado, sem jogo, conta bloqueada…
 * PGRST202 (banco sem a migration) e token que não é uuid contam como link que não vale.
 */
export const readGuestGame = cache(async (token: string): Promise<{ game: GuestGame } | { error: string }> => {
  const db = await createClient();
  const { data, error } = await db.rpc('guest_game', { p_token: token });
  if (error) {
    if (error.code === 'PGRST202' || error.code === '22P02') return { error: 'link' };
    if (['P0002', 'PT410', '42501'].includes(error.code)) return { error: error.code === 'P0002' ? 'link' : error.code === 'PT410' ? 'sem-jogo' : 'bloqueado' };
    throw new Error('convidado: leitura falhou');
  }
  const game = (data as GuestGame[] | null)?.[0];
  return game ? { game } : { error: 'sem-jogo' };
});
