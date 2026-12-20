import { Confetti } from '@/components/Confetti';
import { Crowned } from '@/components/Crown';
import { crownsText, dayLabel, monthLabel, mvpHeading, votesText, type MvpPerson } from '@/lib/mvp';

type Props =
  | { kind: 'partida'; day: string; mvps: MvpPerson[] }
  | { kind: 'mes'; month: string; mvps: (MvpPerson & { crowns: number })[]; later?: boolean };

/**
 * Cartão do MVP depois que a votação fecha (D-11) e o do mês (D-16). Um empate mostra todos (D-07). Só contagens: nunca
 * quem votou em quem (D-09). Servidor puro, sem estado.
 */
export function MvpCard(props: Props) {
  const heading = props.kind === 'partida' ? mvpHeading(props.mvps.length) : 'MVP do mês';
  const later = props.kind === 'mes' && props.later === true;
  const when = props.kind === 'partida' ? dayLabel(props.day) : monthLabel(props.month);
  return (
    <section className={`section mvp-card${later ? ' later' : ''}`} aria-label={heading}>
      <Confetti layer="fall" later={later} />
      <span className="label accent">{heading}</span>
      <p className="muted">{when}</p>
      <div className="mvps">
        {props.mvps.map((p) => (
          <div className="mvp-one" key={p.user_id}>
            <div className="mvp-photo">
              <Confetti layer="rest" />
              <Crowned src={p.avatar_url} name={p.name} size="lg" kind={props.kind} />
            </div>
            <span className="headline-md" style={{ overflowWrap: 'anywhere' }}>
              {p.name}
            </span>
            <span className="muted">
              {'crowns' in p ? `${crownsText(p.crowns)} · ${votesText(p.votes)}` : votesText(p.votes)}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
