import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Quadra } from '@/components/Quadra';
import { gameDate } from '@/lib/game';
import { readGame } from '@/lib/game-write';
import { isUuid } from '@/lib/lineup';
import { readNight } from '@/lib/night-write';
import { createClient, getUser } from '@/lib/supabase/server';
import { finishNight, loadNight, sendNight, takeBoard } from '../night-actions';

export const metadata: Metadata = { title: 'Modo quadra' };

export default async function QuadraPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const user = await getUser();
  if (!user) redirect('/login');
  const db = await createClient();
  const { data: team } = await db.from('teams').select('id, name').eq('id', id).maybeSingle();
  if (!team) notFound();
  const { game } = await readGame(db, id);
  const state = game ? await readNight(db, game.game_id) : null;
  if (!game || !state) redirect(`/times/${id}?ver=jogo`);
  const { data: me } = await db.from('team_members').select('role').eq('team_id', id).eq('user_id', user.id).maybeSingle();

  const ids = state.sides.flatMap((s) => s.players.map((p) => p.id)).filter((x) => !x.startsWith('g:'));
  const { data: photos } = await db.from('profiles').select('id, avatar_url').in('id', ids);

  return (
    <Quadra
      key={game.game_id}
      initial={state}
      userId={user.id}
      canManage={me?.role === 'owner' || me?.role === 'manager'}
      teamName={team.name}
      day={gameDate(game.starts_at)}
      backHref={`/times/${id}?ver=jogo`}
      avatars={Object.fromEntries((photos ?? []).map((p) => [p.id, p.avatar_url]))}
      actions={{
        load: loadNight,
        send: sendNight,
        take: takeBoard.bind(null, id),
        finish: finishNight.bind(null, id),
      }}
    />
  );
}
