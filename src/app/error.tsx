'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { startTransition } from 'react';

/** Falha ao carregar uma página (ex.: leitura do banco). Nunca mostra o texto do erro. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  return (
    <div className="frame">
      <main className="grow">
        <section className="section roomy cascade">
          <h1 className="headline">Não foi possível carregar esta página</h1>
          <p className="muted">Verifique a conexão e tente de novo.</p>
          <div className="row">
            <button
              type="button"
              className="btn btn-accent"
              onClick={() =>
                startTransition(() => {
                  router.refresh();
                  reset();
                })
              }
            >
              Tentar de novo
            </button>
            <Link className="btn" href="/times">
              Ir para Meus times
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
