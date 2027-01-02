import { Maquete } from '@/components/Maquete';
import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/Flash';
import { SubmitButton } from '@/components/SubmitButton';
import { loginFlash } from '@/lib/login';
import { RECOVERY_COOKIE } from '@/lib/password';
import { getUser } from '@/lib/supabase/server';
import { changePassword } from '../actions';

export const metadata: Metadata = { title: 'Criar senha nova', robots: { index: false } };

type Props = { searchParams: Promise<{ ok?: string; erro?: string }> };

export default async function NewPasswordPage({ searchParams }: Props) {
  const [{ ok, erro }, user, store] = await Promise.all([searchParams, getUser(), cookies()]);
  const done = ok === 'trocada';
  // Só quem chegou pelo link do e-mail troca a senha sem saber a antiga.
  if (!done && (!user || store.get(RECOVERY_COOKIE)?.value !== user.id)) redirect('/senha?erro=link-senha');
  const flash = loginFlash(ok, erro);
  return (
    <div className="frame narrow">
      <header className="topbar">
        <span className="brand label-lg">F-sports</span>
        <span className="label muted">Conta</span>
      </header>
      <Maquete />
      <main className="section roomy grow">
        <h1 className="headline">Criar senha nova</h1>
        {flash && <Flash kind={flash.kind} text={flash.text} />}
        {done ? (
          <Link href="/times?auto=1" className="btn btn-accent btn-block">Ir para o meu time</Link>
        ) : (
          <form action={changePassword} className="stack">
            <label className="field">
              <span>Senha nova</span>
              <input className="input" name="password" type="password" autoComplete="new-password" placeholder="Mínimo 6 caracteres" minLength={6} required />
            </label>
            <SubmitButton className="btn btn-accent btn-block" pendingText="Salvando…">Salvar senha</SubmitButton>
          </form>
        )}
      </main>
    </div>
  );
}
