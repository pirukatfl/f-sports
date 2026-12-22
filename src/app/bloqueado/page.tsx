import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Conta bloqueada' };

/**
 * A única página que uma conta bloqueada vê (D-02). Não lê nada do banco: o banco recusa tudo a essa conta, e quem
 * manda para cá é o proxy. Sem barra de cima nem de baixo do app, que leem dados. Sem motivo, data, quem bloqueou ou contato (D-13).
 */
export default function BlockedPage() {
  return (
    <div className="frame narrow">
      <header className="topbar">
        <span className="brand label-lg">F-sports</span>
        <span className="label muted">Conta bloqueada</span>
      </header>
      <main className="section grow cascade" style={{ justifyContent: 'space-between', gap: 'var(--gl)' }}>
        <div className="stack" style={{ gap: 'var(--gs)', paddingTop: 'var(--gm)' }}>
          <h1 className="display" style={{ overflowWrap: 'anywhere' }}>Sua conta está bloqueada</h1>
          <p className="muted">
            Você não consegue ver nem mudar nada no app com esta conta. Se acha que é engano, fale com o administrador do app.
          </p>
        </div>
        <form action="/auth/signout" method="post" style={{ paddingBottom: 'var(--gm)' }}>
          <button type="submit" className="btn btn-dark btn-block" style={{ minHeight: 44 }}>Sair</button>
        </form>
      </main>
    </div>
  );
}
