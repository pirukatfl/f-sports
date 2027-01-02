import { Maquete } from '@/components/Maquete';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Flash } from '@/components/Flash';
import { SubmitButton } from '@/components/SubmitButton';
import { loginFlash } from '@/lib/login';
import { requestPassword } from './actions';

export const metadata: Metadata = { title: 'Esqueci minha senha', robots: { index: false } };

type Props = { searchParams: Promise<{ ok?: string; erro?: string; next?: string }> };

export default async function ForgotPasswordPage({ searchParams }: Props) {
  const { ok, erro, next } = await searchParams;
  const flash = loginFlash(ok, erro);
  return (
    <div className="frame narrow">
      <header className="topbar">
        <Link href="/" className="brand label-lg">F-sports</Link>
        <Link href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'} className="label-lg">Entrar</Link>
      </header>
      <Maquete />
      <main className="section roomy grow">
        <h1 className="headline">Esqueci minha senha</h1>
        <p className="muted">Digite o e-mail da sua conta. Vamos mandar um link para você criar uma senha nova.</p>
        {flash && <Flash kind={flash.kind} text={flash.text} />}
        <form action={requestPassword} className="stack">
          <label className="field">
            <span>E-mail</span>
            <input className="input" name="email" type="email" autoComplete="email" placeholder="voce@email.com" required />
          </label>
          <SubmitButton className="btn btn-accent btn-block" pendingText="Enviando…">Mandar o link</SubmitButton>
        </form>
        <p className="small muted">Entrou com Google? Não precisa de senha: volte e toque em Entrar com Google.</p>
      </main>
    </div>
  );
}
