import type { DragSource, DropTarget } from '@/lib/drag';
import { balanceText, sideAverage, splitSides, type DrawMode, type DrawPick } from '@/lib/draw';
import { shapeOf } from '@/lib/courts';
import { parseFormation } from '@/lib/formation';
import { firstName } from '@/lib/lineup';
import { START, fmt } from '@/lib/ratings';
import type { PitchShape, Player } from '@/lib/types';
import { Pitch3D, benchSpot } from '@/components/Pitch3D';
import { Avatar } from './Avatar';
import { Pitch } from './Pitch';

/** Desenho de um sorteio, só leitura e sem hooks: serve ao painel do dono, à página do membro e ao /admin. */
type Result = { picks: readonly DrawPick[]; mode: DrawMode; players: readonly Player[] };

/** Times na ordem do campinho. Sem nota conta como START, igual ao sorteio; a média é a mesma em todo lugar da tela. */
function sidesOf({ picks, mode, players }: Result) {
  const { a, b, out, benchA, benchB, free } = splitSides(picks, players);
  // A média de cada time conta os titulares e o banco (as reservas fazem parte do sorteio).
  const average = (ps: Player[]) => sideAverage(ps.map((p) => p.overall), START);
  const teams =
    mode === 'melhores'
      ? [{ name: 'Time dos melhores', label: 'Time dos melhores', color: '', list: a, bench: [] as Player[], average: average(a) }]
      : [
          { name: 'Time A', label: 'Time A · colete vermelho', color: '', list: a, bench: benchA, average: average([...a, ...benchA]) },
          { name: 'Time B', label: 'Time B · colete azul', color: ' away', list: b, bench: benchB, average: average([...b, ...benchB]) },
        ];
  return { teams, out: free };
}

/** Campinho do sorteio. A formação e o goleiro são os do dia do sorteio, não os de agora. Com picks vazio, só vagas. */
export function DrawPitch({
  formation,
  goalkeeper,
  shape,
  status,
  children,
  edit,
  benches,
  enter,
  ...result
}: Result & {
  formation: string;
  goalkeeper: boolean;
  shape: PitchShape;
  status?: React.ReactNode;
  /** Muda a cada sorteio novo: o campinho remonta e os jogadores entram em campo (fase 6, D-07). 0 = sem entrada. */
  enter?: number;
  /** Nota abaixo do campinho. */
  children?: React.ReactNode;
  /** Bancos editáveis, em pé ao lado do campinho (esquerda = Time A, direita = Time B; com um time só, o da direita). */
  benches?: { a?: React.ReactNode; b?: React.ReactNode };
  /** Quem administra mexe no sorteio: vagas viram botões e alvos de arraste (Time B = vaga + 100). */
  edit?: {
    selectedId: string | null;
    onPick: (slot: number) => void;
    dnd: { sourceProps: DragSource; draggingId: string | null; over: DropTarget | null; savingIds: string[] };
  };
}) {
  const lines = parseFormation(formation);
  const { teams, out } = sidesOf(result);
  const [home, away] = teams;
  // Bancos ao lado do campinho, um de cada lado; só leitura, são os do sorteio. As reservas de ninguém ficam embaixo.
  const flankA = edit ? benches?.a : away && <StaticBench title="Banco do Time A" list={home.bench} shape={shape} side="home" />;
  const flankB = edit ? benches?.b : away && <StaticBench title="Banco do Time B" list={away.bench} shape={shape} side="away" />;
  const side = (node: React.ReactNode) => (node ? <div className="field-side">{node}</div> : null);
  const balance = away ? balanceText(home.average, away.average) : null;
  return (
    <section className="section strong tinted">
      <div className="row between">
        <div className="row label" style={{ columnGap: 'var(--gm)' }}>
          {[home, ...(away ? [away] : [])].map((t) => (
            <span key={t.name} className="row num" style={{ flexWrap: 'nowrap' }}>
              <span className={`legend${t.color}`} style={{ flex: 'none' }} />
              <span>{t.average === null ? t.label : `${t.label} · média ${fmt(t.average)}`}</span>
            </span>
          ))}
        </div>
        <div className="row">
          {status}
          <span className="label muted num">Formação {formation}</span>
        </div>
      </div>
      <div className="field">
        {side(flankA)}
        <div className="field-pitch">
      {lines && edit && (
        <Pitch
          key={enter}
          enter={enter !== undefined && enter > 0}
          lines={lines}
          goalkeeper={goalkeeper}
          shape={shape}
          badge="score"
          suggest={{}}
          // Quem está selecionado nas reservas entra sem vaga: é o que faz as vagas vazias virarem destino.
          players={[
            ...home.list,
            ...(away ? away.list.map((p) => ({ ...p, slot: p.slot + 100 })) : []),
            ...result.players.filter((p) => p.user_id === edit.selectedId && ![...home.list, ...(away?.list ?? [])].some((q) => q.user_id === p.user_id)).map((p) => ({ ...p, slot: null })),
          ]}
          duo={away !== undefined}
          selectedId={edit.selectedId}
          onPick={edit.onPick}
          dnd={edit.dnd}
        />
      )}
      {lines && !edit && (
        <Pitch
          key={enter}
          enter={enter !== undefined && enter > 0}
          lines={lines}
          goalkeeper={goalkeeper}
          shape={shape}
          badge="score"
          suggest={{}}
          players={home.list}
          teams={{ away: away ? away.list : null }}
          label={
            away
              ? 'Sorteio no campinho: Time A, colete vermelho, à esquerda; Time B, colete azul, à direita'
              : 'Sorteio no campinho: time dos melhores'
          }
        />
      )}
        </div>
        {side(flankB)}
      </div>
      {balance && <p className="num" style={{ fontWeight: 500 }}>{balance}</p>}
      {/* Só leitura: as reservas de ninguém aparecem aqui; quem administra recebe as dele em `children`. */}
      {!edit && <StaticBench title="Reservas" list={out} shape={shape} />}
      {children}
    </section>
  );
}

/** Banco de reservas só para ler: foto, nome e pontuação, como no campinho. Sem reservas, não aparece. */
function StaticBench({ title, list, shape, side }: { title: string; list: Player[]; shape: PitchShape; side?: 'home' | 'away' }) {
  if (list.length === 0) return null;
  return (
    <div className="stack-xs">
      <span className="label muted num">{`${title} · ${list.length}`}</span>
      <Pitch3D shape={shape} two={false} bench spots={list.map((p) => benchSpot({ id: p.user_id, name: p.name, photo: p.avatar_url, crown: p.crown, tag: fmt(p.overall), side }))}>
      <div className={`bench ${shapeOf(shape)}`}>
        {list.map((p) => (
          <div key={p.user_id} className="spot">
            <span className="dot face">
              <Avatar src={p.avatar_url} name={p.name} className="" />
              <span className="no num">{fmt(p.overall)}</span>
            </span>
            <span className="name">{firstName(p.name)}</span>
          </div>
        ))}
      </div>
      </Pitch3D>
    </div>
  );
}
