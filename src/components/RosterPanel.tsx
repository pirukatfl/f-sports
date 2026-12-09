import type { Player } from '@/lib/types';
import { Avatar } from './Avatar';

function Row({ p }: { p: Player }) {
  return (
    <li>
      <span className="num">{p.number ?? '--'}</span>
      <Avatar src={p.avatar_url} name={p.name} />
      <span>{p.name}</span>
      <span className="muted">{p.position ?? '---'}</span>
      <span className="ovr">{p.overall?.toFixed(1) ?? '-'}</span>
    </li>
  );
}

/** Lista do elenco: titulares (slot 1..5) e banco, estilo tela de menu 16-bit. */
export function RosterPanel({ players }: { players: Player[] }) {
  const starters = players.filter((p) => p.slot).sort((a, b) => a.slot! - b.slot!);
  const bench = players.filter((p) => !p.slot);
  return (
    <section className="panel">
      <h2 className="panel-title">ELENCO</h2>
      <ul className="roster">{starters.map((p) => <Row key={p.user_id} p={p} />)}</ul>
      {bench.length > 0 && (
        <>
          <p className="roster-sep">RESERVAS</p>
          <ul className="roster">{bench.map((p) => <Row key={p.user_id} p={p} />)}</ul>
        </>
      )}
    </section>
  );
}
