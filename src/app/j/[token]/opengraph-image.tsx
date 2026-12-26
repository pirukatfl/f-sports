import { gameDate } from '@/lib/game';
import { guestFill } from '@/lib/guests';
import { readGuestGame } from '@/lib/guests-read';
import { OG_SIZE, OG_TYPE, ogImage } from '@/lib/og';

export const alt = 'Jogo da pelada no F-sports';
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await readGuestGame(token);
  if (!('game' in r)) return ogImage({ kicker: 'Jogo da pelada', title: 'Bora pra pelada?' });
  return ogImage({
    kicker: r.game.sport_label,
    title: r.game.team_name.slice(0, 40),
    lines: [`${gameDate(r.game.starts_at)} · ${r.game.place.slice(0, 40)}`, guestFill(r.game)],
  });
}
