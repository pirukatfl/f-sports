import Link from 'next/link';
import { LEGAL, LEGAL_DATE, LEGAL_PAGES, legalReady } from '@/lib/legal';

export type LegalSection = { title: string; items: string[] };

/** Página pública de texto (privacidade, termos, exclusão de dados): abre sem conta. */
export function LegalPage({ title, intro, sections }: { title: string; intro: string; sections: LegalSection[] }) {
  return (
    <div className="frame narrow">
      <header className="topbar">
        <Link href="/" className="brand label-lg">F-sports</Link>
        <Link href="/login" className="label-lg">Entrar</Link>
      </header>
      <main className="grow">
        <section className="section strong roomy">
          <h1 className="headline-md">{title}</h1>
          <p>{intro}</p>
          <p className="small muted">Atualizado em {LEGAL_DATE}.</p>
          {!legalReady() && <p className="small" role="note">Rascunho: falta publicar o contato do responsável.</p>}
        </section>
        {sections.map((section) => (
          <section className="section" key={section.title} style={{ gap: 'var(--gs)' }}>
            <h2 className="label-lg">{section.title}</h2>
            {section.items.map((text) => <p key={text}>{text}</p>)}
          </section>
        ))}
        <section className="section">
          {legalReady() && <p>Responsável: {LEGAL.name}. Contato: <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.</p>}
          <nav className="row" style={{ flexWrap: 'wrap' }} aria-label="Outras páginas">
            {LEGAL_PAGES.map((p) => <Link key={p.href} className="btn btn-sm" style={{ minHeight: 44 }} href={p.href}>{p.label}</Link>)}
          </nav>
        </section>
      </main>
    </div>
  );
}
