import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { MediaGrid } from '@/components/MediaGrid';
import { MediaUpload } from '@/components/MediaUpload';
import { TopBar } from '@/components/TopBar';
import { isUuid } from '@/lib/lineup';
import { usageText } from '@/lib/media';
import { PAGE, readMedia } from '@/lib/media-write';
import { createClient, getUser } from '@/lib/supabase/server';
import { beginMedia, cancelMedia, deleteMedia, editMedia, finishMedia, openMedia } from '../actions';

export const metadata: Metadata = { title: 'Fotos do time' };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ n?: string }> };

/** Álbum do time (fase 10). Só o elenco e o admin leem (RLS e bucket privado). */
export default async function TeamPhotosPage({ params, searchParams }: Props) {
  const [{ id }, { n }] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const count = Math.min(Math.max(Number.parseInt(n ?? '', 10) || PAGE, PAGE), PAGE * 10);
  const [supabase, user] = await Promise.all([createClient(), getUser()]);
  const [teamRes, meRes] = await Promise.all([
    supabase.from('teams').select('id, name, owner_id').eq('id', id).maybeSingle(),
    user ? supabase.from('team_members').select('role').eq('team_id', id).eq('user_id', user.id).maybeSingle() : null,
  ]);
  if (teamRes.error || meRes?.error) throw new Error('fotos: leitura falhou');
  const team = teamRes.data;
  if (!team) notFound();
  const manage = user != null && (team.owner_id === user.id || meRes?.data?.role === 'manager');
  const data = await readMedia(supabase, team.id, count);

  const base = `/times/${team.id}`;
  return (
    <div className="frame">
      <TopBar current="campinho" teamHref={base} />
      <main className="grow">
        <section className="section strong tinted roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <div>
              <Link className="btn btn-sm" style={{ minHeight: 44 }} href={base}>Voltar ao time</Link>
            </div>
            <div className="stack-xs" style={{ minWidth: 0 }}>
              <span className="label accent" style={{ overflowWrap: 'anywhere' }}>{team.name}</span>
              <h1 className="headline-md">Fotos do time</h1>
              {data && <span className="muted">{usageText(data.used, data.limit)}</span>}
            </div>
          </div>
        </section>
        {data === null ? (
          <section className="section roomy">
            <p className="muted">O álbum ainda não está disponível.</p>
          </section>
        ) : (
          <>
            <section className="section roomy">
              <div style={{ maxWidth: 640, width: '100%' }}>
                <MediaUpload teamId={team.id} games={data.games} limits={data.limits} actions={{ begin: beginMedia, finish: finishMedia, cancel: cancelMedia }} />
              </div>
            </section>
            <section className="section roomy">
              {data.items.length === 0 ? (
                <p className="muted">Nenhuma foto ainda. Mande a primeira do último jogo.</p>
              ) : (
                <MediaGrid
                  teamId={team.id}
                  items={data.items}
                  games={data.games}
                  me={user?.id ?? null}
                  manage={manage}
                  actions={{ edit: editMedia, remove: deleteMedia, open: openMedia }}
                />
              )}
              {data.more && count < PAGE * 10 && (
                <Link className="btn btn-sm" style={{ minHeight: 44, alignSelf: 'flex-start' }} href={`${base}/fotos?n=${count + PAGE}`} scroll={false}>
                  Ver mais
                </Link>
              )}
            </section>
          </>
        )}
      </main>
      <BottomNav current="campinho" teamId={team.id} />
    </div>
  );
}
