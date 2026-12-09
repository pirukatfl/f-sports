import type { Player } from '@/lib/types';
import { Avatar } from './Avatar';

function Row({ p, me }: { p: Player; me: boolean }) {
  return (
    <tr className={me ? 'me' : undefined}>
      <td className="num muted">{p.number != null ? String(p.number).padStart(2, '0') : '--'}</td>
      <td className="label">{p.position ?? '---'}</td>
      <td>
        <span className="row" style={{ flexWrap: 'nowrap' }}>
          <Avatar src={p.avatar_url} name={p.name} />
          {p.name}{me && <span className="muted"> (você)</span>}
        </span>
      </td>
      <td className={`r score${me ? ' accent' : ''}`}>{p.overall?.toFixed(1) ?? '-'}</td>
    </tr>
  );
}

/** Tabela de elenco: titulares (slot 1..5) e reservas, estilo lista de jogo de futebol 16-bit. */
export function RosterPanel({ players, meId }: { players: Player[]; meId?: string }) {
  const starters = players.filter((p) => p.slot).sort((a, b) => a.slot! - b.slot!);
  const bench = players.filter((p) => !p.slot);
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Pos</th>
            <th scope="col">Atleta</th>
            <th scope="col" className="r" style={{ color: 'var(--on-surface)' }}>Média</th>
          </tr>
        </thead>
        <tbody>
          {starters.map((p) => <Row key={p.user_id} p={p} me={p.user_id === meId} />)}
          {bench.length > 0 && (
            <tr className="sep"><td colSpan={4} className="label">Reservas</td></tr>
          )}
          {bench.map((p) => <Row key={p.user_id} p={p} me={p.user_id === meId} />)}
        </tbody>
      </table>
    </div>
  );
}
