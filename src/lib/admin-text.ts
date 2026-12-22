// Textos e regras do painel /admin (fase 04.3). Só importa lib pura (mvp.ts): carregado direto pelo Node nos testes.
// Toda frase que depende de dado, e todo texto de erro, mora aqui; os componentes só escolhem a função.
// Cada bloco marcado com [P D-xx] é uma proposta do usuário: se ela cair, sai o bloco inteiro.

import { mvpCounts } from './mvp.ts';

// ───────── Busca e páginas (D-12, D-03) ─────────

export const PAGE_SIZE = 50;
export const SEARCH_MAX = 80;

/** Texto da busca: só texto, sem espaços nas pontas e em até 80 pontos de código (um emoji não é partido). */
export function cleanSearch(v: unknown): string {
  if (typeof v !== 'string') return '';
  return [...v.trim()].slice(0, SEARCH_MAX).join('').trim();
}

/** Número da página: só inteiro positivo de até 4 dígitos; o resto é a página 1. */
export function parsePage(v: unknown): number {
  return typeof v === 'string' && /^[1-9]\d{0,3}$/.test(v) ? Number(v) : 1;
}

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

/** Minúsculas e sem acento, para comparar nomes e e-mails. */
export function plainText(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

// ───────── Listas ─────────

export type ListKind = 'usuarios' | 'times';

/** Contagem de cima da lista; sem resultado, o próprio título diz que não achou (UI-SPEC Textos A). */
export function countTitle(kind: ListKind, n: number, q: string): string {
  const users = kind === 'usuarios';
  if (q === '') {
    if (users) return n === 1 ? '1 usuário' : `${n} usuários`;
    if (n === 0) return 'Nenhum time ainda.';
    return n === 1 ? '1 time' : `${n} times`;
  }
  if (n === 0) return users ? `Ninguém encontrado para "${q}"` : `Nenhum time encontrado para "${q}"`;
  const what = users ? (n === 1 ? 'usuário' : 'usuários') : n === 1 ? 'time' : 'times';
  return `${n} ${what} para "${q}"`;
}

export function emptyHelp(kind: ListKind): string {
  return kind === 'usuarios'
    ? 'Confira a escrita ou busque só uma parte do nome ou do e-mail.'
    : 'Confira a escrita ou busque só uma parte do nome.';
}

/** Para o role="status" quando a busca é limpa. */
export function clearedText(kind: ListKind, n: number): string {
  const title = countTitle(kind, n, '');
  return `Busca limpa. ${title.endsWith('.') ? title : `${title}.`}`;
}

export function pageText(page: number, total: number): string {
  return `Página ${page} de ${pageCount(total)}`;
}

export const SEARCH_FAILED = 'Não foi possível buscar. Verifique a conexão e tente de novo.';
export const PAGE_EMPTY = 'Esta página da lista está vazia.';
export const CUT_SEARCH = 'A busca olha só os times desta lista.';

export function userTeams(n: number): string {
  return n === 0 ? 'Sem time' : n === 1 ? '1 time' : `${n} times`;
}

export function teamPlayers(n: number): string {
  return n === 1 ? '1 jogador' : `${n} jogadores`;
}

export function ownerLine(name: string): string {
  return `Dono: ${name}`;
}

// ───────── Um usuário ─────────

/** Nome acessível do cartão-link: "Rafael Mendes, rafael@exemplo.com, 2 times, admin". O e-mail é [P D-03]. */
export function userCardLabel(u: {
  name: string;
  email?: string | null;
  teams: number;
  admin: boolean;
  blocked: boolean;
}): string {
  return [u.name, u.email, userTeams(u.teams), u.admin && 'admin', u.blocked && 'bloqueado']
    .filter((part): part is string => typeof part === 'string' && part !== '')
    .join(', ');
}

// Datas no relógio de São Paulo, como game.ts. Aqui levam o ano, porque login, bloqueio e notas podem ser antigos.
const FMT = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function parts(iso: string): Map<string, string> {
  return new Map(FMT.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
}

/** "14/12/2026" */
export function stampDay(iso: string): string {
  const p = parts(iso);
  return `${p.get('day')}/${p.get('month')}/${p.get('year')}`;
}

/** "14/12/2026 às 20:15" */
export function stampTime(iso: string): string {
  const p = parts(iso);
  return `${stampDay(iso)} às ${p.get('hour')}:${p.get('minute')}`;
}

/** "No app desde 12/12/2026 · Último login: 14/12/2026 às 20:15", ou "· Nunca entrou". */
export function userSince(createdAt: string, lastSignIn: string | null): string {
  const login = lastSignIn === null ? 'Nunca entrou' : `Último login: ${stampTime(lastSignIn)}`;
  return `No app desde ${stampDay(createdAt)} · ${login}`;
}

/** "Futsal · PIV · nº 10"; cada parte some quando falta. */
export function memberLine(
  sport: string | null | undefined,
  position: string | null | undefined,
  number: number | null | undefined,
): string {
  return [sport, position, number == null ? null : `nº ${number}`].filter((x) => x).join(' · ');
}

export function nameSaved(name: string): string {
  return `Nome salvo: ${name}.`;
}

export const NAME_ERROR = 'O nome precisa ter de 2 a 40 caracteres.';

// ───────── Acesso [P D-02, D-10] e D-11 ─────────

export function accessSince(iso: string): string {
  return `Acesso bloqueado desde ${stampTime(iso)}.`;
}

export function ownsTeams(name: string, n: number): string {
  return n === 1
    ? `${name} é dono de 1 time. Com a conta bloqueada, só o admin cuida dele. Passe o time antes, se quiser.`
    : `${name} é dono de ${n} times. Com a conta bloqueada, só o admin cuida deles. Passe os times antes, se quiser.`;
}

export function blockQuestion(name: string): string {
  return `Bloquear o acesso de ${name}? A pessoa para de ver e de mudar qualquer coisa no app agora, mesmo com a tela aberta.`;
}

export function accessBlocked(name: string): string {
  return `${name} está com o acesso bloqueado.`;
}

export function accessFreed(name: string): string {
  return `${name} pode usar o app de novo.`;
}

/** [P D-10] */
export const BLOCK_KEEPS =
  'O lugar no elenco, a presença no jogo aberto e os convites já criados continuam até você ou o dono mudarem.';

// ───────── Foto de outra pessoa [P D-04] ─────────

export function photoCopy(name: string): { alt: string; initials: string; question: string; removed: string } {
  return {
    alt: `Foto de ${name}`,
    initials: `Sem foto: iniciais de ${name}`,
    question: `Remover a foto de ${name}? No lugar aparecem as iniciais. A pessoa pode enviar outra.`,
    removed: 'Foto removida. Alguns aparelhos podem mostrar a antiga por até 1 hora.',
  };
}

// ───────── Convites (D-08) ─────────
// `when` já vem formatado por gameDate() de game.ts ("seg, 14/12 às 20:15").

export function invitesTitle(n: number): string {
  return `Links de convite (${n})`;
}

export function inviteBy(name: string, when: string): string {
  return `Criado por ${name} em ${when}`;
}

export function inviteUntil(when: string): string {
  return `Vale até ${when}`;
}

export function revokeQuestion(ref: string): string {
  return `Revogar o link terminado em ${ref}? Ninguém mais entra por ele. Quem já entrou continua no time.`;
}

export function revokeAllQuestion(n: number, team: string): string {
  return `Revogar os ${n} links do ${team}? Ninguém mais entra por eles. Quem já entrou continua no time.`;
}

export function revoked(n: number): string {
  return n === 1 ? 'Link revogado.' : `${n} links revogados.`;
}

export const REVOKE_GONE = 'Esse link já não valia mais. A lista foi atualizada.';

// "Revogar todos" só apaga o que o admin viu (admin_revoke_invites com p_before): o limite é o created_at do link mais
// novo da tela, no texto inteiro que o banco devolveu, com os microssegundos. Passar pelo Date arredondaria para baixo
// e deixaria o link mais novo de fora.
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:\d{2})?)$/;

