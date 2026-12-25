import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { initials } from '@/lib/initials';
import { darken, normalizeCardStyle, normalizeFlag, SHAPE_PATH } from '@/lib/card-style';
import { teamFitting } from '@/lib/fitting';
import { isUuid } from '@/lib/lineup';
import { buildSheet, fmt, type Skill } from '@/lib/ratings';
import { createClient } from '@/lib/supabase/server';

/**
 * Cartão do jogador (PNG 1080x1350, para mandar no grupo): foto do perfil, nome, número, posição, nota média e as 6 melhores habilidades (a mesma conta da ficha: média dos colegas, ou a autoavaliação).
 * Aparece como prévia na ficha do jogador e o botão baixa o mesmo arquivo; nunca fica em cache, porque as notas mudam. Só
 * leitura pela RLS (o elenco lê o time); o proxy exige login. Desenhado como escudo, nas cores do app; arte própria, sem sprites.
 */
const PHOTO = 360;

/**
 * Bandeira do time como PNG em data URL, com a proporção e a transparência originais (cabe numa caixa 200x136; no cartão
 * ela sai na metade disso). Qualquer falha devolve null e o cartão sai sem a bandeira.
 */
async function flagDataUrl(url: string): Promise<{ src: string; w: number; h: number } | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const { data, info } = await sharp(Buffer.from(await res.arrayBuffer())).rotate().resize(200, 136, { fit: 'inside' }).png().toBuffer({ resolveWithObject: true });
    return { src: `data:image/png;base64,${data.toString('base64')}`, w: info.width / 2, h: info.height / 2 };
  } catch {
    return null;
  }
}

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
  const [teamRes, memberRes, avgsRes, selfRes, fit, extraRes, styleRes] = await Promise.all([
    supabase.from('teams').select('name, sport').eq('id', id).maybeSingle(),
    supabase.from('team_members').select('number, position, profiles!team_members_user_id_fkey(name, avatar_url)').eq('team_id', id).eq('user_id', uid).maybeSingle(),
    supabase.from('team_skill_averages').select('user_id, skill, avg_score, votes').eq('team_id', id).eq('user_id', uid),
    supabase.from('self_ratings').select('user_id, skill, score').eq('user_id', uid),
    teamFitting(supabase, id),
    supabase.from('team_member_positions').select('position').eq('team_id', id).eq('user_id', uid),
    // Escudo e cores do time; banco sem a migration 20270112 ou valor estranho = o escudo de sempre.
    supabase.rpc('team_card_style', { p_team: id }),
  ]);
  const style = normalizeCardStyle(styleRes.error ? null : styleRes.data);
  const { fill, edge, text: ink } = style;
  const teamFlag = normalizeFlag(styleRes.error ? null : styleRes.data);
  if (teamRes.error || memberRes.error || avgsRes.error || selfRes.error || extraRes.error || !fit.fitting) return new Response('Erro ao ler o jogador', { status: 500 });
  const team = teamRes.data;
  const member = memberRes.data;
  if (!team || !member) return new Response('Jogador não encontrado', { status: 404 });
  const profRaw = member.profiles as { name: string; avatar_url: string | null } | { name: string; avatar_url: string | null }[] | null;
  const prof = Array.isArray(profRaw) ? profRaw[0] : profRaw;
  const name = prof?.name ?? 'Jogador';
  const [photo, flag] = await Promise.all([photoDataUrl(prof?.avatar_url ?? null), teamFlag.url && teamFlag.show ? flagDataUrl(teamFlag.url) : null]);
  // Habilidades ativas do esporte que valem para ele (goleiro e líbero só com a posição principal).
  const skillsRes = await supabase.from('skills').select('key, label, short').eq('sport', team.sport).eq('active', true).order('sort').order('key');
  if (skillsRes.error) return new Response('Erro ao ler as notas', { status: 500 });
  const skills: Skill[] = skillsRes.data.map((k) => ({ key: k.key, label: k.label, short: k.short ?? null }));
  const sheet = buildSheet(skills.filter((k) => fit.fitting?.get(uid)?.has(k.key)), selfRes.data, avgsRes.data, uid);
  // Destaques: as 6 melhores habilidades (média dos colegas; sem ela, a autoavaliação), só as que têm nota, em duas colunas.
  const stats = sheet.rows
    .flatMap((r) => {
      const score = r.avg ?? r.self;
      return score === null ? [] : [{ label: (r.short ?? r.label.slice(0, 3)).toUpperCase().slice(0, 4), score }];
    })
    .sort((x, y) => y.score - x.score)
    .slice(0, 6);
  // Outras posições ("também joga"), sempre diferentes da principal.
  const extras = extraRes.data.map((e) => e.position).filter((x) => x !== member.position).slice(0, 3);
  const cols = [stats.slice(0, 3), stats.slice(3, 6)];

  const SHIELD = SHAPE_PATH[style.shape].d;
  const center = { display: 'flex', alignItems: 'center', justifyContent: 'center' } as const;

  return new ImageResponse(
    (
      <div style={{ display: 'flex', position: 'relative', width: '100%', height: '100%', color: ink }}>
        <svg width="1080" height="1350" viewBox="0 0 1080 1350" style={{ position: 'absolute', left: 0, top: 0 }}>
          <path d={SHIELD} fill={fill} stroke={edge} strokeWidth="14" strokeLinejoin="round" />
          <path d={SHIELD} transform="translate(540 700) scale(0.93) translate(-540 -700)" fill={darken(fill, 0.12)} stroke={edge} strokeOpacity="0.7" strokeWidth="4" strokeLinejoin="round" />
        </svg>
        <div style={{ ...center, position: 'absolute', left: 150, top: 210, flexDirection: 'column', width: 230 }}>
          <div style={{ display: 'flex', fontSize: 140, fontWeight: 800, lineHeight: 1 }}>{fmt(sheet.shown, '–')}</div>
          {member.position && <div style={{ display: 'flex', fontSize: 58, fontWeight: 800, color: edge, marginTop: 2 }}>{member.position.slice(0, 4).toUpperCase()}</div>}
          {extras.map((x) => (
            <div key={x} style={{ display: 'flex', fontSize: 30, fontWeight: 800, color: edge, opacity: 0.75, marginTop: 2 }}>{x.slice(0, 4).toUpperCase()}</div>
          ))}
          <div style={{ display: 'flex', width: 90, height: 6, background: edge, marginTop: 12 }} />
          <div style={{ display: 'flex', alignItems: 'center', marginTop: 8 }}>
            {flag && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={flag.src} width={flag.w} height={flag.h} alt="" style={{ marginRight: 14 }} />
            )}
            <div style={{ display: 'flex', fontSize: 60, fontWeight: 800, color: edge }}>{member.number ?? '–'}</div>
          </div>
        </div>
        <div style={{ ...center, position: 'absolute', left: 430, top: 200, width: 440, height: 440 }}>
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} width={PHOTO} height={PHOTO} alt="" style={{ borderRadius: PHOTO, border: `10px solid ${edge}` }} />
          ) : (
            <div style={{ ...center, width: PHOTO, height: PHOTO, borderRadius: PHOTO, border: `10px solid ${edge}`, background: fill, fontSize: 150, fontWeight: 800, color: ink }}>
              {initials(name)}
            </div>
          )}
        </div>
        <div style={{ ...center, position: 'absolute', left: 130, top: 665, width: 820, flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: name.length > 14 ? 70 : 88, fontWeight: 800, textTransform: 'uppercase' }}>{name.slice(0, 22)}</div>
          <div style={{ display: 'flex', width: 700, height: 4, background: edge, marginTop: 20 }} />
        </div>
        <div style={{ position: 'absolute', left: 210, top: 810, width: 660, display: 'flex', justifyContent: 'space-between' }}>
          {cols.map((col, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', width: 300, borderLeft: i === 1 ? `4px solid ${edge}` : 'none', paddingLeft: i === 1 ? 30 : 0 }}>
              {col.map((k) => (
                <div key={k.label} style={{ display: 'flex', alignItems: 'baseline', fontSize: 58, fontWeight: 800, marginBottom: 10 }}>
                  <div style={{ display: 'flex', width: 120 }}>{fmt(k.score)}</div>
                  <div style={{ display: 'flex', color: edge, fontSize: 50 }}>{k.label}</div>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div style={{ ...center, position: 'absolute', left: 280, top: 1130, width: 520, fontSize: 30, letterSpacing: 6, color: edge }}>{team.name.slice(0, 20).toUpperCase()}</div>
      </div>
    ),
    { width: 1080, height: 1350, headers: { 'Cache-Control': 'private, no-store' } },
  );
}
