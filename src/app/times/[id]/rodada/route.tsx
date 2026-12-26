import { ImageResponse } from 'next/og';
import { gameDate } from '@/lib/game';
import { isUuid } from '@/lib/lineup';
import { toMvpState } from '@/lib/mvp';
import { settleMvps } from '@/lib/mvp-write';
import { nightScorers, sideName, standings } from '@/lib/night';
import { readNight } from '@/lib/night-write';
import { createClient, getUser } from '@/lib/supabase/server';

/** Com mais partidas que isto, saem só as vitórias de cada time. */
const MAX_MATCHES = 8;

/**
 * Imagem da rodada (PNG 1080x1350) da noite de um jogo: data, times e vitórias, artilheiro, MVP (se apurado) e
 * partidas. Lida pela RLS (elenco), nunca em cache. Mesmo molde do cartaz.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gameId = new URL(req.url).searchParams.get('jogo') ?? '';
  const missing = () => new Response('Não encontrado', { status: 404 });
  if (!isUuid(id) || !isUuid(gameId) || !(await getUser())) return missing();
  const db = await createClient();
  const [teamRes, gameRes] = await Promise.all([
    db.from('teams').select('name').eq('id', id).maybeSingle(),
    db.from('team_games').select('id').eq('id', gameId).eq('team_id', id).maybeSingle(),
  ]);
  if (teamRes.error || gameRes.error) return new Response('Erro ao ler a rodada', { status: 500 });
  if (!teamRes.data || !gameRes.data) return missing();
  const state = await readNight(db, gameId);
  if (!state || !state.matches.some((m) => m.ended_at)) return new Response('A rodada ainda não tem partida encerrada', { status: 404 });

  // O MVP é o do último jogo do time: só entra se for este e já apurado. Falha aqui só tira a linha.
  await settleMvps(db, id);
  const mvpRes = await db.rpc('team_mvp', { p_team: id });
  const mvp = toMvpState(mvpRes.data, [], []).game;
  const mvps = mvp && mvp.gameId === gameId && mvp.phase === 'closed' && mvp.settled ? mvp.mvps.map((p) => p.name) : [];

  const table = standings(state).filter((s) => s.played > 0);
  const top = nightScorers(state);
  const done = state.matches.filter((m) => m.ended_at);
  const line = { display: 'flex', fontSize: 34, marginBottom: 8 } as const;
  const title = { display: 'flex', fontSize: 26, letterSpacing: 6, color: '#94a3b8', marginTop: 32, marginBottom: 12 } as const;

  return new ImageResponse(
    (
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#0f172a', color: '#fff', padding: 64 }}>
        <div style={{ display: 'flex', fontSize: 28, letterSpacing: 6, color: '#94a3b8' }}>{`RODADA · ${gameDate(state.starts_at)}`.toUpperCase()}</div>
        <div style={{ display: 'flex', fontSize: 72, fontWeight: 800, marginTop: 8 }}>{teamRes.data.name.slice(0, 28)}</div>
        <div style={title}>TIMES</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {table.map((s) => (
            <div key={s.side} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: table.length > 4 ? 32 : 40, marginBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <div style={{ display: 'flex', width: 28, height: 28, background: s.color, border: '2px solid #fff', marginRight: 20 }} />
                {s.name}
              </div>
              <div style={{ display: 'flex', fontWeight: 800 }}>{`${s.wins} ${s.wins === 1 ? 'vitória' : 'vitórias'}`}</div>
            </div>
          ))}
        </div>
        {top && (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={title}>{top.names.length > 1 ? 'ARTILHEIROS' : 'ARTILHEIRO'}</div>
            <div style={line}>{`${top.names.slice(0, 3).join(', ').slice(0, 44)} · ${top.goals} ${top.goals === 1 ? 'gol' : 'gols'}`}</div>
          </div>
        )}
        {mvps.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={title}>{mvps.length > 1 ? 'MVPS' : 'MVP'}</div>
            <div style={line}>{mvps.join(', ').slice(0, 48)}</div>
          </div>
        )}
        {done.length <= MAX_MATCHES && (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={title}>PARTIDAS</div>
            {done.map((m) => (
              <div key={m.id} style={{ display: 'flex', fontSize: 30, marginBottom: 6 }}>
                {`${sideName(state.sides, m.side_a)} ${m.score_a} × ${m.score_b} ${sideName(state.sides, m.side_b)}`}
              </div>
            ))}
          </div>
        )}
      </div>
    ),
    { width: 1080, height: 1350, headers: { 'Cache-Control': 'private, no-store' } },
  );
}
