import type { Player } from '@/lib/types';

// Posições (x%, y%) dos 5 slots numa formação 1-2-1 (goleiro embaixo).
const SPOTS: Record<number, [number, number]> = {
  1: [50, 88], 2: [50, 68], 3: [20, 50], 4: [80, 50], 5: [50, 28],
};

/** Quadra de futsal com os 5 titulares. */
export function Pitch({ players }: { players: Player[] }) {
  const bySlot = new Map(players.filter((p) => p.slot).map((p) => [p.slot!, p]));
  return (
    <section className="panel">
      <h2 className="panel-title">ESCALAÇÃO</h2>
      <div className="pitch">
        {Object.entries(SPOTS).map(([slot, [x, y]]) => {
          const p = bySlot.get(Number(slot));
          return (
            <div key={slot} className={`spot${p ? '' : ' empty'}`} style={{ left: `${x}%`, top: `${y}%` }}>
              <div className="shirt">{p?.number ?? ''}</div>
              <div>{p ? p.name.split(' ')[0] : '---'}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
