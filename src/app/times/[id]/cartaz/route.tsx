import { ImageResponse } from 'next/og';
import { toSavedDraw, splitSides } from '@/lib/draw';
import { isUuid } from '@/lib/lineup';
import { createClient } from '@/lib/supabase/server';

/**
 * Cartaz dos times sorteados (PNG 1080x1350, para mandar no grupo). Só leitura: a RLS decide quem vê o sorteio (o
 * elenco e o admin) e o proxy exige login. Sem sorteio salvo, 404. A arte é própria: vermelho x azul, sem escudos.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return new Response('Não encontrado', { status: 404 });
  const supabase = await createClient();
  const [teamRes, drawRes, picksRes, membersRes] = await Promise.all([
    supabase.from('teams').select('name').eq('id', id).maybeSingle(),
    supabase.from('team_draws').select('mode, formation, has_goalkeeper, created_at').eq('team_id', id).maybeSingle(),
    supabase.from('team_draw_players').select('user_id, side, slot, bench').eq('team_id', id),
    supabase.from('team_members').select('user_id, profiles!team_members_user_id_fkey(name)').eq('team_id', id),
  ]);
  if (teamRes.error || drawRes.error || picksRes.error || membersRes.error) return new Response('Erro ao ler o sorteio', { status: 500 });
  const saved = toSavedDraw(drawRes.data, picksRes.data ?? []);
  if (!teamRes.data || !saved) return new Response('Sem sorteio salvo', { status: 404 });

  const players = (membersRes.data ?? []).map((m) => {
    const p = m.profiles as { name: string } | { name: string }[] | null;
    return { user_id: m.user_id, name: (Array.isArray(p) ? p[0]?.name : p?.name) ?? 'Jogador' };
  });
  const sides = splitSides(saved.picks, players);
  const columns = [
    { title: 'TIME A', sub: 'Vermelho', color: '#dc2626', list: sides.a, bench: sides.benchA },
    { title: 'TIME B', sub: 'Azul', color: '#1d4ed8', list: sides.b, bench: sides.benchB },
  ];

  return new ImageResponse(
    (
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#0f172a', color: '#fff', padding: 64 }}>
        <div style={{ display: 'flex', fontSize: 28, letterSpacing: 6, color: '#94a3b8' }}>TIMES SORTEADOS</div>
        <div style={{ display: 'flex', fontSize: 72, fontWeight: 800, marginTop: 8, marginBottom: 40 }}>{teamRes.data.name.slice(0, 28)}</div>
        <div style={{ display: 'flex', flex: 1, gap: 32 }}>
          {columns.map((c) => (
            <div key={c.title} style={{ display: 'flex', flexDirection: 'column', flex: 1, background: '#1e293b', borderTop: `12px solid ${c.color}`, padding: 32 }}>
              <div style={{ display: 'flex', fontSize: 44, fontWeight: 800 }}>{c.title}</div>
              <div style={{ display: 'flex', fontSize: 26, color: '#94a3b8', marginBottom: 24 }}>{c.sub}</div>
              {c.list.slice(0, 14).map((p) => (
                <div key={p.user_id} style={{ display: 'flex', fontSize: 34, marginBottom: 10 }}>
                  {p.name.slice(0, 18)}
                </div>
              ))}
              {c.bench.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', marginTop: 16, color: '#94a3b8', fontSize: 26 }}>
                  <div style={{ display: 'flex', marginBottom: 6 }}>Banco</div>
                  {c.bench.slice(0, 6).map((p) => (
                    <div key={p.user_id} style={{ display: 'flex', marginBottom: 4 }}>
                      {p.name.slice(0, 18)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    ),
    { width: 1080, height: 1350 },
  );
}
