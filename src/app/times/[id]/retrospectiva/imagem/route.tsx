import { ImageResponse } from 'next/og';
import { isUuid } from '@/lib/lineup';
import { chosen } from '@/lib/recap';
import { readRecap } from '@/lib/recap-read';
import { createClient } from '@/lib/supabase/server';

/**
 * Imagem da retrospectiva (PNG 1080x1350): `?tipo=eu` (os meus números) ou `time`, `?itens=` com o que a pessoa deixou
 * marcado. Mesma arte das prévias (fundo escuro, vermelho x azul); só leitura pelas funções do banco; nunca em cache.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return new Response('Não encontrado', { status: 404 });
  const url = new URL(req.url);
  const kind = url.searchParams.get('tipo') === 'eu' ? 'eu' : 'time';
  const supabase = await createClient();
  const recap = await readRecap(supabase, id);
  if (!recap) return new Response('Retrospectiva indisponível', { status: 404 });
  const items = chosen(recap.items[kind], url.searchParams.get('itens')).slice(0, 6);
  if (items.length === 0) return new Response('Nada escolhido', { status: 404 });
  let title = recap.name;
  if (kind === 'eu') {
    const { data: { user } } = await supabase.auth.getUser();
    const { data } = user ? await supabase.from('profiles').select('name').eq('id', user.id).maybeSingle() : { data: null };
    title = data?.name ?? 'Meu ano';
  }

  return new ImageResponse(
    (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '100%', height: '100%', background: '#0f172a', color: '#fff', padding: 80 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', fontSize: 34, letterSpacing: 8, color: '#94a3b8' }}>
            {`${kind === 'eu' ? recap.name.slice(0, 24) : 'Retrospectiva'} · ${recap.season.title}`.toUpperCase()}
          </div>
          <div style={{ display: 'flex', fontSize: title.length > 18 ? 68 : 92, fontWeight: 800, lineHeight: 1.1 }}>{title.slice(0, 40)}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          {items.map((i) => (
            <div key={i.key} style={{ display: 'flex', alignItems: 'center', gap: 32, borderTop: '3px solid #334155', paddingTop: 24 }}>
              <div style={{ display: 'flex', width: 220, fontSize: 96, fontWeight: 800, lineHeight: 1 }}>{i.value}</div>
              <div style={{ display: 'flex', width: 640, fontSize: i.label.length > 40 ? 32 : 42, color: '#cbd5e1' }}>{i.label}</div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ display: 'flex', width: 96, height: 16, background: '#dc2626' }} />
          <div style={{ display: 'flex', width: 96, height: 16, background: '#1d4ed8' }} />
          <div style={{ display: 'flex', fontSize: 34, fontWeight: 800, marginLeft: 16 }}>F-sports</div>
        </div>
      </div>
    ),
    { width: 1080, height: 1350, headers: { 'Cache-Control': 'private, no-store' } },
  );
}
