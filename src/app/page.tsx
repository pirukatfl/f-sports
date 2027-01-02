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

// Tudo o que o app faz, na ordem da semana. Só o que está ligado em produção (o Instagram ainda não).
const FEATURES: { title: string; items: [string, string][] }[] = [
  {
    title: 'O time',
    items: [
      ['Convite por link', 'Quem recebe entra no time, sem você cadastrar ninguém.'],
      ['Perfil com foto', 'Nome, foto, posições e o escudo do time do coração.'],
      ['Escalação no campinho', 'Titulares e banco na formação do esporte, como no futebol 16-bit.'],
      ['Futsal e outros esportes', 'Cada time escolhe o esporte e ganha a quadra ou o campo dele.'],
      ['Quem ajuda a cuidar', 'O dono escolhe administradores para tocar o dia a dia.'],
      ['Pagamentos', 'Quem administra marca quem pagou, por jogo ou por mês. A chave Pix fica no time.'],
    ],
  },
  {
    title: 'Antes do jogo',
    items: [
      ['Lista de presença', 'Linha ou gol, com espera quando lota. A lista sai pronta para o grupo.'],
      ['Jogo semanal', 'Passou o jogo, o da semana seguinte já abre.'],
      ['Local no mapa', 'O pino abre direto no aplicativo de mapas.'],
      ['Lembretes no celular', 'O aviso do jogo chega para quem liga as notificações.'],
      ['Convidado sem conta', 'Um link para quem vai só hoje confirmar presença.'],
      ['Regras da pelada', 'Prioridade do mensalista, prazo para desistir e registro de faltas.'],
    ],
  },
  {
    title: 'No dia',
    items: [
      ['Sorteio equilibrado', 'Dois times com reservas, ajuste com o dedo e cartaz para baixar.'],
      ['Clássico', 'No jogo clássico, cada torcida cai no time do seu clube.'],
      ['Noite de pelada', 'Vários times revezando, com relógio e regra de quem fica.'],
      ['Placar e gols', 'Marque o placar, quem fez o gol e quem deu o passe.'],
    ],
  },
  {
    title: 'Depois do jogo',
    items: [
      ['MVP', 'Voto secreto depois da partida, e o destaque de cada mês.'],
      ['Notas da turma', 'Autoavaliação e nota dos colegas em cada habilidade.'],
      ['Cartão do jogador', 'Foto, número, nota e pontos fortes numa imagem para baixar.'],
      ['Artilharia e presença', 'Quem mais marca e quem mais aparece.'],
      ['Conquistas e retrospectiva', 'A temporada contada para cada um e para o time.'],
      ['Fotos e vídeos', 'Um álbum só do time.'],
    ],
  },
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
          <h2 className="headline">Tudo o que o app faz</h2>
          {FEATURES.map((g) => (
            <div key={g.title} className="home-group">
              <h3 className="headline-md">{g.title}</h3>
              <dl>
                {g.items.map(([name, text]) => (
                  <div key={name}>
                    <dt className="label-lg">{name}</dt>
                    <dd className="muted">{text}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
          <p className="muted">Funciona no navegador e pode ser instalado no celular como aplicativo.</p>
        </section>
        <section className="home-end">
          <h2 className="display">Chama a turma.</h2>
          {actions}
        </section>
      </main>
    </div>
  );
}
