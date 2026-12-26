import type { DragSource } from '@/lib/drag';
import { PAY } from '@/lib/payments';
import { fmt, SOURCE_LABEL } from '@/lib/ratings';
import type { Player } from '@/lib/types';
import type { RosterPay } from './useRosterPay';
import type { RosterPresence } from './useRosterPresence';
import { AnswerMark } from './AnswerMark';
import { Avatar } from './Avatar';
import { WithClub } from './ClubFlag';
import { CROWN_LABEL, Crowned } from './Crown';

type Pick = { selectedId?: string | null; onSelect?: (userId: string) => void; disabled?: boolean };
type Grip = { sourceProps: DragSource; liftingId: string | null; disabled?: boolean };

function Row({ p, me, selectedId, onSelect, disabled, grip, presence, pay }: { p: Player; me: boolean; grip?: Grip; presence?: RosterPresence; pay?: RosterPay } & Pick) {
  const due = pay?.rows.get(p.user_id);
  const reply = presence?.answers.get(p.user_id);
  const selected = p.user_id === selectedId;
  const cls = [me ? 'me' : '', selected ? 'sel' : '', grip?.liftingId === p.user_id ? 'lifting' : ''].filter(Boolean).join(' ') || undefined;
  const content = (
    <>
      {p.crown ? <WithClub club={p.club}><Crowned src={p.avatar_url} name={p.name} kind="partida" label={CROWN_LABEL} /></WithClub> : <Avatar src={p.avatar_url} name={p.name} club={p.club} />}
      {p.name}
      {me && <span className="muted"> (você)</span>}
      {p.role === 'owner' && <span className="tag tag-outline">Dono</span>}
      {p.role === 'manager' && <span className="tag tag-outline">Admin do time</span>}
    </>
  );
  return (
    <tr className={cls}>
      {grip && (
        <td style={{ padding: 0 }}>
          {/* Só ponteiro: teclado e leitor de tela usam o botão com o nome do atleta, ao lado. */}
          <button
            type="button"
            className="grip"
            tabIndex={-1}
            aria-hidden="true"
            disabled={grip.disabled}
            onClick={(e) => {
              // Toque sem arrastar = tocar no nome; o foco vai para lá, e não para um botão oculto do leitor de tela.
              e.currentTarget.closest('tr')?.querySelector<HTMLElement>('.pick')?.focus();
              onSelect?.(p.user_id);
            }}
            {...grip.sourceProps(p.user_id, p.slot)}
          >
            <svg width="12" height="16" viewBox="0 0 12 16" fill="currentColor">
              <path d="M0 0h4v4H0zM8 0h4v4H8zM0 6h4v4H0zM8 6h4v4H8zM0 12h4v4H0zM8 12h4v4H8z" />
            </svg>
          </button>
        </td>
      )}
      <td className="numero num muted">{p.number != null ? String(p.number).padStart(2, '0') : '--'}</td>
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
      {presence && (
        <td className="vai">
          <span className="row" style={{ flexWrap: 'nowrap', justifyContent: 'center', gap: 'var(--gx)' }}>
            {presence.canMark && (
              <label className="row" style={{ flex: 'none', minWidth: 44, minHeight: 44, justifyContent: 'center' }}>
                <input
                  type="checkbox"
                  style={{ width: 24, height: 24 }}
                  aria-label={`${p.name} vai`}
                  checked={reply !== undefined && reply.answer !== 'out'}
                  disabled={presence.pending}
                  onChange={(e) => presence.mark(p, e.target.checked ? 'line' : 'out')}
                />
              </label>
            )}
            <AnswerMark answer={reply?.answer} />
            {!!reply?.wait && <span className="tag tag-soft num" title="Na lista de espera">{`${reply.wait}º`}</span>}
          </span>
        </td>
      )}
      {pay && (
        <td className="vai">
          {due?.state === 'owes' ? (
            <label className="row" style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}>
              <input
                type="checkbox"
                style={{ width: 24, height: 24 }}
                aria-label={`${p.name} pagou`}
                checked={due.paid}
                disabled={pay.game.closed || pay.pending}
                onChange={(e) => pay.mark(p, e.target.checked)}
              />
            </label>
          ) : (
            <span
              className="muted small"
              title={due?.state === 'free' ? PAY.freeTitle : due?.state === 'monthly' ? 'Mensalista: paga pela mensalidade' : 'Não deve neste jogo'}
            >
              {due?.state === 'free' ? PAY.free : due?.state === 'monthly' ? 'Mensal' : '—'}
            </span>
          )}
        </td>
      )}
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
 *  Sem onSelect é só leitura (Server Component, sem hooks); com onSelect cada atleta vira um botão.
 *  Com grip (só o dono) cada linha ganha uma alça de arrastar; o resto da linha continua rolando a página. */
export function RosterPanel({
  players,
  meId,
  selectedId,
  onSelect,
  disabled,
  grip,
  presence,
  pay,
}: { players: Player[]; meId?: string; grip?: Grip; presence?: RosterPresence; pay?: RosterPay } & Pick) {
  const starters = players.filter((p) => p.slot).sort((a, b) => a.slot! - b.slot!);
  const bench = players.filter((p) => !p.slot);
  const row = (p: Player) => (
    <Row
      key={p.user_id}
      p={p}
      me={p.user_id === meId}
      selectedId={selectedId}
      onSelect={onSelect}
      disabled={disabled}
      grip={grip}
      presence={presence}
      pay={pay}
    />
  );
  return (
    <>
    {presence && <p className="muted num" style={{ marginBottom: 'var(--gs)' }}>{`Quem vai no jogo: ${presence.summary}`}</p>}
    {pay && (
      <div className="stack-xs" style={{ marginBottom: 'var(--gs)' }}>
        <div className="row between" style={{ flexWrap: 'wrap' }}>
          <span className="muted num">{`Pagou · jogo de ${pay.game.label}`}</span>
          {pay.game.closed ? (
            <span className="tag tag-soft">{PAY.closed}</span>
          ) : (
            <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} aria-disabled={pay.pending || undefined} onClick={pay.close}>
              {PAY.closeBilling}
            </button>
          )}
        </div>
        {pay.older > 0 && <p className="muted small">{`${pay.older === 1 ? '1 jogo anterior ainda tem' : `${pay.older} jogos anteriores ainda têm`} cobrança aberta: veja na Gestão.`}</p>}
      </div>
    )}
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            {grip && <th scope="col" style={{ width: 44 }}><span className="sr-only">Arrastar</span></th>}
            <th scope="col" className="numero">#</th>
            <th scope="col">Pos</th>
            <th scope="col">Atleta</th>
            {presence && <th scope="col" className="r">Vai</th>}
            {pay && <th scope="col" className="r">{PAY.columnTitle}</th>}
            <th scope="col" className="r" style={{ color: 'var(--on-surface)' }}>Média</th>
          </tr>
        </thead>
        <tbody>
          {starters.map(row)}
          {bench.length > 0 && (
            <tr className="sep"><td colSpan={4 + (grip ? 1 : 0) + (presence ? 1 : 0) + (pay ? 1 : 0)} className="label">Reservas</td></tr>
          )}
          {bench.map(row)}
        </tbody>
      </table>
    </div>
    </>
  );
}
