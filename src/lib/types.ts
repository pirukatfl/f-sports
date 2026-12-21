// Tipos mínimos do domínio. Para tipos completos: `npx supabase gen types typescript`.
/** Sigla da posição no esporte do time (positions.key, ex.: 'GOL'). */
export type Position = string;

export type { PitchShape } from './courts.ts';
import type { PitchShape } from './courts.ts';

/** Esporte do time, montado uma vez por página e passado às ilhas de cliente (dados simples e serializáveis). */
export type SportConfig = {
  key: string;
  label: string;
  formation: string;
  lines: number[];
  goalkeeper: boolean;
  shape: PitchShape;
  starters: number;
  slots: number[];
  suggest: Record<number, string | null>;
  positions: { key: string; label: string }[];
};

/** Time do coração, só o que a tela precisa para desenhar o escudo (ou a bandeira de cores). */
export type ClubMini = { key: string; name: string; pattern: 'solid' | 'vertical' | 'horizontal' | 'diagonal' | 'half'; colors: string[]; crest_url: string | null };

export type Player = {
  user_id: string;
  name: string;
  avatar_url: string | null;
  club?: ClubMini | null; // time do coração, ao lado da foto
  position: Position | null; // a principal
  extra?: Position[]; // as outras ("também joga"), sem a principal, na ordem do esporte
  number: number | null;
  slot: number | null; // 1..titulares do esporte = titular, null = banco
  role: 'owner' | 'manager' | 'member';
  overall: number | null; // nota exibida: média dos colegas (2+ votos) ou, sem ela, a autoavaliação
  source?: 'time' | 'auto' | null;
  crown?: boolean; // MVP da última partida, até o próximo jogo começar (fase 7, D-14)
};
