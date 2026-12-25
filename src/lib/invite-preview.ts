import type { createClient } from './supabase/server';

type Db = Awaited<ReturnType<typeof createClient>>;

/** O que invite_preview já mostra a quem não tem conta (D-05). */
export type InvitePreview = {
  team_name: string;
  sport_label: string;
  inviter_name: string | null;
  inviter_avatar: string | null;
  members: number;
};

export const membersText = (n: number) => (n === 1 ? '1 jogador' : `${n} jogadores`);

/** Para a prévia do link: convite inválido, vencido ou leitura que falhou = null (vai a arte genérica). */
export async function readInvitePreview(db: Db, token: string): Promise<InvitePreview | null> {
  const { data, error } = await db.rpc('invite_preview', { invite: token });
  return error ? null : ((Array.isArray(data) ? (data as InvitePreview[])[0] : undefined) ?? null);
}
