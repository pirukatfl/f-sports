import Link from 'next/link';
import { Avatar } from '@/components/Avatar';
import { createClient } from '@/lib/supabase/server';

type Mate = { user_id: string; name: string; avatar_url: string | null };

/**
 * Depois do jogo: atalho para dar nota a quem jogou e ainda não tem a sua. É um extra: qualquer leitura que falhe
 * só esconde o cartão.
 */
export async function RateMates({ teamId, gameId, meId, players }: { teamId: string; gameId: string; meId: string; players: Mate[] }) {
  const supabase = await createClient();
  const [list, given] = await Promise.all([
    supabase.rpc('team_game_list', { p_game: gameId }),
    supabase.from('peer_ratings').select('rated_id').eq('team_id', teamId).eq('rater_id', meId),
  ]);
  if (list.error || !Array.isArray(list.data) || given.error) return null;
  const present = new Set(
    (list.data as { user_id: string; answer: string; wait: number | null }[])
      .filter((p) => p.answer !== 'out' && p.wait === 0)
      .map((p) => p.user_id),
  );
  if (!present.has(meId)) return null;
  const rated = new Set(given.data.map((r) => r.rated_id as string));
  const mates = players.filter((p) => p.user_id !== meId && present.has(p.user_id) && !rated.has(p.user_id));
  if (mates.length === 0) return null;
  return (
    <section className="section" style={{ gap: 'var(--gs)' }} aria-label="Avaliar quem jogou">
      <span className="label accent">Avalie quem jogou com você</span>
      <div className="row">
        {mates.map((p) => (
          <Link key={p.user_id} className="btn btn-sm" href={`/avaliar?time=${teamId}&colega=${p.user_id}`}>
            <Avatar src={p.avatar_url} name={p.name} size="sm" />
            {p.name.split(' ')[0]}
          </Link>
        ))}
      </div>
    </section>
  );
}
