import { membersText, readInvitePreview } from '@/lib/invite-preview';
import { OG_SIZE, OG_TYPE, ogImage } from '@/lib/og';
import { createClient } from '@/lib/supabase/server';

export const alt = 'Convite para um time no F-sports';
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = await readInvitePreview(await createClient(), token);
  if (!p) return ogImage({ kicker: 'Convite de time', title: 'Bora pra pelada?' });
  return ogImage({
    kicker: 'Você foi convidado',
    title: p.team_name.slice(0, 40),
    lines: [`${p.sport_label} · ${membersText(p.members)}`, ...(p.inviter_name ? [`Convite de ${p.inviter_name.slice(0, 30)}`] : [])],
  });
}