/** Um timestamptz como o PostgREST devolve ("2026-12-15T10:00:00.123456+00:00"). */
export function isStamp(v: unknown): v is string {
  return typeof v === 'string' && STAMP.test(v) && !Number.isNaN(Date.parse(v));
}

/** O mais novo dos timestamps, no texto original; null se a lista é vazia. */
export function newestStamp(stamps: readonly string[]): string | null {
  const key = (s: string): [number, number] => [Date.parse(s), Number(((/\.(\d+)/.exec(s)?.[1] ?? '').padEnd(6, '0')).slice(3, 6))];
  let best: string | null = null;
  for (const s of stamps) {
    if (!isStamp(s)) continue;
    if (best === null) { best = s; continue; }
    const [a, b] = [key(s), key(best)];
    if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) best = s;
  }
  return best;
}

/** O PostgREST não achou a função com estes argumentos: a 20261219000000_ajustes_admin.sql ainda não foi aplicada. */
export function isMissingRpc(code: string | undefined): boolean {
  return code === 'PGRST202' || code === '42883';
}

// ───────── Dono do time [P D-05] ─────────

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

/** `blocked`: a conta está bloqueada e não pode ser dona; a opção vem marcada (o banco recusa de qualquer jeito, PT409). */
export function ownerOption(name: string, position: string | null, number: number | null, blocked = false): string {
  const line = memberLine(null, position, number);
  const text = line === '' ? name : `${name} · ${line}`;
  return blocked ? `${text} · acesso bloqueado` : text;
}

