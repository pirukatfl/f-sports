'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { isUuid, lineupError, parseSlot, type LineupResult } from '@/lib/lineup';

/** Manda o jogador para um slot (1..5) ou para o banco (null). Troca com o ocupante numa única chamada ao banco. */
export async function moveToSlot(teamId: string, userId: string, slot: number | null): Promise<LineupResult> {
  const supabase = await createClient();
  // Server Actions são endpoints POST públicos: autentica aqui, sem confiar no isOwner da página.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: lineupError('42501') };

  const s = parseSlot(slot);
  if (!isUuid(teamId) || !isUuid(userId) || s === undefined) return { ok: false, error: lineupError(undefined) };

  // Argumentos nomeados iguais aos parâmetros do SQL. O dono é checado dentro da função (RLS/42501).
  const { error } = await supabase.rpc('set_lineup_slot', { p_team: teamId, p_user: userId, p_slot: s });
  if (error) {
    if (error.code === 'P0002') {
      revalidatePath(`/times/${teamId}`);
      return { ok: false, error: lineupError(error.code), gone: true };
    }
    return { ok: false, error: lineupError(error.code) };
  }

  revalidatePath(`/times/${teamId}`);
  return { ok: true };
}
