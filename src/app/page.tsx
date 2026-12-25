import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Pitch } from '@/components/Pitch';
import { getUser } from '@/lib/supabase/server';
import type { Player } from '@/lib/types';

// Campinho de exemplo: nomes inventados, só para mostrar o que a turma vê.
const EXAMPLE: Player[] = ['Beto', 'Ana', 'Caio', 'Duda', 'Edu'].map((name, i) => ({
  user_id: `exemplo-${i}`, name, avatar_url: null, position: null, number: null, slot: i + 1, role: 'member', overall: null,
}));

const STEPS = [
  { title: 'Mande o link', text: 'O time entra pelo convite que você põe no grupo.' },
  { title: 'Todo mundo responde', text: 'Cada um diz se vai. A lista se conta sozinha, com espera.' },
  { title: 'Sorteie e jogue', text: 'Times equilibrados em um toque, prontos para mandar no grupo.' },
];

/** Porta de entrada (D-01). Com login, segue para o time como sempre; `?auto=1` pula a lista de quem tem um time só. */
export default async function Home() {
  if (await getUser()) redirect('/times?auto=1');
  return (
    <div className="frame narrow">
      <header className="topbar">
        <span className="brand label-lg">F-sports</span>
        <Link href="/login" className="label-lg">Entrar</Link>
      </header>
      <main className="grow">
        <section className="section roomy stack" style={{ gap: 'var(--gm)' }}>
          <h1 className="display">Quem vai, quem paga e quem joga com quem.</h1>
          <p className="muted">A pelada da semana organizada no celular, sem contar nome em conversa de grupo.</p>
          <Link href="/login?modo=cadastro" className="btn btn-accent btn-block">Criar minha pelada</Link>
          <Link href="/sorteio" className="btn btn-block">Sortear times agora</Link>
        </section>
        <section className="section tinted" aria-label="Exemplo de time no campinho">
          <Pitch
            enter
            lines={[1, 2, 1]}
            goalkeeper
            shape="quadra"
            suggest={{}}
            players={EXAMPLE}
            teams={{ away: null }}
            label="Exemplo: cinco jogadores escalados numa quadra de futsal"
          />
        </section>
        <section className="section">
          <ol className="stack" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {STEPS.map((s) => (
              <li key={s.title} className="stack-xs">
                <span className="label-lg">{s.title}</span>
                <span className="muted">{s.text}</span>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}
