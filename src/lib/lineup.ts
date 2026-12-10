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

export const POSITIONS: readonly Position[] = ['GOL', 'FIX', 'ALA', 'PIV'];

/** Posição válida ou null. Pertinência em array, nunca busca por chave de objeto ('__proto__', 'toString'). */
export function parsePosition(v: unknown): Position | null {
  return typeof v === 'string' ? (POSITIONS.find((p) => p === v) ?? null) : null;
}

/** Número da camisa digitado: null = vazio (tira o número); 1..99; undefined = inválido. Só dígitos ASCII. */
export function parseNumber(v: unknown): number | null | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  if (t === '') return null;
  if (!/^[0-9]{1,2}$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 1 && n <= 99 ? n : undefined;
}

/** Erro de número repetido no time (D-05). */
export function numberTaken(name: string): string {
  return `Número já usado por ${name}. Escolha outro.`;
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

/** Linha "Agora" do painel (UI-SPEC §6). */
export function nowLine(p: Player): string {
  const where = p.slot ? `slot ${p.slot}` : 'banco';
  return `Agora: ${where} · ${p.position ?? 'sem posição'} · ${p.number != null ? `nº ${p.number}` : 'sem número'}`;
}

/** Nome acessível de um slot do campinho. */
export function spotLabel(slot: number, occupant: Player | undefined, selected: Player | undefined): string {
  const role = SLOT_POSITION[slot];
  if (!selected) {
    if (!occupant) return `Slot ${slot}, ${role}: vago.`;
    const num = occupant.number != null ? `, número ${occupant.number}` : '';
    return `Slot ${slot}, ${role}: ${occupant.name}${num}. Selecionar.`;
  }
  if (!occupant) return `Mandar ${selected.name} para o slot ${slot}, ${role} (vago).`;
  if (occupant.user_id === selected.user_id) return `Slot ${slot}, ${role}: ${occupant.name}, selecionado.`;
  return `Mandar ${selected.name} para o slot ${slot}, ${role}. Troca com ${occupant.name}.`;
}

/** Nome acessível de um botão de destino do painel (null = banco). */
export function destLabel(players: Player[], selected: Player, slot: number | null): string {
  const first = firstName(selected.name);
  const where = slot === null ? 'Banco' : `Slot ${slot}, ${SLOT_POSITION[slot]}`;
  if ((selected.slot ?? null) === slot) return `${where}, onde ${first} está.`;
  if (slot === null) return `Banco, ${benchLabel(players, selected.user_id)}.`;
  const occupant = players.find((p) => p.slot === slot);
  return occupant ? `${where}, ocupado por ${firstName(occupant.name)}. Troca de lugar.` : `${where}, vago.`;
}

/** Dica sob o campinho para o dono (UI-SPEC §7). */
export function ownerHint(players: Player[], selected: Player | undefined): string {
  if (selected) return `Escolha o destino de ${firstName(selected.name)}: um slot do campinho ou o banco.`;
  if (players.length <= 1) return 'Só você no elenco por enquanto. Chame a pelada com o link de convite.';
  if (!players.some((p) => p.slot)) return 'Nenhum titular ainda. Escolha um jogador e mande para um slot.';
  return 'Escolha um jogador no campinho ou no elenco para escalar.';
}