export const OWNER_BLOCKED_HELP = 'Quem está com o acesso bloqueado aparece marcado e não pode ser dono. Desbloqueie antes, na página da pessoa.';

export function passQuestion(team: string, next: string, current: string): string {
  return `Passar o ${team} para ${next}? ${current} deixa de cuidar do time e continua no elenco como jogador.`;
}

export function keepOwner(current: string): string {
  return `Manter ${firstName(current)}`;
}

export function passed(team: string, next: string): string {
  return `Agora o dono do ${team} é ${next}.`;
}

export function passLeft(name: string): string {
  return `${name} saiu do time. A lista foi atualizada.`;
}

export function passBlocked(name: string): string {
  return `${name} está com o acesso bloqueado e não pode ser dono. Desbloqueie antes ou escolha outra pessoa.`;
}

export function soloOwner(name: string): string {
  return `Só ${name} está no elenco. Para passar o time, outra pessoa precisa entrar pelo link de convite.`;
}

export const PASS_EMPTY = 'Escolha o novo dono.';

// ───────── Apagar o time [P D-06] ─────────

export function deleteTeamText(players: number): string {
  return `Some para sempre: o elenco com ${teamPlayers(players)} e a escalação, as notas que uns deram aos outros neste time, o jogo com a lista de presença, o último sorteio, as fotos e vídeos e os links de convite. Continuam: as contas das pessoas, a autoavaliação e os outros times.`;
}

export function deleteTeamQuestion(team: string): string {
  return `Apagar o ${team} e tudo que é dele? Não dá para desfazer.`;
}

// ───────── Notas com autor [P D-07] ─────────

/** Linha da lista de jogadores: a média dos colegas, ou só se há alguma nota. */
export function ratingNote(average: number | null, any: boolean): string {
  if (average !== null) return `Média ${Math.round(average)}`;
  return any ? 'Tem notas' : 'Sem notas';
}

export function ratingsTitle(n: number): string {
  return `Notas dos colegas (${n})`;
}

export function noRatings(name: string): string {
  return `Ninguém do time avaliou ${name} ainda.`;
}

export function noSelf(name: string): string {
  return `${name} ainda não fez a autoavaliação.`;
}

export function soloRatings(name: string): string {
  return `Só ${name} no elenco: ainda não há notas de colegas.`;
}

export function ratingsDate(iso: string): string {
  return `Atualizadas em ${stampTime(iso)}`;
}

export function deleteRatingsQuestion(rater: string, rated: string): string {
  return `Apagar todas as notas que ${rater} deu para ${rated} neste time? A média muda na hora e não dá para desfazer. ${rater} pode avaliar de novo.`;
}

export function ratingsDeleted(rater: string, rated: string): string {
  return `Notas de ${rater} para ${rated} apagadas.`;
}

/** Uma nota em tag: "PAS 80" (ou o nome da habilidade, sem sigla) e o texto lido por inteiro, "Passe, 80". Desativada vai marcada. */
export function ratingTag(label: string, short: string | null, score: number, active = true): { text: string; read: string } {
  const code = short && short.trim() !== '' ? short : label;
  return {
    text: active ? `${code} ${score}` : `${code} ${score} · desativada`,
    read: active ? `${label}, ${score}` : `${label}, ${score}, desativada`,
  };
}

/** Nome acessível do botão "Apagar notas" de cada autor. */
export function deleteRatingsLabel(rater: string, rated: string): string {
  return `Apagar as notas de ${rater} para ${rated}`;
}

/** Nome acessível da lista de autores. */
export function ratingsListLabel(n: number): string {
  return `Notas dos colegas, ${n}`;
}

export const RATINGS_GONE = 'Essas notas já tinham sido apagadas. A lista foi atualizada.';

// ───────── MVP da partida (fase 7, D-19) ─────────

