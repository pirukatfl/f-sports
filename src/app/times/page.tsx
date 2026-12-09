import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { createTeam } from './actions';

type Props = { searchParams: Promise<{ erro?: string }> };

export default async function TeamsPage({ searchParams }: Props) {
  const { erro } = await searchParams;
  const supabase = await createClient();
  const { data: teams } = await supabase.from('teams').select('id, name').order('created_at');

  return (
    <main className="screen stack">
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <h1 className="title">MEUS TIMES</h1>
        <form action="/auth/signout" method="post"><button className="btn">Sair</button></form>
      </header>
      {erro && <p className="alert">{erro}</p>}

      <section className="panel">
        <ul className="roster">
          {teams?.length ? teams.map((t) => (
            <li key={t.id} style={{ gridTemplateColumns: '1fr' }}>
              <Link href={`/times/${t.id}`}>▶ {t.name}</Link>
            </li>
          )) : <p className="muted">Nenhum time ainda.</p>}
        </ul>
      </section>

      <form action={createTeam} className="panel row">
        <input className="input" name="name" placeholder="Nome do time" minLength={2} maxLength={40} required style={{ flex: 1 }} />
        <button className="btn btn-primary">Criar</button>
      </form>
    </main>
  );
}
