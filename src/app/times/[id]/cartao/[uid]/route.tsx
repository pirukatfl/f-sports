import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { initials } from '@/lib/initials';
import { teamFitting } from '@/lib/fitting';
import { isUuid } from '@/lib/lineup';
import { buildSheet, fmt, type Skill } from '@/lib/ratings';
import { createClient } from '@/lib/supabase/server';

/**
 * Cartão do jogador (PNG 1080x1350, para mandar no grupo): foto do perfil, nome, número, posição, nota média e pontos fortes (a mesma conta da ficha: média dos colegas, ou a autoavaliação).
 * Aparece como prévia na ficha do jogador e o botão baixa o mesmo arquivo; nunca fica em cache, porque as notas mudam. Só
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
  const [teamRes, memberRes, avgsRes, selfRes, fit] = await Promise.all([
    supabase.from('teams').select('name, sport').eq('id', id).maybeSingle(),
    supabase.from('team_members').select('number, position, profiles!team_members_user_id_fkey(name, avatar_url)').eq('team_id', id).eq('user_id', uid).maybeSingle(),
    supabase.from('team_skill_averages').select('user_id, skill, avg_score, votes').eq('team_id', id).eq('user_id', uid),
    supabase.from('self_ratings').select('user_id, skill, score').eq('user_id', uid),
    teamFitting(supabase, id),
  ]);
  if (teamRes.error || memberRes.error || avgsRes.error || selfRes.error || !fit.fitting) return new Response('Erro ao ler o jogador', { status: 500 });
  const team = teamRes.data;
  const member = memberRes.data;
  if (!team || !member) return new Response('Jogador não encontrado', { status: 404 });
  const profRaw = member.profiles as { name: string; avatar_url: string | null } | { name: string; avatar_url: string | null }[] | null;
  const prof = Array.isArray(profRaw) ? profRaw[0] : profRaw;
  const name = prof?.name ?? 'Jogador';
  const photo = await photoDataUrl(prof?.avatar_url ?? null);
  // Habilidades ativas do esporte que valem para ele (goleiro e líbero só com a posição principal).
  const skillsRes = await supabase.from('skills').select('key, label, short').eq('sport', team.sport).eq('active', true).order('sort').order('key');
  if (skillsRes.error) return new Response('Erro ao ler as notas', { status: 500 });
  const skills: Skill[] = skillsRes.data.map((k) => ({ key: k.key, label: k.label, short: k.short ?? null }));
  const sheet = buildSheet(skills.filter((k) => fit.fitting?.get(uid)?.has(k.key)), selfRes.data, avgsRes.data, uid);
  // Pontos fortes: as 3 melhores habilidades (média dos colegas; sem ela, a autoavaliação), só as que têm nota.
  const strong = sheet.rows
    .flatMap((r) => {
      const score = r.avg ?? r.self;
      return score === null ? [] : [{ label: r.label, score }];
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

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
        <div style={{ display: 'flex', flexDirection: 'column', borderTop: '6px solid #1d4ed8', paddingTop: 28 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', fontSize: 44 }}>
            <div style={{ display: 'flex', color: '#94a3b8', marginRight: 24 }}>Nota média</div>
            <div style={{ display: 'flex', fontSize: 96, fontWeight: 800 }}>{fmt(sheet.shown, '–')}</div>
          </div>
          {strong.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: 20 }}>
              <div style={{ display: 'flex', fontSize: 30, letterSpacing: 4, color: '#94a3b8' }}>PONTOS FORTES</div>
              {strong.map((k) => (
                <div key={k.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 44, marginTop: 12 }}>
                  <div style={{ display: 'flex' }}>{k.label.slice(0, 26)}</div>
                  <div style={{ display: 'flex', fontWeight: 800 }}>{fmt(k.score)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    ),
    { width: 1080, height: 1350, headers: { 'Cache-Control': 'private, no-store' } },
  );
}
