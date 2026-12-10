import { SLOT_POSITION, firstName, spotLabel } from '@/lib/lineup';
import type { Player } from '@/lib/types';
import { Avatar } from './Avatar';

// Posições (x%, y%) dos 5 slots numa formação 1-2-1 atacando para a direita.
const SPOTS: Record<number, [number, number]> = {
  1: [8, 50], 2: [28, 50], 3: [48, 22], 4: [48, 78], 5: [70, 50],
};

/** Campinho com os 5 titulares. Sem onPick é só leitura (Server Component, sem hooks);
 *  com onPick cada slot vira botão: seleciona o ocupante ou é o destino do jogador selecionado. */
export function Pitch({
  players,
  selectedId,
  onPick,
  disabled,
}: {
  players: Player[];
  selectedId?: string | null;
  onPick?: (slot: number) => void;
  disabled?: boolean;
}) {
  const bySlot = new Map(players.filter((p) => p.slot).map((p) => [p.slot!, p]));
  const selected = selectedId ? players.find((p) => p.user_id === selectedId) : undefined;
  const editable = onPick !== undefined;
  const body = (
    <>
      <span className="line mid" />
      <span className="line circle" />
      <span className="line box l" />
      <span className="line box r" />
      {Object.entries(SPOTS).map(([key, [x, y]]) => {
        const slot = Number(key);
        const p = bySlot.get(slot);
        const style = { left: `${x}%`, top: `${y}%` };
        const inner = (
          <>
            {p ? (
              <span className="dot face">
                <Avatar src={p.avatar_url} name={p.name} className="" />
                {p.number != null && <span className="no num">{String(p.number).padStart(2, '0')}</span>}
              </span>
            ) : (
              <span className="dot">{selected ? SLOT_POSITION[slot] : '--'}</span>
            )}
            <span className="name">{p ? firstName(p.name) : 'vago'}</span>
          </>
        );
        if (!editable || (!p && !selected)) {
          return (
            <div key={key} className={`spot${p ? '' : ' empty'}`} style={style}>
              {inner}
            </div>
          );
        }
        const cls = ['spot', p ? '' : 'empty', p && p.user_id === selectedId ? 'sel' : '', selected ? 'target' : '']
          .filter(Boolean)
          .join(' ');
        return (
          <button
            key={key}
            type="button"
            className={cls}
            style={style}
            data-slot={slot}
            aria-pressed={p && p.user_id === selectedId ? true : undefined}
            aria-label={spotLabel(slot, p, selected)}
            disabled={disabled}
            onClick={() => onPick(slot)}
          >
            {inner}
          </button>
        );
      })}
    </>
  );
  // Com botões dentro, role="img" os esconderia de leitores de tela: no modo editável vira grupo.
  return editable ? (
    <div className="pitch" role="group" aria-label="Campinho: titulares">{body}</div>
  ) : (
    <div className="pitch" role="img" aria-label="Campinho com os titulares">{body}</div>
  );
}
