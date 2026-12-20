import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Página não encontrada' };

/**
 * 404 em pt-BR, na forma de error.tsx. Fala igual para endereço errado e para o que a pessoa não pode abrir:
 * não cita área restrita nem motivo. Sem barra do topo e sem navegação, porque conta bloqueada não lê o que elas leem.
 */
export default function NotFound() {
  return (
    <div className="frame">
      <main className="grow">
        <section className="section roomy cascade">
          <h1 className="headline">Página não encontrada</h1>
          <p className="muted">O endereço pode estar errado, ou o que estava aqui foi apagado.</p>
          <div className="row">
            <Link className="btn btn-dark" href="/times">
              Ir para Meus times
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
