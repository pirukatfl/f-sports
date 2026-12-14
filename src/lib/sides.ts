import type { Player } from '@/lib/types';

// Time A e Time B na escalação (migration dois_times). A vaga do Time B é guardada como vaga + 100 só dentro da tela:
// assim cada titular tem um número de vaga único e as regras de troca, arraste e texto continuam as mesmas.
export const SIDE_STEP = 100;

/** Vaga do banco de dados + lado (1 = Time A, 2 = Time B) -> vaga da tela. */
export function encSlot(slot: number | null, side: number | null | undefined): number | null {
  return slot === null ? null : slot + (side === 2 ? SIDE_STEP : 0);
}

/** Vaga da tela -> vaga do banco de dados + lado. */
export function decSlot(v: number): { slot: number; side: 1 | 2 } {
  return v > SIDE_STEP ? { slot: v - SIDE_STEP, side: 2 } : { slot: v, side: 1 };
}

/** Jogador com o lado do titular (1 = Time A, 2 = Time B); quem está no banco ignora o lado. */
export type SidedPlayer = Player & { side: 1 | 2 };
