import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { TopBar } from '@/components/TopBar';
import { isUuid } from '@/lib/lineup';
import { MIN_GAMES } from '@/lib/recap';
import { readRecap } from '@/lib/recap-read';
import { createClient } from '@/lib/supabase/server';
import { RecapPicker } from './RecapPicker';

export const metadata: Metadata = { title: 'Retrospectiva' };

export default async function RecapPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const recap = await readRecap(await createClient(), id);

  return (
    <div className="frame">
      <TopBar current="campinho" teamHref={`/times/${id}`} />
      <main className="grow">
        <section className="section roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <div>
              <Link className="btn btn-sm" href={`/times/${id}`} style={{ minHeight: 44 }}>
                Voltar ao time
              </Link>
            </div>
            {recap ? (
              <>
                <h1 className="headline" style={{ overflowWrap: 'anywhere' }}>{`Retrospectiva · ${recap.season.title}`}</h1>
                <p className="muted">Tire o que não quiser mostrar e mande a imagem para a turma.</p>
                <RecapPicker base={`/times/${id}/retrospectiva/imagem`} items={recap.items} />
              </>
            ) : (
              <>
                <h1 className="headline">Retrospectiva</h1>
                <p className="muted">{`Ela aparece em dezembro e no mês de aniversário do time, quando o time tem ${MIN_GAMES} jogos ou mais no período.`}</p>
              </>
            )}
          </div>
        </section>
      </main>
      <BottomNav current="campinho" />
    </div>
  );
}
