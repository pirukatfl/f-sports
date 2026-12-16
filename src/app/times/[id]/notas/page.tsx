import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { TopBar } from '@/components/TopBar';
import { ratingsDate } from '@/lib/admin-text';
import { isUuid } from '@/lib/lineup';
import { RECEIVED, fmt, receivedList, type NoteSkill, type ReceivedRow } from '@/lib/ratings';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Quem te avaliou' };

type Props = { params: Promise<{ id: string }> };

/**
 * "Quem te avaliou" (D-15): as notas que a pessoa recebeu neste time, com quem deu cada uma. Só lê `my_team_ratings`,
 * que decide no banco: com as notas fechadas, fora do time ou com a conta bloqueada devolve 0 linhas, e nunca devolve
 * nota dada a outra pessoa. A página não confia no link: pergunta ao banco a cada carga.
 */
export default async function ReceivedPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();

  // A RLS de `teams` só mostra o time a quem faz parte dele; os outros veem a página não encontrada.
  const { data: team, error } = await supabase.from('teams').select('id, name, sport, ratings_visible').eq('id', id).maybeSingle();
  if (error) throw new Error('notas: leitura falhou');
  if (!team) notFound();
  const open = team.ratings_visible === true;

  let items: ReturnType<typeof receivedList> = [];
  if (open) {
    const [ratingsRes, skillsRes] = await Promise.all([
      supabase.rpc('my_team_ratings', { p_team: team.id }),
      // Todas as habilidades do esporte, também as desativadas: a nota recebida delas continua guardada.
      supabase.from('skills').select('key, label, short, active').eq('sport', team.sport).order('sort').order('key'),
    ]);
    if (ratingsRes.error || skillsRes.error) throw new Error('notas: leitura falhou');
    const skills: NoteSkill[] = (skillsRes.data ?? []).map((k) => ({ key: k.key, label: k.label, short: k.short ?? null, active: k.active === true }));
    items = receivedList((ratingsRes.data ?? []) as ReceivedRow[], skills);
  }

  return (
    <div className="frame">
      <TopBar current="campinho" teamHref={`/times/${team.id}`} />
      <main className="grow">
        <section className="section strong tinted roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <div>
              <Link className="btn btn-sm" style={{ minHeight: 44 }} href={`/times/${team.id}`}>
                {RECEIVED.back}
              </Link>
            </div>
            <div className="stack-xs" style={{ minWidth: 0 }}>
              <span className="label accent" style={{ overflowWrap: 'anywhere' }}>
                {team.name}
              </span>
              <h1 className="headline-md">{RECEIVED.title}</h1>
            </div>
          </div>
        </section>

        <section className="section roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            {!open ? (
              <p className="muted">{RECEIVED.closed}</p>
            ) : (
              <>
                <p className="muted">{RECEIVED.help}</p>
                {items.length === 0 ? (
                  <p className="muted">{RECEIVED.empty}</p>
                ) : (
                  <ul className="list cards" aria-label={`Notas que você recebeu, ${items.length}`}>
                    {items.map((i) => (
                      <li key={i.id}>
                        <div className="stack" style={{ padding: 'var(--gm)' }}>
                          <div className="row between" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                            <span style={{ fontWeight: 500, overflowWrap: 'anywhere', minWidth: 0 }}>{i.name}</span>
                            <span className="headline-md num">{fmt(i.avg)}</span>
                          </div>
                          <span className="muted num">{ratingsDate(i.updated)}</span>
                          <div className="row">
                            {i.tags.map((t) => (
                              <span key={t.key} className={t.off ? 'tag tag-outline num' : 'tag tag-soft num'}>
                                <span aria-hidden="true">{t.text}</span>
                                <span className="sr-only">{t.read}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </section>
      </main>
      <BottomNav current="campinho" teamId={team.id} />
    </div>
  );
}
