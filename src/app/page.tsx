import Link from 'next/link';
import { redirect } from 'next/navigation';
import { HomeStory } from '@/components/HomeStory';
import { getUser } from '@/lib/supabase/server';

const STEPS = [
  { title: 'Mande o link no grupo', text: 'Você cria o time e cola o convite na conversa. A turma entra pelo link, cada um com seu nome e sua foto.' },
  { title: 'Todo mundo diz se vai', text: 'A lista se conta sozinha. Lotou, quem chega depois entra na espera. Quem não tem conta confirma pelo link do convidado.' },
  { title: 'Sorteie os times', text: 'Um toque divide quem vai em dois times equilibrados, um goleiro para cada lado, prontos para mandar no grupo.' },
  { title: 'Jogue e eleja o MVP', text: 'Marque o placar e os gols. Depois do jogo cada um vota no melhor, e a coroa fica com ele até a próxima pelada.' },
];

const MORE = [
  { title: 'Quem pagou', text: 'Por jogo ou por mês, com a chave Pix do time à mão de todos.' },
  { title: 'Notas da turma', text: 'Os colegas avaliam suas habilidades e a média vale dentro do time.' },
  { title: 'Cartão do jogador', text: 'Sua foto, número, nota e pontos fortes numa imagem para baixar.' },
  { title: 'Artilharia e conquistas', text: 'Gols, presença e sequência contam ao longo da temporada.' },
];

/** Porta de entrada (D-01). Com login, segue para o time como sempre; `?auto=1` pula a lista de quem tem um time só.
 *  A página conta a pelada numa maquete 3D que acompanha a rolagem (FS-18, `HomeStory`). */
export default async function Home() {
  if (await getUser()) redirect('/times?auto=1');
  const actions = (
    <div className="home-actions">
      <Link href="/login?modo=cadastro" className="btn btn-accent">Criar minha pelada</Link>
      <Link href="/sorteio" className="btn">Sortear times agora</Link>
    </div>
  );
  return (
    <div className="frame home">
      <header className="topbar">
        <span className="brand label-lg">F-sports</span>
        <Link href="/login" className="label-lg">Entrar</Link>
      </header>
      <main className="grow">
        <HomeStory>
          <section className="step step-cover" data-step>
            <div className="step-card">
              <h1 className="display">Quem vai, quem paga e quem joga com quem.</h1>
              <p>A pelada da semana organizada no celular, sem contar nome em conversa de grupo.</p>
              {actions}
            </div>
          </section>
          {STEPS.map((s, i) => (
            <section key={s.title} className="step" data-step>
              <div className="step-card">
                <h2 className="headline">{s.title}</h2>
                <p>{s.text}</p>
                {i === 2 && (
                  <>
                    <button type="button" className="btn btn-dark redraw" data-sortear>Sortear de novo</button>
                    <span className="sr-only" aria-live="polite" data-sorteio-status />
                  </>
                )}
              </div>
            </section>
          ))}
        </HomeStory>
        <section className="home-more">
          <h2 className="headline">E o resto da semana também</h2>
          <dl>
            {MORE.map((m) => (
              <div key={m.title}>
                <dt className="headline-md">{m.title}</dt>
                <dd className="muted">{m.text}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="home-end">
          <h2 className="display">Chama a turma.</h2>
          {actions}
        </section>
      </main>
    </div>
  );
}
