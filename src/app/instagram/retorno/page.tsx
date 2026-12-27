import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { instagramEnabled } from '@/lib/instagram';
import { Finish } from './Finish';
import { finishInstagram } from '../../times/[id]/fotos/instagram-actions';

export const metadata: Metadata = { title: 'Conectar Instagram' };

type Props = { searchParams: Promise<{ code?: string; state?: string }> };

/** Volta da Meta. Rota privada (proxy). Sem código = a pessoa cancelou. */
export default async function InstagramReturnPage({ searchParams }: Props) {
  if (!instagramEnabled()) notFound();
  const { code, state } = await searchParams;
  return (
    <div className="frame narrow">
      <main className="grow">
        <section className="section roomy">
          <h1 className="headline-md">Conectar Instagram</h1>
          <Finish code={typeof code === 'string' ? code : null} state={typeof state === 'string' ? state : null} finish={finishInstagram} />
        </section>
      </main>
    </div>
  );
}
