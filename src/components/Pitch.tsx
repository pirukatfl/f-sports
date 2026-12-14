import { courtMarks, shapeOf } from '@/lib/courts';
import { columnsOf, depthOf, duoSpots, formationSpots, isDense, pitchLabel, previewLabel } from '@/lib/formation';
import type { DragSource, DropTarget } from '@/lib/drag';
import { firstName, spotLabel } from '@/lib/lineup';
import type { PitchShape, Player } from '@/lib/types';
import { Avatar } from './Avatar';

/** Campinho genérico (D-06): vagas calculadas da formação do esporte, atacando para a direita.
 *  Sem onPick é só leitura (Server Component, sem hooks); com onPick cada vaga vira botão: seleciona o ocupante
 *  ou é o destino do jogador selecionado. Com dnd (só o dono) as vagas ocupadas também podem ser arrastadas.
 *  Com preview desenha só as vagas (prévia do admin). Com teams desenha um sorteio, sempre só leitura: players é o
 *  Time A (vermelho); away é o Time B (azul, espelhado à direita) ou null para um time só no campinho inteiro.
 *  Cor e traços vêm de `shape` (lib/courts.ts + `.pitch.<desenho>` no CSS). */
export function Pitch({
  lines,
  goalkeeper,
  shape,
  suggest,
  players,
  selectedId,
  onPick,
  disabled,
  dnd,
  preview,
  teams,
  label,
}: {
  lines: number[];
  goalkeeper: boolean;
  shape: PitchShape;
  suggest: Record<number, string | null>;
  players: Player[];
  selectedId?: string | null;
  onPick?: (slot: number) => void;
  disabled?: boolean;
  dnd?: { sourceProps: DragSource; draggingId: string | null; over: DropTarget | null; savingIds: string[] };
  preview?: boolean;
  teams?: { away: Player[] | null };
  label?: string;
}) {
  const spots = formationSpots(lines, goalkeeper);
  const dense = isDense(lines, goalkeeper);
  // Cada desenho tem a própria classe (cor e traços no CSS); um valor desconhecido vira a quadra.
  const court = shapeOf(shape);
  const cls = ['pitch', court, dense ? 'dense' : ''].filter(Boolean).join(' ');
  const style = dense ? ({ '--depth': depthOf(lines, goalkeeper) } as React.CSSProperties) : undefined;
  // Esportes de rede: um time = a metade dele (rede na borda direita); dois times = rede no meio.
  const marks = courtMarks(court, teams !== undefined && teams.away !== null).map((m) => <span key={m} className={`line ${m}`} />);
  // Sigla sugerida da vaga ou, sem sugestão, o número da vaga.
  const hint = (slot: number) => suggest[slot] ?? <span className="num">{slot}</span>;

  if (preview) {
    return (
      <div className={cls} style={style} role="img" aria-label={label ?? previewLabel(lines, goalkeeper)}>
        {marks}
        {spots.map(([x, y], i) => (
          <div key={i + 1} className="spot empty" style={{ left: `${x}%`, top: `${y}%` }}>
            <span className="dot">{hint(i + 1)}</span>
            <span className="name">Vaga {i + 1}</span>
          </div>
        ))}
      </div>
    );
  }

  const inSlots = (ps: Player[]) => new Map(ps.filter((p) => p.slot).map((p) => [p.slot!, p]));
  const face = (p: Player | undefined, vacant: React.ReactNode) => (
    <>
      {p ? (
        <span className="dot face">
          <Avatar src={p.avatar_url} name={p.name} className="" />
          {p.number != null && <span className="no num">{String(p.number).padStart(2, '0')}</span>}
        </span>
      ) : (
        <span className="dot">{vacant}</span>
      )}
      <span className="name">{p ? firstName(p.name) : 'vago'}</span>
    </>
  );

  if (teams) {
    const side = (ps: Player[], color: 'home' | 'away', at: [number, number][]) => {
      const taken = inSlots(ps);
      return at.map(([x, y], i) => {
        const p = taken.get(i + 1);
        return (
          <div key={`${color}${i + 1}`} className={`spot ${p ? color : 'empty'}`} style={{ left: `${x}%`, top: `${y}%` }}>
            {face(p, '--')}
          </div>
        );
      });
    };
    if (teams.away === null) {
      return (
        <div className={cls} style={style} role="img" aria-label={label}>
          {marks}
          {side(players, 'home', spots)}
        </div>
      );
    }
    const size = { '--cols': 2 * columnsOf(lines, goalkeeper).length, '--depth': depthOf(lines, goalkeeper) } as React.CSSProperties;
    return (
      <div className="pitch-scroll">
        <div className={`pitch duo dense ${court}`} style={size} role="img" aria-label={label}>
          {marks}
          {side(players, 'home', duoSpots(lines, goalkeeper, 'a'))}
          {side(teams.away, 'away', duoSpots(lines, goalkeeper, 'b'))}
        </div>
      </div>
    );
  }

  const bySlot = inSlots(players);
  const selected = selectedId ? players.find((p) => p.user_id === selectedId) : undefined;
  const editable = onPick !== undefined;
  const draggingId = dnd?.draggingId ?? null;
  const choosing = selected !== undefined || draggingId !== null;
  const body = (
    <>
      {marks}
      {spots.map(([x, y], i) => {
        const slot = i + 1;
        const p = bySlot.get(slot);
        const pos = { left: `${x}%`, top: `${y}%` };
        const inner = face(p, choosing ? hint(slot) : '--');
        if (!editable) {
          return (
            <div key={slot} className={`spot${p ? '' : ' empty'}`} style={pos}>
              {inner}
            </div>
          );
        }
        const lifting = p !== undefined && p.user_id === draggingId;
        const spotCls = [
          'spot',
          p ? '' : 'empty',
          p && p.user_id === selectedId ? 'sel' : '',
          choosing && !lifting ? 'target' : '',
          p && dnd ? 'dnd' : '',
          lifting ? 'lifting' : '',
          dnd?.over === slot ? 'over' : '',
          p && dnd?.savingIds.includes(p.user_id) ? 'saving' : '',
        ]
          .filter(Boolean)
          .join(' ');
        // Sem ninguém selecionado, a vaga vazia não é botão, mas recebe quem for arrastado até ela (data-drop).
        if (!p && !selected) {
          return (
            <div key={slot} className={spotCls} style={pos} data-drop={slot}>
              {inner}
            </div>
          );
        }
        return (
          <button
            key={slot}
            type="button"
            className={spotCls}
            style={pos}
            data-slot={slot}
            data-drop={slot}
            aria-pressed={p && p.user_id === selectedId ? true : undefined}
            aria-label={spotLabel(slot, suggest[slot] ?? null, p, selected)}
            disabled={disabled}
            onClick={() => onPick(slot)}
            {...(p && dnd?.sourceProps(p.user_id, slot))}
          >
            {inner}
          </button>
        );
      })}
    </>
  );
  // Com botões dentro, role="img" os esconderia de leitores de tela: no modo editável vira grupo.
  return editable ? (
    <div className={cls} style={style} role="group" aria-label="Campinho: titulares">{body}</div>
  ) : (
    <div className={cls} style={style} role="img" aria-label={label ?? pitchLabel(lines, goalkeeper)}>{body}</div>
  );
}
