import { courtMarks, shapeOf } from '@/lib/courts';
import { columnsOf, depthOf, duoSpots, formationSpots, isDense, pitchLabel, previewLabel } from '@/lib/formation';
import type { DragSource, DropTarget } from '@/lib/drag';
import { firstName, spotLabel } from '@/lib/lineup';
import type { PitchShape, Player } from '@/lib/types';
import { Avatar } from './Avatar';
import { Crown } from './Crown';
import { fmt } from '@/lib/ratings';
import { Pitch3D, type Spot3D } from './Pitch3D';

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
  duo,
  label,
  enter,
  badge = 'number',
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
  /** Editável com os dois times no mesmo campinho: o Time B usa as vagas 101 em diante (lib/sides). */
  duo?: boolean;
  label?: string;
  /** Entrada em campo (fase 6, D-07/D-09): os jogadores caem nas vagas em onda, do gol para o ataque.
   *  Só no sorteio novo e na placa do login; quem usa remonta o campinho (key) para repetir. */
  enter?: boolean;
  /** O que vai na etiqueta do jogador: o número da camisa (escalação) ou a pontuação (sorteio). */
  badge?: 'number' | 'score';
}) {
  const spots = formationSpots(lines, goalkeeper);
  const dense = isDense(lines, goalkeeper);
  // Cada desenho tem a própria classe (cor e traços no CSS); um valor desconhecido vira a quadra.
  const court = shapeOf(shape);
  const cls = ['pitch', court, dense ? 'dense' : '', enter ? 'enter' : ''].filter(Boolean).join(' ');
  // Posição da vaga (--x ao longo do campo, --y de lado a lado: o CSS deita o campinho no desktop e o põe em pé no
  // celular) e a ordem dela na onda (--i, do gol para o ataque; CSS "Movimento").
  const place = (x: number, y: number, i: number) => ({ '--x': `${x}%`, '--y': `${y}%`, '--i': i }) as React.CSSProperties;
  const style = { '--cols': columnsOf(lines, goalkeeper).length, '--depth': depthOf(lines, goalkeeper) } as React.CSSProperties;
  // Esportes de rede: um time = a metade dele (rede na borda direita); dois times (sorteio com away ou editável com duo)
  // = rede no meio. É aqui, e só aqui, que se decide "dois times na tela".
  const two = duo === true || (teams !== undefined && teams.away !== null);
  const marks = courtMarks(court, two).map((m) => <span key={m} className={`line ${m}`} />);
  // Leitura com gente: a cena 3D por cima (FS-19), com o campinho de CSS embaixo como reserva. Editável e prévia ficam em CSS.
  const seed = (id: string) => [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const spot3d = (at: [number, number], p: Player | undefined, side: Spot3D['side']): Spot3D => ({
    x: at[0], y: at[1], side, vacant: !p, photo: p?.avatar_url ?? null, crown: Boolean(p?.crown), seed: p ? seed(p.user_id) : 0,
    name: p ? firstName(p.name) : '',
    tag: !p ? null : badge === 'score' ? fmt(p.overall) : p.number != null ? String(p.number).padStart(2, '0') : null,
  });
  const liveEdit = (node: React.ReactNode, spots3d: Spot3D[]) => (
    <Pitch3D shape={court} two={two} spots={spots3d} interactive>{node}</Pitch3D>
  );
  const live = (node: React.ReactNode, spots3d: Spot3D[]) =>
    spots3d.some((s) => !s.vacant) ? <Pitch3D shape={court} two={two} spots={spots3d}>{node}</Pitch3D> : node;
  // Sigla sugerida da vaga ou, sem sugestão, o número da vaga.
  const hint = (slot: number) => suggest[slot] ?? <span className="num">{slot}</span>;

  if (preview) {
    return (
      <div className={cls} style={style} role="img" aria-label={label ?? previewLabel(lines, goalkeeper)}>
        {marks}
        {spots.map(([x, y], i) => (
          <div key={i + 1} className="spot empty" style={place(x, y, i)}>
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
          {p.crown && <Crown kind="partida" />}
          {badge === 'score' ? (
            <span className="no num">{fmt(p.overall)}</span>
          ) : (
            p.number != null && <span className="no num">{String(p.number).padStart(2, '0')}</span>
          )}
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
          <div key={`${color}${i + 1}`} className={`spot ${p ? color : 'empty'}`} style={place(x, y, i)}>
            {face(p, '--')}
          </div>
        );
      });
    };
    if (teams.away === null) {
      const taken = inSlots(players);
      return live(
        <div className={cls} style={style} role="img" aria-label={label}>
          {marks}
          {side(players, 'home', spots)}
        </div>,
        spots.map((at, i) => spot3d(at, taken.get(i + 1), 'home')),
      );
    }
    const size = { '--cols': 2 * columnsOf(lines, goalkeeper).length, '--depth': depthOf(lines, goalkeeper) } as React.CSSProperties;
    const homeAt = duoSpots(lines, goalkeeper, 'a');
    const awayAt = duoSpots(lines, goalkeeper, 'b');
    const homeIn = inSlots(players);
    const awayIn = inSlots(teams.away);
    return live(
      <div className="pitch-scroll">
        <div className={`pitch duo dense ${court}${enter ? ' enter' : ''}`} style={size} role="img" aria-label={label}>
          {marks}
          {side(players, 'home', homeAt)}
          {side(teams.away, 'away', awayAt)}
        </div>
      </div>,
      [...homeAt.map((at, i) => spot3d(at, homeIn.get(i + 1), 'home')), ...awayAt.map((at, i) => spot3d(at, awayIn.get(i + 1), 'away'))],
    );
  }

  const bySlot = inSlots(players);
  // Vagas na tela: 1..N; no campinho de dois times o Time B (azul, espelhado) segue com 101..N+100.
  const layout: { key: number; at: [number, number]; color?: 'home' | 'away' }[] = duo
    ? [
        ...duoSpots(lines, goalkeeper, 'a').map((at, i) => ({ key: i + 1, at, color: 'home' as const })),
        ...duoSpots(lines, goalkeeper, 'b').map((at, i) => ({ key: i + 101, at, color: 'away' as const })),
      ]
    : spots.map((at, i) => ({ key: i + 1, at }));
  const base = (slot: number) => (slot > 100 ? slot - 100 : slot);
  const selected = selectedId ? players.find((p) => p.user_id === selectedId) : undefined;
  const editable = onPick !== undefined;
  const draggingId = dnd?.draggingId ?? null;
  const choosing = selected !== undefined || draggingId !== null;
  const body = (
    <>
      {marks}
      {layout.map(({ key: slot, at: [x, y], color }) => {
        const p = bySlot.get(slot);
        const pos = place(x, y, base(slot) - 1);
        const inner = face(p, choosing ? hint(base(slot)) : '--');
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
          p && color ? color : '',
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
            aria-label={spotLabel(base(slot), suggest[base(slot)] ?? null, p, selected)}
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
  if (editable && duo) {
    const size = { '--cols': 2 * columnsOf(lines, goalkeeper).length, '--depth': depthOf(lines, goalkeeper) } as React.CSSProperties;
    return liveEdit(
      <div className="pitch-scroll">
        <div className={`pitch duo dense ${court}${enter ? ' enter' : ''}`} style={size} role="group" aria-label="Campinho: Time A e Time B">
          {body}
        </div>
      </div>,
      layout.map(({ key, at, color }) => spot3d(at, bySlot.get(key), color ?? 'solo')),
    );
  }
  return editable ? (
    liveEdit(
      <div className={cls} style={style} role="group" aria-label="Campinho: titulares">{body}</div>,
      layout.map(({ key, at }) => spot3d(at, bySlot.get(key), 'solo')),
    )
  ) : (
    live(
      <div className={cls} style={style} role="img" aria-label={label ?? pitchLabel(lines, goalkeeper)}>{body}</div>,
      layout.map(({ key, at }) => spot3d(at, bySlot.get(key), 'solo')),
    )
  );
}
