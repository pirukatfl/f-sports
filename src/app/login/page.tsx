import type { Metadata } from 'next';
import Link from 'next/link';
import { LEGAL_PAGES, legalReady } from '@/lib/legal';
import { Flash } from '@/components/Flash';
import { Pitch } from '@/components/Pitch';
import { loginFlash } from '@/lib/login';
import { signIn, signInWithGoogle, signUp } from './actions';

type Props = { searchParams: Promise<{ ok?: string; erro?: string; next?: string; modo?: string }> };

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

/** O link fixo da presença cai aqui para quem não entrou (inclusive o robô da prévia do WhatsApp): sem consultar o time (D-06). */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { next } = await searchParams;
  if (!next || !/^\/times\/[^/]+\/jogo$/.test(next)) return {};
  const title = 'Confirme sua presença';
  const description = 'Entre e diga se vai no próximo jogo.';
  return { title, description, openGraph: { title, description, type: 'website', locale: 'pt_BR', images: ['/opengraph-image'] } };
}

export default async function LoginPage({ searchParams }: Props) {
  const { ok, erro, next = '/', modo } = await searchParams;
  const cadastro = modo === 'cadastro';
  const flash = loginFlash(ok, erro);
  const tab = (m: string) => `/login?modo=${m}&next=${encodeURIComponent(next)}`;

  return (
    <div className="frame">
      <header className="topbar">
        <span className="brand label-lg">F-sports</span>
        <span className="wide label muted">Futsal semanal</span>
        <span className="wide label muted">Times &amp; escalação</span>
        <span className="wide label muted">Auto vs média</span>
        <Link href="/sorteio" className="wide label-lg">Sorteio</Link>
        <span className="label muted">Acesso</span>
      </header>

      <main className="workspace w-5-7">
        <section className="main section roomy" style={{ justifyContent: 'space-between' }}>
          <div className="stack cascade" style={{ gap: 'var(--gl)' }}>
            <div className="stack" style={{ gap: 'var(--gs)' }}>
              <span className="label accent">Entrar na quadra</span>
              <h1 className="display">Sua turma, organizada toda semana.</h1>
              <p className="muted">
                Quem vai, quem paga e quem joga com quem: a lista, os pagamentos e o sorteio dos times num lugar só.
              </p>
            </div>

            <nav className="tabs label-lg" aria-label="Tipo de acesso">
              <Link href={tab('entrar')} aria-selected={!cadastro}>Entrar</Link>
              <Link href={tab('cadastro')} aria-selected={cadastro}>Criar conta</Link>
            </nav>

            {flash && <Flash kind={flash.kind} text={flash.text} />}

            <form action={signInWithGoogle}>
              <input type="hidden" name="next" value={next} />
              <button className="btn btn-white btn-block"><GoogleIcon />Entrar com Google</button>
            </form>

            <p className="divider label muted">ou com e-mail</p>

            <form action={cadastro ? signUp : signIn} className="stack">
              <input type="hidden" name="next" value={next} />
              {cadastro && (
                <label className="field">
                  <span>Nome e apelido de quadra</span>
                  <input className="input" name="name" minLength={2} maxLength={40} placeholder='Ex.: Rafael "Canhoto"' required />
                </label>
              )}
              <label className="field">
                <span>E-mail</span>
                <input className="input" name="email" type="email" autoComplete="email" placeholder="voce@email.com" required />
              </label>
              <label className="field">
                <span>{cadastro ? 'Criar senha' : 'Senha'}</span>
                <input className="input" name="password" type="password" autoComplete={cadastro ? 'new-password' : 'current-password'} placeholder={cadastro ? 'Mínimo 6 caracteres' : '••••••••'} minLength={6} required />
              </label>
              {!cadastro && (
                <Link href={`/senha?next=${encodeURIComponent(next)}`} className="small" style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center', alignSelf: 'flex-start', textDecoration: 'underline' }}>
                  Esqueci minha senha
                </Link>
              )}
              <button className="btn btn-accent btn-block" style={{ marginTop: 'var(--gs)' }}>
                {cadastro ? 'Criar conta' : 'Entrar no F-sports'}
              </button>
            </form>

            <Link href="/sorteio" className="btn btn-white btn-block">Sortear times sem conta</Link>
          </div>

          <p className="small muted" style={{ paddingTop: 'var(--gl)', borderTop: '1px solid var(--outline-variant)' }}>
            Recebeu um link de convite? Entre com Google para cair direto no time.
          </p>
          {legalReady() && (
            <nav className="row small" style={{ flexWrap: 'wrap' }} aria-label="Sobre os seus dados">
              {LEGAL_PAGES.map((p) => <Link key={p.href} href={p.href} style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>{p.label}</Link>)}
            </nav>
          )}
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', background: 'var(--surface-container)' }}>
          <div className="plate">
            <span className="cap tl label muted">Campinho</span>
            <span className="cap tr label muted">5 contra 5</span>
            <span className="cap bl label muted">Notas: 40–99</span>
            <span className="cap br label accent">Toda semana</span>
            {/* Ilustração da tela de entrada (sem time nem esporte carregado): o desenho do futsal, 5v5 na quadra. */}
            <Pitch lines={[1, 2, 1]} goalkeeper shape="quadra" suggest={{}} players={[]} enter />
          </div>
          <div className="index">
            <div>
              <span className="label accent">Autoavaliação</span>
              <p className="small">Dê suas próprias notas nos fundamentos e monte sua ficha técnica.</p>
            </div>
            <div>
              <span className="label accent">Média por time</span>
              <p className="small">Cada grupo avalia você separadamente. Veja sua média real em cada pelada.</p>
            </div>
            <div>
              <span className="label accent">Campinho &amp; elenco</span>
              <p className="small">Escalação no campinho e tabela de elenco no estilo dos jogos de futebol 16-bit.</p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
