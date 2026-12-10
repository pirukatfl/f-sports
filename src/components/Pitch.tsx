import type { Player } from '@/lib/types';
import { Avatar } from './Avatar';

// Posições (x%, y%) dos 5 slots numa formação 1-2-1 atacando para a direita.
const SPOTS: Record<number, [number, number]> = {
  1: [8, 50], 2: [28, 50], 3: [48, 22], 4: [48, 78], 5: [70, 50],
};

/** Campinho com os 5 titulares. */
export function Pitch({ players }: { players: Player[] }) {
  const bySlot = new Map(players.filter((p) => p.slot).map((p) => [p.slot!, p]));
  return (
    <div className="pitch" role="img" aria-label="Campinho com os titulares">
      <span className="line mid" />
      <span className="line circle" />
      <span className="line box l" />
      <span className="line box r" />
      {Object.entries(SPOTS).map(([slot, [x, y]]) => {
        const p = bySlot.get(Number(slot));
        return (
          <div key={slot} className={`spot${p ? '' : ' empty'}`} style={{ left: `${x}%`, top: `${y}%` }}>
            {p ? (
              <span className="dot face">
                <Avatar src={p.avatar_url} name={p.name} className="" />
                {p.number != null && <span className="no num">{String(p.number).padStart(2, '0')}</span>}
              </span>
            ) : (
              <span className="dot">--</span>
            )}
            <span className="name">{p ? p.name.split(' ')[0] : 'vago'}</span>
          </div>
        );
      })}
    </div>
  );
}
