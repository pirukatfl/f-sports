// Regras puras do arrastar e soltar (fase 04.1, D-03). Só import de tipo: os testes do Node carregam este módulo direto.

/** Movimento, em px, a partir do qual o toque vira arraste. */
export const DRAG_START = 8;
/** Faixa, em px, perto da borda da tela em que a página rola sozinha. */
export const EDGE = 48;
/** Quanto a página rola por quadro. */
export const SCROLL_STEP = 8;

/** Vaga (1..15) ou a faixa "Banco". */
export type DropTarget = number | 'banco';

/** Props de quem pode ser arrastado. `from` = vaga atual, null = banco. */
export type DragSource = (id: string, from: number | null) => { onPointerDown: React.PointerEventHandler<HTMLElement> };

export function passed(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) >= DRAG_START;
}

/** Valor de data-drop sob o ponteiro. null = fora de um alvo, ou o lugar onde o jogador já está: soltar aí cancela. */
export function parseDrop(value: string | undefined, from: number | null): DropTarget | null {
  if (value === 'banco') return from === null ? null : 'banco';
  if (value === undefined || !/^([1-9]|1[0-5])$/.test(value)) return null;
  const slot = Number(value);
  return slot === from ? null : slot;
}

/** Rolagem deste quadro. `bottom` = altura da barra inferior (0 no desktop): a faixa de baixo começa acima dela. */
export function edgeStep(y: number, height: number, bottom: number): number {
  if (y < EDGE) return -SCROLL_STEP;
  return y > height - bottom - EDGE ? SCROLL_STEP : 0;
}
