import { ImageResponse } from 'next/og';
import { isUuid } from '@/lib/lineup';
import { createClient } from '@/lib/supabase/server';

/**
 * Cartão do jogador (PNG 1080x1350, para mandar no grupo): nome, número, posição e presença nos últimos jogos. Só
 * leitura pela RLS (o elenco lê o time); o proxy exige login. Arte própria, sem escudos nem sprites.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; uid: string }> }) {
  const { id, uid } = await params;
  if (!isUuid(id) || !isUuid(uid)) return new Response('Não encontrado', { status: 404 });
  const supabase = await createClient();
  const [teamRes, memberRes, attRes] = await Promise.all([
    supabase.from('teams').select('name').eq('id', id).maybeSingle(),
    supabase.from('team_members').select('number, position, profiles!team_members_user_id_fkey(name)').eq('team_id', id).eq('user_id', uid).maybeSingle(),
    supabase.rpc('team_attendance', { p_team: id }),
  ]);
  if (teamRes.error || memberRes.error) return new Response('Erro ao ler o jogador', { status: 500 });
  const team = teamRes.data;
  const member = memberRes.data;
  if (!team || !member) return new Response('Jogador não encontrado', { status: 404 });
  const prof = member.profiles as { name: string } | { name: string }[] | null;
  const name = (Array.isArray(prof) ? prof[0]?.name : prof?.name) ?? 'Jogador';
  const rows = attRes.error || !Array.isArray(attRes.data) ? [] : (attRes.data as { user_id: string; played: number; games: number }[]);
  const mine = rows.find((r) => r.user_id === uid);

  return new ImageResponse(
    (
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#0f172a', color: '#fff', padding: 72 }}>
        <div style={{ display: 'flex', fontSize: 30, letterSpacing: 6, color: '#94a3b8' }}>{team.name.slice(0, 30).toUpperCase()}</div>
        <div style={{ display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ display: 'flex', fontSize: 300, fontWeight: 800, lineHeight: 1, color: '#dc2626' }}>{member.number ?? '–'}</div>
          <div style={{ display: 'flex', fontSize: 96, fontWeight: 800, marginTop: 24 }}>{name.slice(0, 22)}</div>
          {member.position && <div style={{ display: 'flex', fontSize: 44, color: '#94a3b8', marginTop: 12 }}>{member.position}</div>}
        </div>
        {mine && mine.games > 0 && (
          <div style={{ display: 'flex', fontSize: 40, borderTop: '6px solid #1d4ed8', paddingTop: 24 }}>
            {`Presença: ${mine.played} de ${mine.games} jogos`}
          </div>
        )}
      </div>
    ),
    { width: 1080, height: 1350 },
  );
}
