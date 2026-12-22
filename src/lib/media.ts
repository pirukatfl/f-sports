// Regras e textos do álbum do time (fase 10). Sem imports: os testes carregam este arquivo no Node.

export const PHOTO_IN_MB = 25;
export const PHOTO_SIDE = 1920;
export const THUMB_SIDE = 480;
export const MAX_BATCH = 10;
export const CAPTION_MAX = 140;
const MB = 1024 * 1024;

export const PHOTO_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
export const VIDEO_TYPES: readonly string[] = ['video/mp4', 'video/quicktime'];
export const ACCEPT = [...PHOTO_TYPES, ...VIDEO_TYPES].join(',');

export type Limits = { videoMb: number; videoSeconds: number };
export const DEFAULT_LIMITS: Limits = { videoMb: 50, videoSeconds: 60 };

export type Kind = 'photo' | 'video';
export type Ext = 'jpg' | 'mp4' | 'mov';

export type MediaItem = {
  id: string;
  kind: Kind;
  ext: Ext;
  caption: string;
  bytes: number;
  width: number;
  height: number;
  seconds: number | null;
  gameId: string | null;
  createdAt: string;
  by: string | null;
  byName: string;
  /** Endereços assinados (1 h). Vídeo não traz o endereço do arquivo: só ao abrir. */
  thumb: string | null;
  url: string | null;
};
export type MediaGame = { id: string; startsAt: string };
export type MediaResult = { ok: true; msg?: string } | { ok: false; msg: string };

export function kindOf(type: string): Kind | null {
  if (PHOTO_TYPES.includes(type)) return 'photo';
  if (VIDEO_TYPES.includes(type)) return 'video';
  return null;
}

export function fitWithin(w: number, h: number, side: number): { w: number; h: number } {
  const scale = Math.min(1, side / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

export type FileProblem = 'tipo' | 'foto-pesada' | 'video-pesado' | 'video-longo' | 'video-curto' | null;

/** `seconds` só é conferido quando já se sabe a duração. */
export function checkMedia(f: { type: string; size: number; seconds?: number }, limits: Limits): FileProblem {
  const kind = kindOf(f.type);
  if (!kind) return 'tipo';
  if (kind === 'photo') return f.size > PHOTO_IN_MB * MB ? 'foto-pesada' : null;
  if (f.size > limits.videoMb * MB) return 'video-pesado';
  if (f.seconds === undefined) return null;
  if (f.seconds < 1) return 'video-curto';
  return f.seconds > limits.videoSeconds + 0.5 ? 'video-longo' : null;
}

export function checkText(problem: Exclude<FileProblem, null>, limits: Limits): string {
  switch (problem) {
    case 'tipo':
      return 'Formato não aceito. Escolha foto JPG, PNG ou WebP, ou vídeo MP4 ou MOV.';
    case 'foto-pesada':
      return `A foto passa de ${PHOTO_IN_MB} MB. Escolha uma imagem menor.`;
    case 'video-pesado':
      return `O vídeo passa de ${limits.videoMb} MB. Corte um trecho menor ou grave em qualidade mais baixa.`;
    case 'video-longo':
      return `O vídeo passa de ${limits.videoSeconds} segundos. Corte um trecho menor.`;
    case 'video-curto':
      return 'O vídeo tem menos de 1 segundo.';
  }
}

const GENERIC = 'Não foi possível concluir. Verifique a conexão e tente de novo.';
const ERRORS: ReadonlyMap<string, string> = new Map([
  ['PT413', 'O álbum do time está cheio. Apague alguns itens para enviar mais.'],
  ['PT507', 'O app está sem espaço para novos arquivos. Avise o administrador.'],
  ['PT409', 'O arquivo não chegou inteiro. Envie de novo.'],
  ['42501', 'Só quem é do time envia fotos e vídeos.'],
  ['22023', 'Confira o arquivo, a legenda e o jogo e tente de novo.'],
  ['P0002', 'Esse item não existe mais. A lista foi atualizada.'],
  ['PGRST202', 'O álbum ainda não está disponível.'],
  ['42883', 'O álbum ainda não está disponível.'],
]);
export const mediaError = (code: string | undefined): string => ERRORS.get(String(code)) ?? GENERIC;

/** Recusa de editar ou apagar tem outro texto: quem tenta já é do time. */
export const editError = (code: string | undefined): string =>
  code === '42501' ? 'Só quem enviou ou quem administra o time pode mudar este item.' : mediaError(code);

export const paths = (teamId: string, id: string, kind: Kind, ext: Ext) => ({
  main: `${teamId}/${id}/${kind === 'photo' ? 'full.jpg' : `video.${ext}`}`,
  thumb: `${teamId}/${id}/thumb.jpg`,
});

export const usageText = (used: number, limit: number): string =>
  `${Math.ceil(used / MB)} de ${Math.round(limit / MB)} MB usados`;

export const duration = (seconds: number): string => {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const DAY = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' });
const MONTH = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' });
export const dayText = (iso: string): string => DAY.format(new Date(iso));
export const gameText = (startsAt: string): string => `Jogo de ${dayText(startsAt)}`;

export type Group = { key: string; title: string; items: MediaItem[] };

/** Por jogo (do mais novo ao mais antigo); o que não tem jogo fica por mês de Brasília, no fim. */
export function groupMedia(items: readonly MediaItem[], games: readonly MediaGame[]): Group[] {
  const byGame = new Map(games.map((g) => [g.id, g.startsAt]));
  const groups = new Map<string, Group & { when: string; loose: boolean }>();
  for (const item of items) {
    const startsAt = item.gameId ? byGame.get(item.gameId) : undefined;
    const month = MONTH.format(new Date(item.createdAt));
    const key = startsAt ? `jogo:${item.gameId}` : `mes:${month}`;
    let g = groups.get(key);
    if (!g) {
      g = { key, title: startsAt ? gameText(startsAt) : `Outras fotos · ${month}`, items: [], when: startsAt ?? item.createdAt, loose: !startsAt };
      groups.set(key, g);
    }
    g.items.push(item);
  }
  return [...groups.values()]
    .sort((a, b) => Number(a.loose) - Number(b.loose) || Date.parse(b.when) - Date.parse(a.when))
    .map(({ key, title, items: list }) => ({ key, title, items: list }));
}

/** Jogo sugerido no envio: o último que começou há até 7 dias. */
export function suggestedGame(games: readonly MediaGame[], now: number): string | null {
  const recent = games
    .filter((g) => Date.parse(g.startsAt) <= now && now - Date.parse(g.startsAt) <= 7 * 86_400_000)
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
  return recent[0]?.id ?? null;
}
