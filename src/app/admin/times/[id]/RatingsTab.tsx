import Link from 'next/link';
import { Avatar } from '@/components/Avatar';
import { noRatings, noSelf, ratingNote, ratingTag, ratingsDate, soloRatings } from '@/lib/admin-text';
import { TEAM_NOTES, fmt, orderedNotes, overall, type NoteSkill, type SheetData } from '@/lib/ratings';
import { OpenHeading, PeerNotes, RatingTag, type NoteAuthor } from './PeerNotes';

export type NotesPlayer = {
  user_id: string;
  name: string;
  avatar_url: string | null;
  position: string | null;
  number: number | null;
};

/** Uma linha de admin_player_ratings: quem deu, quando mudou por último e `scores` = { habilidade: nota }. */
export type RaterRow = { rater_id: string; rater_name: string; updated_at: string; scores: Record<string, unknown> | null };

/**
 * Aba Notas (D-07, ADM-04): lista de jogadores à esquerda e, à direita, a pessoa aberta com a autoavaliação e as
 * notas dos colegas com o autor. Mesma forma de /avaliar: abaixo de 1024px aparece uma coluna por vez.
 * Só o painel chega aqui; a ficha do time nunca recebe o autor.
 */
export function RatingsTab({
  teamId,
  players,
  sheets,
  anyNotes,
  skills,
  openId,
  ratingsOpen,
  raters,
}: {
  teamId: string;
  players: NotesPlayer[];
  /** Ficha de cada jogador, só com as habilidades ativas (a mesma conta do resto do app). */
  sheets: Record<string, SheetData>;
  /** Quem tem pelo menos uma nota de colega, mesmo de habilidade desativada. */
  anyNotes: ReadonlySet<string>;
  /** Todas as habilidades do esporte, também as desativadas. */
  skills: NoteSkill[];
  /** Pessoa aberta: já conferida como do elenco; null = só a lista. */
  openId: string | null;
  /** D-15: o dono abriu as notas deste time; só muda a ajuda da lista. */
  ratingsOpen: boolean;
  raters: RaterRow[] | null;
}) {
  const base = `/admin/times/${teamId}`;
  const sorted = [...players].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.user_id.localeCompare(b.user_id));
  const open = openId ? players.find((p) => p.user_id === openId) : undefined;

  return (
    <div className="workspace w-5-7">
      {/* < 1024px: uma coluna por vez (a lista, ou a pessoa aberta). */}
      <div className={open ? 'main desktop-only' : 'main'}>
        <section className="section roomy">
          <h2 className="label accent">De quem são as notas</h2>
          <p className="muted">{ratingsOpen ? TEAM_NOTES.tabHelp : 'Só o admin vê quem deu cada nota. O time vê só as médias.'}</p>
        </section>
        <section className="section">
          <ul className="list">
            {sorted.map((p) => {
              const note = ratingNote(sheets[p.user_id]?.team ?? null, anyNotes.has(p.user_id));
              return (
                <li key={p.user_id}>
                  <Link
                    href={`${base}?ver=notas&jogador=${p.user_id}`}
                    aria-label={`${p.name}, ${p.position ?? 'sem posição'}, ${note}`}
                    style={{ minHeight: 44 }}
                    {...(p.user_id === open?.user_id ? { 'aria-current': 'page' as const } : {})}
                  >
                    <span className="row" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
                      <Avatar src={p.avatar_url} name={p.name} />
                      <span className="tag tag-soft">{p.position ?? '---'}</span>
                      <span style={{ overflowWrap: 'anywhere', minWidth: 0 }}>{p.name}</span>
                    </span>
                    <span className={note === 'Sem notas' ? 'label muted num' : 'label num'} style={{ whiteSpace: 'nowrap' }}>
                      {note}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <div className={open ? undefined : 'desktop-only'}>
        {open ? (
          <OpenPerson
            key={open.user_id}
            teamId={teamId}
            person={open}
            sheet={sheets[open.user_id]}
            skills={skills}
            raters={raters}
            alone={players.length === 1}
          />
        ) : (
          <section className="section roomy">
            <p className="headline-md">Escolha um jogador</p>
            <p className="muted">Toque num nome da lista para ver as notas.</p>
          </section>
        )}
      </div>
    </div>
  );
}

/** A pessoa aberta: os dois números, a autoavaliação e uma ficha por autor. */
function OpenPerson({
  teamId,
  person,
  sheet,
  skills,
  raters,
  alone,
}: {
  teamId: string;
  person: NotesPlayer;
  sheet: SheetData;
  skills: NoteSkill[];
  raters: RaterRow[] | null;
  alone: boolean;
}) {
  const authors: NoteAuthor[] = (raters ?? [])
    .map((r) => {
      const lines = orderedNotes(skills, r.scores ?? {});
      return {
        id: r.rater_id,
        name: r.rater_name,
        updated: ratingsDate(r.updated_at),
        avg: overall(lines.filter((l) => l.active).map((l) => l.score)),
        tags: lines.map((l) => ({ ...ratingTag(l.label, l.short, l.score, l.active), active: l.active })),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id));
  const selfLines = sheet.rows.flatMap((r) => (r.self === null ? [] : [{ r, tag: ratingTag(r.label, r.short, r.self) }]));

  return (
    <>
      <section className="section strong roomy">
        <Link className="btn btn-sm mobile-only" href={`/admin/times/${teamId}?ver=notas`} style={{ minHeight: 44, alignSelf: 'flex-start' }}>
          Voltar aos jogadores
        </Link>
        <div className="stack-xs">
          <span className="label accent">Notas de</span>
          <OpenHeading name={person.name} />
        </div>
        <div className="row">
          <div className="stat">
            <span className="label">Autoavaliação</span>
            <span className="headline-md num">{fmt(sheet.self)}</span>
          </div>
          <div className="stat">
            <span className="label">Média do time</span>
            <span className="headline-md num">{fmt(sheet.team)}</span>
          </div>
        </div>
      </section>
      <section className="section roomy">
        <h3 className="label accent">Autoavaliação</h3>
        {selfLines.length === 0 ? (
          <p className="muted">{noSelf(person.name)}</p>
        ) : (
          <div className="row">
            {selfLines.map(({ r, tag }) => (
              <RatingTag key={r.key} {...tag} />
            ))}
          </div>
        )}
      </section>
      <PeerNotes
        teamId={teamId}
        ratedId={person.user_id}
        ratedName={person.name}
        authors={authors}
        empty={alone ? soloRatings(person.name) : noRatings(person.name)}
      />
    </>
  );
}
