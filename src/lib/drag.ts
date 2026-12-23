// Regras puras do arrastar e soltar (fase 04.1, D-03). Só import de tipo: os testes do Node carregam este módulo direto.

/** Movimento, em px, a partir do qual o toque vira arraste. */
export const DRAG_START = 8;
/** Faixa, em px, perto da borda da tela em que a página rola sozinha. */
export const EDGE = 48;
/** Quanto a página rola por quadro. */
export const SCROLL_STEP = 8;

/** Vaga (1..15) ou a faixa "Banco". */
/** `bancoA` e `bancoB` só existem no sorteio: o banco de reservas de cada time. */
export type DropTarget = number | 'banco' | 'bancoA' | 'bancoB';

/** Props de quem pode ser arrastado. `from` = vaga atual, null = banco. */
export type DragSource = (id: string, from: number | null) => { onPointerDown: React.PointerEventHandler<HTMLElement> };

export function passed(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) >= DRAG_START;
}

/** Valor de data-drop sob o ponteiro. null = fora de um alvo, ou o lugar onde o jogador já está: soltar aí cancela. */
export function parseDrop(value: string | undefined, from: number | null): DropTarget | null {
  if (value === 'bancoA' || value === 'bancoB') return value;
  if (value === 'banco') return from === null ? null : 'banco';
  // 101..115 = vagas do Time B no campinho de dois times (lib/sides).
  if (value === undefined || !/^([1-9]|1[0-5]|10[1-9]|11[0-5])$/.test(value)) return null;
  const slot = Number(value);
  return slot === from ? null : slot;
}

/** Rolagem deste quadro. `bottom` = altura da barra inferior (0 no desktop): a faixa de baixo começa acima dela. */
export function edgeStep(y: number, height: number, bottom: number): number {
  if (y < EDGE) return -SCROLL_STEP;
  return y > height - bottom - EDGE ? SCROLL_STEP : 0;
}

/**
 * Elenco depois da jogada, para mostrar o resultado enquanto salva. Mesma regra de set_lineup_slot: o ocupante vai
 * para o lugar antigo de quem chegou. Quem não mudou continua sendo o mesmo objeto.
 */
export function applyMove<T extends { user_id: string; slot: number | null }>(
  players: readonly T[],
  userId: string,
  slot: number | null,
): T[] {
  const mover = players.find((p) => p.user_id === userId);
  if (!mover) return [...players];
  return players.map((p) => {
    if (p === mover) return { ...p, slot };
    return slot !== null && p.slot === slot ? { ...p, slot: mover.slot } : p;
  });
}

/** Dica sob o campinho durante o arraste. Recebe os primeiros nomes; `role` = sigla sugerida da vaga. */
export function dragHint(h: {
  name: string;
  from: number | null;
  target: DropTarget | null;
  role: string | null;
  occupant: string | null;
}): string {
  if (h.target === null) return `Solte numa vaga${h.from === null ? '' : ' ou no banco'}. Solte fora para cancelar.`;
  if (h.target === 'banco') return `Mandar ${h.name} para o banco.`;
  if (h.target === 'bancoA' || h.target === 'bancoB') return `Mandar ${h.name} para o banco do Time ${h.target === 'bancoA' ? 'A' : 'B'}.`;
  if (h.occupant !== null) return `Trocar ${h.name} com ${h.occupant}.`;
  return `Soltar ${h.name} no slot ${h.target}${h.role ? ` · ${h.role}` : ''}.`;
}
