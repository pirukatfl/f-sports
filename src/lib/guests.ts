// Regras e textos do convidado sem conta (fase 13). Sem imports de runtime: os testes carregam direto no Node.
// Vaga, espera e limites quem decide é o banco (guest_join, add_guest); aqui só formato e texto.

/** Uma linha de guest_game: tudo o que o link mostra a quem não tem conta (D-05). Nunca nomes do elenco. */
export type GuestGame = {
  team_name: string;
  sport_label: string;
  starts_at: string;
  place: string;
  has_goal: boolean;
  line_spots: number;
  line_in: number;
  goal_spots: number;
  goal_in: number;
  waiting: number;
};
/** Linha de guest_status: um convidado que este aparelho pôs no jogo. */
export type MyGuest = { guest_id: string; name: string; answer: 'line' | 'goal'; wait: number };

/** Nível para o sorteio (D-09). Só quem administra vê. */
export const GUEST_LEVELS = [
  { value: 55, label: 'Iniciante' },
  { value: 70, label: 'Na média' },
  { value: 85, label: 'Joga muito' },
] as const;
export const DEFAULT_LEVEL = 70;

export const GUEST_NAME_ERROR = 'O nome vai de 2 a 40 letras.';

/** O nome como o banco vai gravar (guest_clean_name), ou null se não serve. */
export function guestName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const name = v.replace(/[\s\p{Cc}]+/gu, ' ').trim();
  const size = Array.from(name).length; // por code point, como char_length no banco
  return size >= 2 && size <= 40 ? name : null;
}

const CODES: Record<string, string> = { P0002: 'link', PT410: 'sem-jogo', PT423: 'comecou', PT429: 'limite', '42501': 'bloqueado' };
const MESSAGES = new Map([
  ['nome', GUEST_NAME_ERROR],
  ['link', 'Este link não vale mais. Peça o novo para quem te chamou.'],
  ['sem-jogo', 'Não há jogo marcado agora.'],
  ['comecou', 'O jogo já começou. Fale com quem te chamou.'],
  ['limite', 'O limite de convidados foi atingido. Fale com quem te chamou.'],
  ['bloqueado', 'Sua conta está bloqueada.'],
  ['erro', 'Não foi possível salvar. Verifique a conexão e tente de novo.'],
]);
/** Código curto para o endereço; o texto do banco nunca vai para a URL. */
export const guestErrorCode = (sqlstate: string | undefined): string => CODES[sqlstate ?? ''] ?? 'erro';
export const guestError = (code: unknown): string | null => (typeof code === 'string' ? (MESSAGES.get(code) ?? null) : null);

/** "Faltam 3 para fechar", "Times fechados" ou "Times fechados · 2 na espera". */
export function guestFill(g: Pick<GuestGame, 'line_spots' | 'line_in' | 'goal_spots' | 'goal_in' | 'waiting'>): string {
  const left = Math.max(0, g.line_spots - g.line_in) + Math.max(0, g.goal_spots - g.goal_in);
  const head = left === 0 ? 'Times fechados' : left === 1 ? 'Falta 1 para fechar' : `Faltam ${left} para fechar`;
  return g.waiting > 0 ? `${head} · ${g.waiting} na espera` : head;
}

/** Segunda linha do botão: quantas vagas há naquela lista. */
export function guestSpotNote(g: GuestGame, answer: 'line' | 'goal'): string {
  const free = answer === 'goal' ? g.goal_spots - g.goal_in : g.line_spots - g.line_in;
  return free <= 0 ? 'Lista de espera' : free === 1 ? '1 vaga livre' : `${free} vagas livres`;
}

/** A situação de um convidado deste aparelho. */
export function guestStanding(g: Pick<MyGuest, 'answer' | 'wait'>, goalkeeper: boolean): string {
  const where = goalkeeper ? (g.answer === 'goal' ? ' no gol' : ' na linha') : '';
  return g.wait > 0 ? `${g.wait}º na lista de espera${goalkeeper ? (g.answer === 'goal' ? ' do gol' : ' da linha') : ''}` : `Dentro${where}`;
}

// ───────── Na tela do time ─────────
// O convidado entra nas contas da tela como mais uma linha da fila, com o id "g:<uuid>": o mesmo formato que
// save_team_draw compara. Assim vagas, espera, sorteio e textos contam com ele sem uma segunda lógica.

/** Linha de team_game_guests_list, com o nível e o pago de team_guest_details (só quem administra os recebe). */
export type Guest = {
  guest_id: string;
  name: string;
  answer: 'line' | 'goal';
  place: number;
  wait: number;
  added_by: string | null;
  level?: number | null;
  paid?: boolean;
};

export const guestKey = (id: string) => `g:${id}`;
export const isGuestKey = (id: string) => id.startsWith('g:');
export const guestIdOf = (key: string) => key.slice(2);
/** Nunca parece membro do elenco: o nome leva a marca em toda lista, texto e cartaz. */
export const guestLabel = (name: string) => `${name} (conv.)`;

export const guestPresences = (guests: readonly Guest[]) =>
  guests.map((g) => ({ user_id: guestKey(g.guest_id), answer: g.answer, place: g.place, wait: g.wait }));

/** O convidado como jogador da tela. A nota é o nível da D-09, que só quem administra recebe. */
export const guestPlayers = (guests: readonly Guest[], manage: boolean) =>
  guests.map((g) => ({
    user_id: guestKey(g.guest_id),
    name: guestLabel(g.name),
    avatar_url: null,
    position: null,
    number: null,
    slot: null,
    role: 'member' as const,
    overall: manage ? (g.level ?? DEFAULT_LEVEL) : null,
  }));

export type GuestResult = { ok: true; msg?: string } | { ok: false; msg: string };

const MANAGE_ERRORS = new Map([
  ['PT429', 'Este jogo já tem 10 convidados.'],
  ['PT410', 'Este jogo já passou. Recarregue a página.'],
  ['PT414', 'A cobrança deste jogo está encerrada.'],
  ['P0002', 'Esse convidado já saiu. Recarregue a página.'],
  ['42501', 'Você não pode fazer isso neste time.'],
  ['22023', GUEST_NAME_ERROR],
  ['PGRST202', 'Os convidados ainda não estão liberados no banco.'],
]);
export const manageGuestError = (code: string | undefined): string =>
  MANAGE_ERRORS.get(code ?? '') ?? 'Não foi possível salvar. Verifique a conexão e tente de novo.';
