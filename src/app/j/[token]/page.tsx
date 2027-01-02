import { Maquete } from '@/components/Maquete';
import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/Flash';
import { SubmitButton } from '@/components/SubmitButton';
import { gameDate, gameTitle, localValue, mapsUrl } from '@/lib/game';
import { guestError, guestFill, guestSpotNote, guestStanding, type MyGuest } from '@/lib/guests';
import { GUEST_COOKIE } from '@/lib/guest-cookie';
import { readGuestGame } from '@/lib/guests-read';
import { createClient, getUser } from '@/lib/supabase/server';
import { joinAsGuest, leaveAsGuest } from './actions';

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ erro?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const r = await readGuestGame(token);
  const title = 'game' in r ? `Jogo do ${r.game.team_name}` : 'Jogo da pelada';
  const description = 'game' in r ? `${gameDate(r.game.starts_at)} · ${guestFill(r.game)}` : 'Confirme se vai no jogo.';
  // Fora dos buscadores e sem mandar o endereço (que leva o token) para outros sites. 'same-origin', e não 'no-referrer':
  // com 'no-referrer' o formulário enviado antes do JavaScript sai sem origem e o Next recusa.
  return { title, description, openGraph: { title, description, type: 'website', locale: 'pt_BR' }, robots: { index: false }, referrer: 'same-origin' };
}

export default async function GuestPage({ params, searchParams }: Props) {
  const [{ token }, { erro }] = await Promise.all([params, searchParams]);
  const [user, db] = await Promise.all([getUser(), createClient()]);
  const here = `/j/${encodeURIComponent(token)}`;

  // Quem é do elenco responde na presença de sempre (D-08).
  if (user) {
    const { data: team } = await db.rpc('guest_team', { p_token: token });
    if (team) redirect(`/times/${team}/jogo`);
  }

  const r = await readGuestGame(token);
  const secret = (await cookies()).get(GUEST_COOKIE)?.value;
  let mine: MyGuest[] = [];
  if ('game' in r && secret) {
    const { data } = await db.rpc('guest_status', { p_token: token, p_secret: secret });
    mine = (data as MyGuest[] | null) ?? [];
  }
  const game = 'game' in r ? r.game : null;
  const started = game !== null && new Date(game.starts_at).getTime() <= Date.now();
  const message = guestError(erro);

  const form = game && (
    <form action={joinAsGuest.bind(null, token)} className="stack" style={{ gap: 'var(--gs)' }}>
      <label className="field">
        <span>Seu nome</span>
        <input className="input" name="name" autoComplete="name" required minLength={2} maxLength={40} placeholder="Como a turma te chama" />
      </label>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <SubmitButton className="btn btn-accent dest grow" pendingText="Salvando…">
          <span>{game.has_goal ? 'Vou na linha' : 'Vou'}</span>
          <span className="label num">{guestSpotNote(game, 'line')}</span>
        </SubmitButton>
        {game.has_goal && (
          <button type="submit" name="answer" value="goal" className="btn dest grow">
            <span>Vou no gol</span>
            <span className="label num">{guestSpotNote(game, 'goal')}</span>
          </button>
        )}
      </div>
    </form>
  );

  return (
    <div className="frame narrow">
      <header className="topbar">
        <span className="brand label-lg">F-sports</span>
        <span className="label muted">{game?.sport_label ?? 'Jogo'}</span>
      </header>
      <Maquete />
      <main className="section grow" style={{ gap: 'var(--gl)' }}>
        <div className="stack cascade" style={{ gap: 'var(--gs)', paddingTop: 'var(--gm)' }}>
          {game ? (
            <>
              <h1 className="display" style={{ overflowWrap: 'anywhere' }}>{game.team_name}</h1>
              <p className="headline-md num">{gameTitle(game.starts_at, localValue(new Date()))}</p>
              <a href={mapsUrl(game)} target="_blank" rel="noreferrer" style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center', textDecoration: 'underline', overflowWrap: 'anywhere' }}>
                {game.place}
              </a>
              <p className="num" style={{ fontWeight: 600 }}>{guestFill(game)}</p>
            </>
          ) : (
            <h1 className="display">{'error' in r && r.error === 'sem-jogo' ? 'Sem jogo marcado' : 'Link indisponível'}</h1>
          )}
          {'error' in r && <p className="muted">{guestError(r.error)}</p>}
        </div>

        {message && <Flash kind="error" text={message} />}

        {game && mine.length > 0 && (
          <ul className="list">
            {mine.map((g) => (
              <li key={g.guest_id} className="entry">
                <span className="stack-xs">
                  <strong style={{ overflowWrap: 'anywhere' }}>{g.name}</strong>
                  <span className="label">{guestStanding(g, game.has_goal)}</span>
                </span>
                {!started && (
                  <form action={leaveAsGuest.bind(null, token, g.guest_id)}>
                    <SubmitButton className="btn btn-sm danger" pendingText="Saindo…">
                      Desistir
                    </SubmitButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}

        {game && started && <p className="muted">O jogo já começou.</p>}

        {game && !started && mine.length === 0 && (
          <section className="stack" style={{ gap: 'var(--gs)' }} aria-label="Sou convidado">
            <h2 className="headline-md">Sou convidado</h2>
            <p className="small muted">Não precisa criar conta. Seu nome aparece para o time.</p>
            {form}
          </section>
        )}
        {game && !started && mine.length > 0 && mine.length < 3 && (
          <details>
            <summary className="label-lg" style={{ minHeight: 44, display: 'flex', alignItems: 'center' }}>Levar mais uma pessoa</summary>
            {form}
          </details>
        )}

        {!user && (
          <div className="stack" style={{ gap: 'var(--gs)' }}>
            {mine.length > 0 ? (
              <Link className="btn btn-block" style={{ minHeight: 48 }} href="/login?modo=cadastro">Criar minha conta</Link>
            ) : (
              <Link className="btn btn-block" style={{ minHeight: 48 }} href={`/login?next=${encodeURIComponent(here)}`}>Sou do time</Link>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
