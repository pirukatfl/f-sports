import { fmt, SOURCE_LABEL } from '@/lib/ratings';
import type { Player } from '@/lib/types';
import { Avatar } from './Avatar';

type Pick = { selectedId?: string | null; onSelect?: (userId: string) => void; disabled?: boolean };

function Row({ p, me, selectedId, onSelect, disabled }: { p: Player; me: boolean } & Pick) {
  const selected = p.user_id === selectedId;
  const cls = [me ? 'me' : '', selected ? 'sel' : ''].filter(Boolean).join(' ') || undefined;
  const content = (
    <>
      <Avatar src={p.avatar_url} name={p.name} />
      {p.name}
      {me && <span className="muted"> (você)</span>}
      {p.role === 'owner' && <span className="tag tag-outline">Dono</span>}
    </>
  );
  return (
    <tr className={cls}>
      <td className="num muted">{p.number != null ? String(p.number).padStart(2, '0') : '--'}</td>
      <td className="label">{p.position ?? '---'}</td>
      <td>
        {onSelect ? (
          <button
            type="button"
            className="pick"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onSelect(p.user_id)}
          >
            {content}
          </button>
        ) : (
          <span className="row" style={{ flexWrap: 'nowrap' }}>{content}</span>
        )}
      </td>
      <td className={`r score${me ? ' accent' : ''}`}>
        <span className="row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap', gap: 'var(--gx)' }}>
          {p.source && (
            <span className="tag tag-outline" title={p.source === 'time' ? 'Média dos colegas' : 'Autoavaliação'}>
              {SOURCE_LABEL[p.source]}
            </span>
          )}
          {fmt(p.overall)}
        </span>
      </td>
    </tr>
  );
}

/** Tabela de elenco: titulares (slot 1..titulares do esporte) e reservas, estilo lista de jogo de futebol 16-bit.
 *  Sem onSelect é só leitura (Server Component, sem hooks); com onSelect cada atleta vira um botão. */
export function RosterPanel({
  players,
  meId,
  selectedId,
  onSelect,
  disabled,
}: { players: Player[]; meId?: string } & Pick) {
  const starters = players.filter((p) => p.slot).sort((a, b) => a.slot! - b.slot!);
  const bench = players.filter((p) => !p.slot);
  const row = (p: Player) => (
    <Row key={p.user_id} p={p} me={p.user_id === meId} selectedId={selectedId} onSelect={onSelect} disabled={disabled} />
  );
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
          {starters.map(row)}
          {bench.length > 0 && (
            <tr className="sep"><td colSpan={4} className="label">Reservas</td></tr>
          )}
          {bench.map(row)}
        </tbody>
      </table>
    </div>
  );
}
