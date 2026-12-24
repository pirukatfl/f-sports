import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { initials } from '@/lib/initials';
import { isUuid } from '@/lib/lineup';
import { createClient } from '@/lib/supabase/server';

/**
 * Cartão do jogador (PNG 1080x1350, para mandar no grupo): foto do perfil, nome, número, posição e presença nos últimos jogos. Só
 * leitura pela RLS (o elenco lê o time); o proxy exige login. Arte própria, sem escudos nem sprites.
 */
const PHOTO = 360;

/**
 * Foto do perfil como PNG em data URL: o `next/og` não desenha WebP (formato do avatar enviado pelo app), então a foto
 * passa pelo sharp, recortada em quadrado. Qualquer falha (sem foto, link fora do ar, formato estranho) devolve null e o
 * cartão sai com as iniciais no lugar.
 */
async function photoDataUrl(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const png = await sharp(Buffer.from(await res.arrayBuffer())).rotate().resize(PHOTO, PHOTO, { fit: 'cover' }).png().toBuffer();
    return `data:image/png;base64,${png.toString('base64')}`;
  } catch {
    return null;
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; uid: string }> }) {
  const { id, uid } = await params;
  if (!isUuid(id) || !isUuid(uid)) return new Response('Não encontrado', { status: 404 });
  const supabase = await createClient();
  const [teamRes, memberRes, attRes] = await Promise.all([
    supabase.from('teams').select('name').eq('id', id).maybeSingle(),
    supabase.from('team_members').select('number, position, profiles!team_members_user_id_fkey(name, avatar_url)').eq('team_id', id).eq('user_id', uid).maybeSingle(),
    supabase.rpc('team_attendance', { p_team: id }),
  ]);
  if (teamRes.error || memberRes.error) return new Response('Erro ao ler o jogador', { status: 500 });
  const team = teamRes.data;
  const member = memberRes.data;
  if (!team || !member) return new Response('Jogador não encontrado', { status: 404 });
  const profRaw = member.profiles as { name: string; avatar_url: string | null } | { name: string; avatar_url: string | null }[] | null;
  const prof = Array.isArray(profRaw) ? profRaw[0] : profRaw;
  const name = prof?.name ?? 'Jogador';
  const photo = await photoDataUrl(prof?.avatar_url ?? null);
  const rows = attRes.error || !Array.isArray(attRes.data) ? [] : (attRes.data as { user_id: string; played: number; games: number }[]);
  const mine = rows.find((r) => r.user_id === uid);

  return new ImageResponse(
    (
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#0f172a', color: '#fff', padding: 72 }}>
        <div style={{ display: 'flex', fontSize: 30, letterSpacing: 6, color: '#94a3b8' }}>{team.name.slice(0, 30).toUpperCase()}</div>
        <div style={{ display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', fontSize: 300, fontWeight: 800, lineHeight: 1, color: '#dc2626' }}>{member.number ?? '–'}</div>
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} width={PHOTO} height={PHOTO} alt="" style={{ borderRadius: PHOTO, border: '10px solid #1d4ed8' }} />
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: PHOTO, height: PHOTO, borderRadius: PHOTO, border: '10px solid #1d4ed8', background: '#1e293b', fontSize: 150, fontWeight: 800, color: '#94a3b8' }}>
                {initials(name)}
              </div>
            )}
          </div>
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
