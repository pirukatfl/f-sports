import { sideAverage, splitSides, type DrawMode, type DrawPick } from '@/lib/draw';
import { parseFormation } from '@/lib/formation';
import { START, fmt } from '@/lib/ratings';
import type { PitchShape, Player } from '@/lib/types';
import { Pitch } from './Pitch';

/** Desenho de um sorteio, só leitura e sem hooks: serve ao painel do dono, à página do membro e ao /admin. */
type Result = { picks: readonly DrawPick[]; mode: DrawMode; players: readonly Player[] };

/** Times na ordem do campinho. Sem nota conta como START, igual ao sorteio; a média é a mesma em todo lugar da tela. */
function sidesOf({ picks, mode, players }: Result) {
  const { a, b, out } = splitSides(picks, players);
  const average = (ps: Player[]) => sideAverage(ps.map((p) => p.overall), START);
  const teams =
    mode === 'melhores'
      ? [{ name: 'Time dos melhores', label: 'Time dos melhores', color: '', list: a, average: average(a) }]
      : [
          { name: 'Time A', label: 'Time A · colete vermelho', color: '', list: a, average: average(a) },
          { name: 'Time B', label: 'Time B · colete azul', color: ' away', list: b, average: average(b) },
        ];
  return { teams, out };
}

/** Campinho do sorteio. A formação e o goleiro são os do dia do sorteio, não os de agora. Com picks vazio, só vagas. */
export function DrawPitch({
  formation,
  goalkeeper,
  shape,
  status,
  children,
  ...result
}: Result & {
  formation: string;
  goalkeeper: boolean;
  shape: PitchShape;
  status?: React.ReactNode;
  /** Nota abaixo do campinho. */
  children?: React.ReactNode;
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
      {lines && (
        <Pitch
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
