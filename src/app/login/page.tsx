import { signIn, signInWithGoogle, signUp } from './actions';

type Props = { searchParams: Promise<{ erro?: string; next?: string; modo?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const { erro, next = '/times', modo } = await searchParams;
  const cadastro = modo === 'cadastro';

  return (
    <main className="screen center">
      <section className="panel stack" style={{ width: 'min(100%, 360px)' }}>
        <h1 className="title">{cadastro ? 'NOVO JOGADOR' : 'PRESS START'}</h1>
        {erro && <p className="alert">{erro}</p>}

        <form action={signInWithGoogle}>
          <input type="hidden" name="next" value={next} />
          <button className="btn btn-block">Entrar com Google</button>
        </form>

        <p className="muted center-text">ou</p>

        <form action={cadastro ? signUp : signIn} className="stack">
          <input type="hidden" name="next" value={next} />
          {cadastro && <input className="input" name="name" placeholder="Nome" required />}
          <input className="input" name="email" type="email" placeholder="Email" required />
          <input className="input" name="password" type="password" placeholder="Senha" minLength={6} required />
          <button className="btn btn-block btn-primary">{cadastro ? 'Cadastrar' : 'Entrar'}</button>
        </form>

        <a className="muted center-text" href={`/login?modo=${cadastro ? 'entrar' : 'cadastro'}&next=${encodeURIComponent(next)}`}>
          {cadastro ? 'Já tenho conta' : 'Criar conta com email'}
        </a>
      </section>
    </main>
  );
}
