import type { DragSource, DropTarget } from '@/lib/drag';
import { balanceText, sideAverage, splitSides, type DrawMode, type DrawPick } from '@/lib/draw';
import { parseFormation } from '@/lib/formation';
import { START, fmt } from '@/lib/ratings';
import type { PitchShape, Player } from '@/lib/types';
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
  /** Quem administra mexe no sorteio: vagas viram botões e alvos de arraste (Time B = vaga + 100). */
  edit?: {
    selectedId: string | null;
    onPick: (slot: number) => void;
    dnd: { sourceProps: DragSource; draggingId: string | null; over: DropTarget | null; savingIds: string[] };
  };
}) {
  const lines = parseFormation(formation);
  const [home, away] = sidesOf(result).teams;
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
      {lines && edit && (
        <Pitch
          key={enter}
          enter={enter !== undefined && enter > 0}
          lines={lines}
          goalkeeper={goalkeeper}
          shape={shape}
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
      {children}
    </section>
  );
}

function PlayerRow({ player, slot }: { player: Player; slot?: number }) {
  return (
    <li>
      <div className="item">
        {slot !== undefined && <span className="num muted">{String(slot).padStart(2, '0')}</span>}
        <Avatar src={player.avatar_url} name={player.name} size="sm" club={player.club} />
        <span className="grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{player.name}</span>
        {player.position && <span className="tag tag-soft">{player.position}</span>}
        <span className="num">{fmt(player.overall)}</span>
      </div>
    </li>
  );
}

/** Os times em texto: tudo o que o campinho mostra por posição e cor também está aqui. */
export function DrawTeams({ enter, ...result }: Result & { enter?: boolean }) {
  const { teams, out } = sidesOf(result);
  const balance = teams.length === 2 ? balanceText(teams[0].average, teams[1].average) : null;
  const head = { background: 'var(--surface-low)' };
  return (
    <section className={enter ? 'section draw-teams enter' : 'section draw-teams'}>
      {balance && <p className="num" style={{ fontWeight: 500 }}>{balance}</p>}
      <div className="teams" style={{ alignItems: 'start' }}>
        {teams.map((t) => (
          <ul key={t.name} className="list" aria-label={t.name}>
            <li>
              <div className="item" style={head}>
                <div className="stack-xs">
                  <span className="row" style={{ flexWrap: 'nowrap' }}>
                    <span className={`legend${t.color}`} style={{ flex: 'none' }} />
                    <span className="label">{t.label}</span>
                  </span>
                  <span className="muted num">{`${t.list.length} ${t.list.length === 1 ? 'jogador' : 'jogadores'}${t.bench.length > 0 ? ` + ${t.bench.length} no banco` : ''}`}</span>
                </div>
                <span className="row" style={{ flexWrap: 'nowrap' }}>
                  <span className="label muted">Média</span>
                  <span className="headline-md num">{fmt(t.average)}</span>
                </span>
              </div>
            </li>
            {t.list.map((p) => <PlayerRow key={p.user_id} player={p} slot={p.slot} />)}
            {t.bench.length > 0 && (
              <>
                <li>
                  <div className="item" style={head}><span className="label num">{`Reservas do ${t.name} (${t.bench.length})`}</span></div>
                </li>
                {t.bench.map((p) => <PlayerRow key={p.user_id} player={p} />)}
              </>
            )}
          </ul>
        ))}
        {out.length > 0 && (
          // Só quem não é banco de nenhum time (1 time com os melhores, ou sorteio antigo).
          <ul className="list" aria-label={`Reservas (${out.length})`}>
            <li>
              <div className="item" style={head}><span className="label num">Reservas ({out.length})</span></div>
            </li>
            {out.map((p) => <PlayerRow key={p.user_id} player={p} />)}
          </ul>
        )}
      </div>
    </section>
  );
}
