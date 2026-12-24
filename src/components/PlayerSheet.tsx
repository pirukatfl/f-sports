import Link from 'next/link';
import { firstName } from '@/lib/lineup';
import { fmt, sheetVotes, type SheetData } from '@/lib/ratings';

/** Ficha de um jogador num time (D-05): resumo, votos, ação e tabela por habilidade.
 *  Sem hooks e sem diretiva: é renderizada dentro das ilhas de cliente da página do time. */
export function PlayerSheet({
  teamId,
  teamName,
  userId,
  name,
  meId,
  data,
  links,
}: {
  teamId: string;
  teamName: string;
  userId: string;
  name: string;
  meId?: string;
  data: SheetData;
  /** Quando informado, ocupa o lugar do botão "Avaliar …" / "Editar autoavaliação" (o /admin passa os dele). */
  links?: React.ReactNode;
}) {
  const action = { minHeight: 44, alignSelf: 'flex-start' } as const;
  return (
    <div className="ficha">
      <div className="stack">
        <div className="row">
          <div className="stat">
            <span className="label">Média do time</span>
            <span className="headline-md num">{fmt(data.team)}</span>
          </div>
          <div className="stat">
            <span className="label">Autoavaliação</span>
            <span className="headline-md num">{fmt(data.self)}</span>
          </div>
        </div>
        <p className="muted">
          {data.team === null
            ? 'A média do time aparece quando 2 ou mais colegas dão nota numa habilidade. Até lá, vale a autoavaliação.'
            : sheetVotes(data.votes)}
        </p>
        {links ? (
          links
        ) : userId !== meId ? (
          <Link className="btn btn-sm" style={action} href={`/avaliar?time=${teamId}&colega=${userId}`}>
            {`Avaliar ${firstName(name)}`}
          </Link>
        ) : (
          <Link className="btn btn-sm" style={action} href="/perfil#autoavaliacao">
            Editar autoavaliação
          </Link>
        )}
        {!links && (
          <>
            {/* Prévia do cartão: o mesmo PNG que o botão baixa (a rota nunca fica em cache). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/times/${teamId}/cartao/${userId}`}
              alt={`Cartão de ${name}`}
              width={1080}
              height={1350}
              loading="lazy"
              style={{ width: '100%', maxWidth: 320, height: 'auto', aspectRatio: '1080 / 1350', borderRadius: 8, background: 'var(--surface-container)' }}
            />
            <a className="btn btn-sm" style={action} href={`/times/${teamId}/cartao/${userId}`} download={`cartao-${firstName(name)}.png`}>
              Baixar cartão do jogador
            </a>
          </>
        )}
      </div>

      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">{`Notas de ${name} por habilidade neste time (${teamName})`}</caption>
          <thead>
            <tr>
              <th scope="col">Habilidade</th>
              <th scope="col" className="r">Auto</th>
              <th scope="col" className="r">Time</th>
              <th scope="col" className="r">Votos</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.key}>
                <td>
                  {row.short && <span className="label muted">{row.short}</span>}
                  {row.short && ' '}
                  {row.label}
                </td>
                <td className="r score">{fmt(row.self)}</td>
                <td className="r score">{fmt(row.avg)}</td>
                <td className="r num muted">{String(row.votes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
