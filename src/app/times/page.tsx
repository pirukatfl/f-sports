import Link from 'next/link';
import { BottomNav } from '@/components/BottomNav';
import { TopBar } from '@/components/TopBar';
import { gameTitle, localValue, teamGameTag, type GameSummary } from '@/lib/game';
import { createClient } from '@/lib/supabase/server';
import { createTeam } from './actions';

type Props = { searchParams: Promise<{ erro?: string | string[]; ok?: string | string[]; time?: string | string[] }> };

// Erros da URL são códigos fixos; o valor cru nunca vira texto na tela.
const ERRORS = new Map<string, string>([
  ['criar', 'Não foi possível criar o time. Tente de novo.'],
  ['esporte', 'Esse esporte não está mais disponível. Escolha outro.'],
]);

export default async function TeamsPage({ searchParams }: Props) {
  const { erro, ok, time } = await searchParams;
  // Só o código exato 'saiu' mostra algo; o nome vem da URL, então é cortado e só vira texto (React escapa).
  const label = typeof time === 'string' && time.trim() ? Array.from(time.trim()).slice(0, 40).join('') : 'time';
  const okMsg = ok === 'saiu' ? `Você saiu do ${label}.` : null;
  const errMsg = typeof erro === 'string' ? ERRORS.get(erro) : undefined;
  const supabase = await createClient();
  const [{ data: teams }, { data: sports, error: sportsError }, { data: summaries, error: gamesError }] = await Promise.all([
    supabase.from('teams').select('id, name, sport').order('created_at'),
    supabase.from('sports').select('key, label, starters, active, sort').order('sort').order('key'),
    // Sem argumento: o último jogo de cada time de quem chama. É um extra: se só esta leitura falhar, a lista de times sai e uma linha avisa que os jogos não carregaram.
    supabase.rpc('team_game_summary'),
  ]);
  // Resposta que não é uma lista também é falha: sem aviso, "Abrir campinho" em todo time diria que não há jogo.
  const gamesFailed = Boolean(gamesError) || !Array.isArray(summaries);
  const games = new Map(
    (Array.isArray(summaries) ? (summaries as GameSummary[]) : []).filter((g) => g.phase === 'open').map((g) => [g.team_id, g]),
  );
  const now = localValue(new Date());
  const sportLabel = new Map((sports ?? []).map((s) => [s.key, s.label]));
  const active = (sports ?? []).filter((s) => s.active);
  const defaultSport = active.find((s) => s.key === 'futsal')?.key ?? active[0]?.key;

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
            {errMsg && <p className="alert" role="alert">{errMsg}</p>}
            {gamesFailed && Boolean(teams?.length) && <p className="muted" role="status">Não foi possível carregar os jogos agora.</p>}
            {teams?.length ? (
              <ul className="list cards">
                {teams.map((t) => {
                  const game = games.get(t.id);
                  return (
                    <li key={t.id}>
                      <Link href={`/times/${t.id}`}>
                        <div className="stack-xs">
                          <span>{t.name}</span>
                          <span className="label muted">{sportLabel.get(t.sport) ?? t.sport}</span>
                          {game && <span className="muted num">{gameTitle(game.starts_at, now)}</span>}
                        </div>
                        {game ? (
                          <span className={`tag num ${game.my_answer === null ? 'tag-dark' : 'tag-soft'}`} style={{ flex: 'none' }}>
                            {teamGameTag(game)}
                          </span>
                        ) : (
                          <span className="label muted">Abrir campinho</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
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
            {sportsError ? (
              // Leitura falhou (rede, RLS): não é o mesmo que "nenhum esporte ativo" (IN-07).
              <p className="alert" role="alert">Não foi possível carregar os esportes. Recarregue a página.</p>
            ) : active.length ? (
              <div className="stack-xs">
                <label className="field">
                  <span>Esporte</span>
                  <select className="input" name="sport" required defaultValue={defaultSport}>
                    {active.map((s) => (
                      <option key={s.key} value={s.key}>
                        {`${s.label} · ${s.starters} ${s.starters === 1 ? 'titular' : 'titulares'}`}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="muted">O esporte não muda depois.</p>
              </div>
            ) : (
              <p className="alert" role="alert">Nenhum esporte disponível agora. Tente mais tarde.</p>
            )}
            <label className="field">
              <span>Nome do time</span>
              <input className="input" name="name" placeholder="Ex.: Sábado na Laje FC" minLength={2} maxLength={40} required />
            </label>
            <button className="btn btn-dark btn-block" disabled={!active.length}>
              Criar time
            </button>
          </form>
        </aside>
      </main>
      <BottomNav current="times" />
    </div>
  );
}