export const MVP_ADMIN_TITLE = 'MVP das partidas';
export const MVP_NOT_MANUAL = 'O MVP sai só dos votos. Aqui você vê quem votou em quem e pode apagar um voto; se a votação já fechou, a apuração é refeita.';
export const MVP_READ_FAILED = 'Não foi possível ler a votação do MVP. Verifique a conexão e recarregue.';
export const NO_VOTES_ADMIN = 'Nenhum voto de MVP neste time ainda.';
export const VOTE_OPEN_TAG = 'Votação aberta';
export const VOTE_CLOSED_TAG = 'Votação fechada';
export const VOTE_NOT_COUNTED = 'Não contou';
export const NO_MVP_ADMIN = 'Sem MVP';
export const MONTH_ADMIN_TITLE = 'MVP do mês';

export const VOTE_GONE = 'Esse voto já tinha sido apagado. A lista foi atualizada.';

export function voteLine(voter: string, voted: string): string {
  return `${voter} votou em ${voted}`;
}

/** "MVP: Ana · 3 votos"; empate: "MVPs (empate): Ana, Caio e Bia · 2 votos" (os votos são os de cada um). */
export function mvpAdminLine(names: string[], votes: number): string {
  const count = `${votes} ${votes === 1 ? 'voto' : 'votos'}`;
  if (names.length <= 1) return `MVP: ${names[0] ?? ''} · ${count}`;
  return `MVPs (empate): ${names.slice(0, -1).join(', ')} e ${names[names.length - 1]} · ${count}`;
}

export function deleteVoteQuestion(voter: string, voted: string): string {
  return `Apagar o voto de ${voter} em ${voted}? Se a votação já fechou, o MVP pode mudar.`;
}

/** Nome acessível do botão "Apagar voto" de cada linha. */
export function deleteVoteLabel(voter: string, voted: string): string {
  return `Apagar o voto de ${voter} em ${voted}`;
}

export function voteDeleted(voter: string, voted: string): string {
  return `Voto de ${voter} em ${voted} apagado.`;
}

// ───────── Erros ─────────

export type AdminScope = 'usuario' | 'acesso' | 'time' | 'convite' | 'apagar' | 'notas' | 'mvp';

const GENERIC = 'Não foi possível salvar. Verifique a conexão e tente de novo.';
const DELETE_GENERIC = 'Não foi possível apagar o time. Verifique a conexão e tente de novo.';
const ONLY_ADMIN = 'Só o admin pode mudar isto.';
const ONLY_ADMIN_TEAM = 'Só o admin pode mudar este time.';
const USER_GONE = 'Este usuário não existe mais. Volte para a lista.';
const TEAM_GONE = 'Este time não existe mais. Volte para a lista.';
// Map (e não objeto) para que chaves como '__proto__' nunca encontrem nada.
const ERRORS: ReadonlyMap<string, string> = new Map([
  ['42501:usuario', ONLY_ADMIN],
  ['42501:acesso', ONLY_ADMIN],
  ['42501:time', ONLY_ADMIN_TEAM],
  ['42501:convite', ONLY_ADMIN_TEAM],
  ['42501:apagar', ONLY_ADMIN_TEAM],
  ['42501:notas', ONLY_ADMIN_TEAM],
  ['42501:mvp', ONLY_ADMIN_TEAM],
  ['P0002:usuario', USER_GONE],
  ['P0002:acesso', USER_GONE],
  ['23503:usuario', USER_GONE],
  ['23503:acesso', USER_GONE],
  ['PT409:acesso', 'Esta conta é de admin e não pode ser bloqueada.'],
  ['23514:usuario', NAME_ERROR],
  ['23514:time', NAME_ERROR],
  ['P0002:time', TEAM_GONE],
  ['P0002:convite', TEAM_GONE],
  ['P0002:apagar', TEAM_GONE],
  ['P0002:notas', TEAM_GONE],
  ['P0002:mvp', TEAM_GONE],
]);

/** Texto fixo em pt-BR para um código SQLSTATE; nunca devolve texto do banco. */
export function adminFail(code: string | undefined, scope: AdminScope): string {
  return ERRORS.get(`${code}:${scope}`) ?? (scope === 'apagar' ? DELETE_GENERIC : GENERIC);
}

// ───────── MVP na página do usuário (fase 7, D-13) ─────────

export const MVP_USER_TITLE = 'MVP';
export const NO_MVP_USER = 'Esta pessoa ainda não foi MVP.';
export const MVP_USER_FAILED = 'Não foi possível ler os MVPs desta pessoa. Recarregue a página.';

/** "3× MVP · 2× MVP do mês"; sem nenhum: "Nenhuma vez MVP". */
export function mvpUserCounts(matches: number, months: number): string {
  return mvpCounts(matches, months) || 'Nenhuma vez MVP';
}

export function mvpMonthLine(team: string, month: string): string {
  return `MVP do mês · ${team} · ${month}`;
}
