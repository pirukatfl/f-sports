// Tipos mínimos do domínio. Para tipos completos: `npx supabase gen types typescript`.
export type Position = 'GOL' | 'FIX' | 'ALA' | 'PIV';

export type Player = {
  user_id: string;
  name: string;
  avatar_url: string | null;
  position: Position | null;
  number: number | null;
  slot: number | null; // 1..5 = titular, null = banco
  role: 'owner' | 'member';
  overall: number | null; // nota exibida: média dos colegas (2+ votos) ou, sem ela, a autoavaliação
  source?: 'time' | 'auto' | null;
};
