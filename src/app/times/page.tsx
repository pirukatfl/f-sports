import Link from 'next/link';
import { BottomNav } from '@/components/BottomNav';
import { TopBar } from '@/components/TopBar';
import { createClient } from '@/lib/supabase/server';
import { createTeam } from './actions';

type Props = { searchParams: Promise<{ erro?: string; ok?: string | string[]; time?: string | string[] }> };

export default async function TeamsPage({ searchParams }: Props) {
  const { erro, ok, time } = await searchParams;
  // Só o código exato 'saiu' mostra algo; o nome vem da URL, então é cortado e só vira texto (React escapa).
  const label = typeof time === 'string' && time.trim() ? Array.from(time.trim()).slice(0, 40).join('') : 'time';
  const okMsg = ok === 'saiu' ? `Você saiu do ${label}.` : null;
  const supabase = await createClient();
  const { data: teams } = await supabase.from('teams').select('id, name').order('created_at');

  return (
    <div className="frame">
      <TopBar current="times" />
      <main className="workspace w-8-4">
        <div className="main">
          <div className="section strong tinted roomy">
            <div className="stack-xs">
              <span className="label accent">Seus times ({String(teams?.length ?? 0).padStart(2, '0')})</span>
              <h1 className="headline">Meus times</h1>
            </div>
          </div>
          <section className="section roomy">
            {okMsg && <p className="alert ok" role="status">{okMsg}</p>}
            {erro && <p className="alert" role="alert">{erro}</p>}
            {teams?.length ? (
              <ul className="list">
                {teams.map((t) => (
                  <li key={t.id}>
                    <Link href={`/times/${t.id}`}>
                      <span>{t.name}</span>
                      <span className="label muted">Abrir campinho</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Nenhum time ainda. Crie o primeiro ao lado ou entre por um link de convite.</p>
            )}
          </section>
        </div>

        <aside className="rail">
          <form action={createTeam} className="card strong" style={{ gap: 'var(--gm)' }}>
            <div className="stack-xs">
              <span className="label accent">Criar novo time</span>
              <h2 className="headline-md">Nova pelada semanal</h2>
            </div>
            <label className="field">
              <span>Nome do time</span>
              <input className="input" name="name" placeholder="Ex: Sábado na Laje FC" minLength={2} maxLength={40} required />
            </label>
            <button className="btn btn-dark btn-block">Criar time</button>
          </form>
        </aside>
      </main>
      <BottomNav current="times" />
    </div>
  );
}
