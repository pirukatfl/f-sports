// Regras puras da escalação (fase 2). Só import de tipo: este módulo é carregado direto pelo Node nos testes.
import type { Player, Position } from './types';

/** Resultado da Server Action moveToSlot. `gone` = o jogador saiu do time enquanto estava selecionado. */
export type LineupResult = { ok: true } | { ok: false; error: string; gone?: boolean };

/** Posição sugerida por cada slot (D-04). */
export const SLOT_POSITION: Record<number, Position> = { 1: 'GOL', 2: 'FIX', 3: 'ALA', 4: 'ALA', 5: 'PIV' };
export const SLOTS = [1, 2, 3, 4, 5] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID.test(v);
}

/** null = banco; 1..5 = titular; undefined = inválido. */
export function parseSlot(v: unknown): number | null | undefined {
  if (v === null) return null;
  if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5) return v;
  return undefined;
}

const GENERIC = 'Não foi possível salvar. Verifique a conexão e tente de novo.';
// Map (e não objeto) para que chaves como '__proto__' nunca encontrem nada.
const ERRORS = new Map<string, string>([
  ['42501', 'Só o dono do time pode mudar a escalação.'],
  ['P0002', 'Esse jogador não está mais no time. A lista foi atualizada.'],
  ['23514', 'O número vai de 1 a 99.'],
]);

/** Texto fixo em pt-BR para um código SQLSTATE; nunca devolve texto do banco. */
export function lineupError(code: string | undefined): string {
  return (code !== undefined && ERRORS.get(code)) || GENERIC;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

/** Contagem de reservas, sem contar o jogador selecionado. */
export function benchLabel(players: Player[], selectedId: string): string {
  const n = players.filter((p) => p.slot == null && p.user_id !== selectedId).length;
  return n === 0 ? 'vazio' : n === 1 ? '1 reserva' : `${n} reservas`;
}

/** Texto de sucesso, calculado do estado ANTES da jogada, com a mesma regra de set_lineup_slot (D-03). */
export function describeMove(players: Player[], userId: string, slot: number | null): string {
  const mover = players.find((p) => p.user_id === userId);
  const first = firstName(mover?.name ?? '');
  if (slot === null) return `${first} foi para o banco.`;
  const occupant = players.find((p) => p.slot === slot && p.user_id !== userId);
  if (!occupant) return `${first} no slot ${slot}.`;
  const firstQ = firstName(occupant.name);
  const old = mover?.slot ?? null;
  return old === null
    ? `Troca feita: ${first} no slot ${slot}, ${firstQ} no banco.`
    : `Troca feita: ${first} no slot ${slot}, ${firstQ} no slot ${old}.`;
}
