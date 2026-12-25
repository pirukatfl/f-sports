// Escudo e cores do cartão do jogador (por time). Regras puras, usadas pela rota do cartão, pela tela de escolha e pelas actions.
// Quem decide de verdade é set_team_card_style (dono, administrador do time ou admin); aqui há só formas, padrões e textos.

export const CARD_SHAPES = ['classico', 'reto', 'pontudo', 'arredondado', 'carta', 'hexagono', 'brasao', 'ondulado', 'ogival', 'chanfrado'] as const;
export type CardShape = (typeof CARD_SHAPES)[number];

export type CardStyle = { shape: CardShape; fill: string; edge: string; text: string };

export const DEFAULT_CARD_STYLE: CardStyle = { shape: 'classico', fill: '#00704a', edge: '#a7f3d0', text: '#ffffff' };

/** Desenho de cada escudo no quadro 1080x1350 do cartão (a tela de escolha usa o mesmo quadro). */
export const SHAPE_PATH: Record<CardShape, { label: string; d: string }> = {
  classico: { label: 'Clássico', d: 'M70 170 L400 170 L540 60 L680 170 L1010 170 L1010 930 Q1010 1130 540 1300 Q70 1130 70 930 Z' },
  reto: { label: 'Reto', d: 'M80 120 H1000 V900 Q1000 1130 540 1300 Q80 1130 80 900 Z' },
  pontudo: { label: 'Pontudo', d: 'M80 120 H1000 V1060 L540 1300 L80 1060 Z' },
  arredondado: { label: 'Arredondado', d: 'M80 320 Q80 120 280 120 H800 Q1000 120 1000 320 V900 Q1000 1130 540 1300 Q80 1130 80 900 Z' },
  carta: { label: 'Carta', d: 'M130 100 H950 Q1000 100 1000 150 V1000 Q1000 1050 950 1090 L540 1300 L130 1090 Q80 1050 80 1000 V150 Q80 100 130 100 Z' },
  hexagono: { label: 'Hexágono', d: 'M240 100 H840 L1000 260 V1080 L540 1300 L80 1080 V260 Z' },
  brasao: { label: 'Brasão', d: 'M80 130 H1000 V950 Q1000 1140 780 1200 Q560 1240 540 1300 Q520 1240 300 1200 Q80 1140 80 950 Z' },
  ondulado: { label: 'Ondulado', d: 'M80 160 Q310 60 540 160 Q770 260 1000 160 V900 Q1000 1130 540 1300 Q80 1130 80 900 Z' },
  ogival: { label: 'Ogival', d: 'M80 120 H1000 V700 Q1000 1100 540 1300 Q80 1100 80 700 Z' },
  chanfrado: { label: 'Chanfrado', d: 'M200 100 H880 L1000 220 V1000 Q1000 1100 940 1160 L540 1300 L140 1160 Q80 1100 80 1000 V220 Z' },
};

const HEX = /^#[0-9a-f]{6}$/;
export const isHex = (v: unknown): v is string => typeof v === 'string' && HEX.test(v);

/** Lê o jsonb de team_card_style; qualquer coisa fora do formato volta ao padrão (banco sem a migration = cartão de sempre). */
export function normalizeCardStyle(raw: unknown): CardStyle {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const shape = (CARD_SHAPES as readonly unknown[]).includes(o.shape) ? (o.shape as CardShape) : DEFAULT_CARD_STYLE.shape;
  return {
    shape,
    fill: isHex(o.fill) ? o.fill : DEFAULT_CARD_STYLE.fill,
    edge: isHex(o.edge) ? o.edge : DEFAULT_CARD_STYLE.edge,
    text: isHex(o.text) ? o.text : DEFAULT_CARD_STYLE.text,
  };
}

/** Escurece uma cor #rrggbb (0..1) para o miolo do escudo. */
export function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.round(v * (1 - amount)).toString(16).padStart(2, '0');
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

const ERRORS: Record<string, string> = {
  '42501': 'Só o dono ou um administrador do time muda o escudo do cartão.',
  '23514': 'Escudo ou cor inválidos. Escolha de novo.',
  P0002: 'Time não encontrado. Recarregue a página.',
};
export const cardStyleError = (code: unknown) =>
  typeof code === 'string' && Object.hasOwn(ERRORS, code) ? ERRORS[code] : 'Não foi possível salvar o escudo. Tente de novo.';
export const CARD_STYLE_DONE = 'Escudo do cartão salvo.';

// ───────── Bandeira do time (20270113) ─────────
export type TeamFlag = { url: string | null; show: boolean };

/** Lê flag_url e show_flag do jsonb de team_card_style; banco sem a migration = sem bandeira. */
export function normalizeFlag(raw: unknown): TeamFlag {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { url: typeof o.flag_url === 'string' && o.flag_url.startsWith('https://') ? o.flag_url : null, show: o.show_flag !== false };
}

/** Nome fixo do arquivo em team-flags/<time>/, usado no navegador e na checagem do endereço. */
export const FLAG_FILE = 'flag.webp';

const FLAG_ERRORS: Record<string, string> = {
  '42501': 'Só o dono ou um administrador do time muda a bandeira.',
  '23514': 'Bandeira inválida. Envie a imagem de novo.',
  P0002: 'Time não encontrado. Recarregue a página.',
};
export const flagError = (code: unknown) =>
  typeof code === 'string' && Object.hasOwn(FLAG_ERRORS, code) ? FLAG_ERRORS[code] : 'Não foi possível salvar a bandeira. Tente de novo.';
export const FLAG_DONE = { set: 'Bandeira do time salva.', removed: 'Bandeira do time removida.', shown: 'Bandeira no cartão atualizada.' };
