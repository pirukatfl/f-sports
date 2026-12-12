import { depthOf, formationSpots, isDense, pitchLabel, previewLabel } from '@/lib/formation';
import type { DragSource, DropTarget } from '@/lib/drag';
import { firstName, spotLabel } from '@/lib/lineup';
import type { PitchShape, Player } from '@/lib/types';
import { Avatar } from './Avatar';

/** Campinho genérico (D-06): vagas calculadas da formação do esporte, atacando para a direita.
 *  Sem onPick é só leitura (Server Component, sem hooks); com onPick cada vaga vira botão: seleciona o ocupante
 *  ou é o destino do jogador selecionado. Com dnd (só o dono) as vagas ocupadas também podem ser arrastadas.
 *  Com preview desenha só as vagas (prévia do admin). */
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
  label?: string;
}) {
  const spots = formationSpots(lines, goalkeeper);
  const dense = isDense(lines, goalkeeper);
  const cls = ['pitch', shape === 'campo' ? 'campo' : '', dense ? 'dense' : ''].filter(Boolean).join(' ');
  const style = dense ? ({ '--depth': depthOf(lines, goalkeeper) } as React.CSSProperties) : undefined;
  const marks = (
    <>
      <span className="line mid" />
      <span className="line circle" />
      <span className="line box l" />
      <span className="line box r" />
      {shape === 'campo' && (
        <>
          <span className="line goal l" />
          <span className="line goal r" />
        </>
      )}
    </>
  );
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

  const bySlot = new Map(players.filter((p) => p.slot).map((p) => [p.slot!, p]));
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
        const inner = (
          <>
            {p ? (
              <span className="dot face">
                <Avatar src={p.avatar_url} name={p.name} className="" />
                {p.number != null && <span className="no num">{String(p.number).padStart(2, '0')}</span>}
              </span>
            ) : (
              <span className="dot">{choosing ? hint(slot) : '--'}</span>
            )}
            <span className="name">{p ? firstName(p.name) : 'vago'}</span>
          </>
        );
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
