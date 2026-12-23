// Regras e textos de publicar no Instagram do time (fase 11). Sem imports: os testes carregam este arquivo no Node.

export const CAPTION_LIMIT = 2200;
export const HASHTAG_LIMIT = 30;
export const POST_MAX_ITEMS = 10;
/** Proporções (largura ÷ altura) que o feed aceita. */
export const FEED_MIN = 4 / 5;
export const FEED_MAX = 1.91;

export type PostStatus = 'queued' | 'processing' | 'publishing' | 'published' | 'failed';
export const STATUS_TEXT: Record<PostStatus, string> = {
  queued: 'Na fila',
  processing: 'Processando. Pode fechar o app, a gente termina.',
  publishing: 'Publicando',
  published: 'Publicado',
  failed: 'Não saiu',
};

const ERRORS: Record<string, string> = {
  reconectar: 'O Instagram não aceita mais a conexão. O dono do time precisa conectar de novo. Confira no Instagram se o post saiu antes de repetir.',
  desconectado: 'A conta foi desconectada. Confira no Instagram se o post saiu antes de repetir.',
  limite: 'A conta atingiu o limite de publicações do dia. Tente de novo amanhã.',
  midia: 'O Instagram recusou o arquivo. Tente outro, ou use Compartilhar para postar pelo celular.',
  proporcao: 'O Instagram recusou o formato da foto. Tente outra foto.',
  permissao: 'Falta a permissão de publicar. Conecte de novo e deixe todas as opções marcadas.',
  tempo: 'Demorou demais e desistimos. Tente de novo.',
};
export const errorText = (key: string | null | undefined): string =>
  ERRORS[key ?? ''] ?? 'Não deu para publicar agora. Tente de novo em alguns minutos.';

export const hashtags = (caption: string): number => caption.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0;

export function captionError(caption: string): string | null {
  if ([...caption.trim()].length > CAPTION_LIMIT) return `A legenda passa de ${CAPTION_LIMIT} caracteres.`;
  if (hashtags(caption) > HASHTAG_LIMIT) return `O Instagram aceita até ${HASHTAG_LIMIT} hashtags.`;
  return null;
}

/** Sugestão de legenda: o time e o jogo. Nunca nome de jogador (D-07). `day` já vem formatado; `place` pode faltar. */
export const suggestedCaption = (team: string, game?: { day: string; place?: string | null } | null): string =>
  [team, game ? [game.day, game.place].filter(Boolean).join(', ') : ''].filter(Boolean).join(' · ').slice(0, CAPTION_LIMIT);

export type Fit = { width: number; height: number; x: number; y: number };

/**
 * Tela onde a foto cabe inteira, com faixas lisas, sem cortar ninguém (D-08). `ratio` é o da primeira foto do
 * carrossel. null = a foto já serve.
 */
export function fitForFeed(width: number, height: number, ratio?: number): Fit | null {
  const own = width / height;
  const target = Math.min(Math.max(ratio ?? own, FEED_MIN), FEED_MAX);
  if (Math.abs(own - target) < 0.005 && own >= FEED_MIN && own <= FEED_MAX) return null;
  const fit = own < target ? { width: Math.ceil(height * target), height } : { width, height: Math.ceil(width / target) };
  // O arredondamento não pode tirar a tela da faixa aceita.
  if (fit.width / fit.height > FEED_MAX) fit.height += 1;
  return { ...fit, x: Math.round((fit.width - width) / 2), y: Math.round((fit.height - height) / 2) };
}
