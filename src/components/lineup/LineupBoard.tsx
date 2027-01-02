'use client';

import { useToast } from '@/components/Toaster';
import Link from 'next/link';
import { useEffect, useOptimistic, useRef, useState, useTransition } from 'react';
import { shapeOf } from '@/lib/courts';
import { createPortal } from 'react-dom';
import { Pitch3D, benchSpot } from '@/components/Pitch3D';
import { Avatar } from '@/components/Avatar';
import { CROWN_LABEL, Crown, Crowned } from '@/components/Crown';
import { Pitch } from '@/components/Pitch';
import { PlayerSheet } from '@/components/PlayerSheet';
import { PositionsEditor } from '@/components/PositionsEditor';
import { useDrawActive } from '@/components/DrawStage';
import { RosterPanel } from '@/components/RosterPanel';
import { useRosterPay, type PayColumn } from '@/components/useRosterPay';
import { useRosterPresence, type PresenceAction } from '@/components/useRosterPresence';
import { NO_DRAFT, TeamFormationForm, type FormationDraft, type FormationGame } from '@/components/TeamFormationForm';
import { applyMove, dragHint } from '@/lib/drag';
import { presenceMarks, theirSituation, type GameSummary, type Presence } from '@/lib/game';
import { goalkeeperKey, teamPreviewLabel } from '@/lib/formation';
import {
  alsoPlays,
  benchLabel,
  canRemove,
  describeMove,
  destLabel,
  firstName,
  goalBlock,
  LINEUP_TWO_BENCH,
  lineupError,
  managerDone,
  nowLine,
  ownerHint,
  parseNumber,
  positionsDone,
  removeNote,
  removeQuestion,
  type LineupResult,
} from '@/lib/lineup';
import type { SheetData } from '@/lib/ratings';
import { formationNote, type TeamResult, type Who } from '@/lib/team';
import { decSlot, encSlot, SIDE_STEP, type SidedPlayer } from '@/lib/sides';
import type { SportConfig } from '@/lib/types';
import { ConfirmInline } from '@/components/ConfirmInline';
import { useLineupDrag } from './useLineupDrag';

/**
 * As escritas do editor, por props: o dono passa as de `times/[id]/actions`, o admin as de `admin/times/[id]/actions`.
 * Todas recebem o id do time primeiro. Só Server Actions podem atravessar da página para este componente.
 */
export type LineupActions = {
  move: (teamId: string, userId: string, slot: number | null, side: 1 | 2) => Promise<LineupResult>;
  /** Posição principal e as outras ("também joga") de uma vez. */
  positions: (teamId: string, userId: string, main: string, extra: string[]) => Promise<LineupResult>;
  number: (teamId: string, userId: string, raw: string) => Promise<LineupResult>;
  remove: (teamId: string, userId: string) => Promise<{ ok: boolean }>;
  formation: (teamId: string, form: FormData) => Promise<TeamResult>;
  /** Modo 1 time / 2 times guardado no time (teams.lineup_two). */
  two: (teamId: string, two: boolean) => Promise<LineupResult>;
  /**
   * Marca ou desmarca um administrador do time (D-14). Presente só para o dono e para o admin: é ela que liga a caixa
   * "Administrador do time" e a remoção de outro administrador.
   */
  manager?: (teamId: string, userId: string, on: boolean) => Promise<LineupResult>;
};

/** A action rejeita, em vez de devolver { ok: false }, quando há falha de rede ou 5xx. */
async function attempt(call: () => Promise<LineupResult>, who: Who): Promise<LineupResult> {
  try {
    return await call();
  } catch {
    return { ok: false, error: lineupError(undefined, who) };
  }
}

/**
 * Editor da escalação do dono e do admin: escolhe um jogador (elenco ou campinho) e depois o destino, ou arrasta.
 * Quem grava e a voz dos textos vêm por props (`actions`, `who`); o desenho é o mesmo para os dois.
 */
export function LineupBoard({
  teamId,
  players: sided,
  lineupTwo,
  meId,
  actions,
  who,
  legend,
  rosterHead,
  sheets,
  teamName,
  sport,
  teamFormation,
  sportFormation,
  game,
  presence: presenceIn,
  pay: payIn,
}: {
  teamId: string;
  players: SidedPlayer[];
  /** Modo 2 times guardado no time. */
  lineupTwo: boolean;
  /** Quem está logado e joga neste time; sem ele (admin) não há " (você)" nem linha destacada. */
  meId?: string;
  actions: LineupActions;
  who: Who;
  legend: React.ReactNode;
  rosterHead: React.ReactNode;
  sheets: Record<string, SheetData>;
  teamName: string;
  /** Esporte já com a formação do time (teamConfig). */
  sport: SportConfig;
  /** Formação própria; null = segue a do esporte. */
  teamFormation: string | null;
  sportFormation: string;
  /** Jogo aberto ou começado: trocar a formação muda as vagas dele. */
  game?: FormationGame;
  /** Jogo aberto ou começado: o elenco ganha a marca de quem vai (e a caixa para marcar). */
  presence?: { game: GameSummary; list: Presence[]; action: PresenceAction };
  /** Quem administra marca quem pagou o último jogo que passou (só com a cobrança ligada). */
  pay?: PayColumn;
}) {
  // Dentro da tela a vaga do Time B é vaga + 100 (lib/sides): cada titular tem uma vaga única e o resto não muda.
  const players = sided.map((p) => ({ ...p, slot: encSlot(p.slot, p.side) }));
  const pay = useRosterPay(payIn);
  const presence = useRosterPresence({ game: presenceIn?.game ?? null, list: presenceIn?.list ?? [], players, canManage: true, action: presenceIn?.action });
  // O modo vem do time (teams.lineup_two); o clique muda na hora e o banco confirma em seguida.
  // Como em RatingsOpen: se a página chega com outro valor (o dono, outro administrador do time ou o admin mudou o modo),
  // a tela também muda; o refresh ao voltar para o app não mantém o estado antigo.
  const [twoTeams, setTwoTeams] = useState(lineupTwo || sided.some((p) => p.slot !== null && p.side === 2));
  const [seenTwo, setSeenTwo] = useState(lineupTwo);
  if (lineupTwo !== seenTwo) {
    setSeenTwo(lineupTwo);
    setTwoTeams(lineupTwo || sided.some((p) => p.slot !== null && p.side === 2));
  }
  function chooseTeams(two: boolean) {
    if (two === twoTeams) return;
    setTwoTeams(two);
    startTransition(async () => {
      const res = await attempt(() => actions.two(teamId, two), who);
      if (!res.ok) {
        setTwoTeams(!two);
        toast.error(res.error);
      }
    });
  }
  const secondHasPlayers = players.some((p) => p.slot !== null && p.slot > SIDE_STEP);
  const [selected, setSelected] = useState<string | null>(null);
  const toast = useToast();
  // Formação sendo digitada; null = formulário fechado. Aberto, ninguém é movido: o campinho é só a prévia.
  const [draft, setDraft] = useState<FormationDraft | null>(null);
  const [isPending, startTransition] = useTransition();
  // Arraste em salvamento: o React volta para null quando a transição termina, com sucesso ou erro.
  const [moving, setMoving] = useOptimistic<{ id: string; slot: number | null } | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pitchRef = useRef<HTMLDivElement>(null);
  const rosterHeadRef = useRef<HTMLDivElement>(null);
  // Com um sorteio na tela o campinho é o dele: o da escalação se esconde, e o elenco abaixo continua.
  const drawing = useDrawActive();
  const openerRef = useRef<Element | null>(null);
  const focusSlot = useRef<number | null>(null);
  const formationRef = useRef<HTMLDivElement>(null);
  const changeRef = useRef<HTMLButtonElement>(null);

  // Derivado a cada render: as props revalidadas trazem os valores novos; quem saiu do time fecha o painel.
  const sel = players.find((p) => p.user_id === selected);

  // Ao abrir a seleção, as informações do jogador abrem num modal (<dialog> nativo: prende o foco e fecha com Esc).
  useEffect(() => {
    if (!selected) return;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    titleRef.current?.focus();
  }, [selected]);

  // Botões desabilitados perdem o foco durante o salvamento: depois de uma troca pelo campinho, volta para o slot tocado.
  useEffect(() => {
    if (isPending || focusSlot.current === null) return;
    pitchRef.current?.querySelector<HTMLElement>(`[data-slot="${focusSlot.current}"]`)?.focus();
    focusSlot.current = null;
  }, [isPending]);

  function close() {
    setSelected(null);
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
  }

  // Esc fecha a seleção a partir do campinho, do elenco ou do painel (D-02).
  // Sempre chama a versão mais recente de close(), sem religar o listener a cada render.
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  const open = sel !== undefined;
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') closeRef.current();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const editing = draft !== null;
  useEffect(() => {
    if (editing) formationRef.current?.querySelector('select')?.focus();
  }, [editing]);

  /** Fecha o painel sem close() (que devolveria o foco e rolaria a página) e limpa as mensagens. */
  function clear() {
    openerRef.current = null;
    setSelected(null);
  }

  function editFormation() {
    if (isPending || editing) return;
    clear();
    setDraft(NO_DRAFT);
  }

  function closeFormation(saved?: string) {
    setDraft(null);
    if (saved !== undefined) toast.success(saved);
    changeRef.current?.focus();
  }

  function select(userId: string) {
    openerRef.current = document.activeElement;
    setSelected(userId);
  }

  function toggle(userId: string) {
    if (userId === selected) close();
    else select(userId);
  }

  // Salvamento único do painel: ignora toques enquanto salva (isPending) e traduz o resultado em mensagem.
  // Os controles do painel não usam `disabled`: um botão desabilitado perde o foco do teclado.
  function save(call: () => Promise<LineupResult>, okText: string) {
    startTransition(async () => {
      const res = await attempt(call, who);
      if (res.ok) {
        toast.success(okText);
      } else if (res.gone) {
        setSelected(null);
        toast.warning(res.error);
      } else {
        toast.error(res.error);
      }
    });
  }

  /** A vaga do gol é do goleiro: aviso quando a jogada não pode, null quando pode. */
  function refused(userId: string, target: number | null): string | null {
    if (!sport.goalkeeper) return null;
    return goalBlock(players, applyMove(players, userId, target), goalkeeperKey(sport), game?.list ?? null);
  }

  function move(target: number | null) {
    if (!sel || isPending || target === sel.slot) return;
    const userId = sel.user_id;
    const why = refused(userId, target);
    if (why) return void toast.warning(why);
    const to = target === null ? null : decSlot(target);
    save(() => actions.move(teamId, userId, to?.slot ?? null, to?.side ?? 1), describeMove(players, userId, target));
  }

  const { drag, over, ghostRef, sourceProps, boardProps } = useLineupDrag({
    disabled: isPending || editing,
    onStart: clear,
    onDrop(userId, slot) {
      const why = refused(userId, slot);
      if (why) return void toast.warning(why);
      const okText = describeMove(players, userId, slot);
      startTransition(async () => {
        setMoving({ id: userId, slot });
        const to = slot === null ? null : decSlot(slot);
        const res = await attempt(() => actions.move(teamId, userId, to?.slot ?? null, to?.side ?? 1), who);
        if (res.ok) toast.success(okText);
        else toast.error(res.error);
      });
    },
  });
  const dragged = drag && players.find((p) => p.user_id === drag.id);
  const shown = moving ? applyMove(players, moving.id, moving.slot) : players;
  // Um time só: o campinho mostra o Time A; o Time B (vagas 101+) só aparece em 2 times.
  const shownA = shown.filter((p) => p.slot === null || p.slot <= SIDE_STEP);
  const bench = shown.filter((p) => p.slot === null);
  const savingIds = shown.filter((p, i) => p !== players[i]).map((p) => p.user_id);

  function hint() {
    if (editing) return '';
    if (moving) return 'Salvando…';
    if (drag && dragged) {
      const occupant = players.find((p) => p.slot === over);
      return dragHint({
        name: firstName(dragged.name),
        from: drag.from,
        target: over,
        role: typeof over === 'number' ? (sport.suggest[decSlot(over).slot] ?? null) : null,
        occupant: over !== null && occupant ? firstName(occupant.name) : null,
      });
    }
    return ownerHint(players, sel, who);
  }

  function changePositions(main: string, extra: string[]) {
    if (!sel || isPending) return;
    const userId = sel.user_id;
    save(() => actions.positions(teamId, userId, main, extra), positionsDone(main, extra));
  }

  function pick(slot: number) {
    if (!sel) {
      const occupant = players.find((p) => p.slot === slot);
      if (occupant) select(occupant.user_id);
      return;
    }
    if (slot === sel.slot) return;
    focusSlot.current = slot;
    move(slot);
  }

  // Remoção (D-07): copia id e nome antes do await, pois `sel` muda depois da revalidação.
  async function removeSelected() {
    if (!sel) return null;
    const id = sel.user_id;
    const name = sel.name;
    const res = await actions.remove(teamId, id);
    if (!res.ok) return `Não foi possível remover ${name}. Tente de novo.`;
    setSelected(null);
    openerRef.current = null;
    toast.success(`${name} saiu do elenco.`);
    // O painel e seus botões desmontam: sem isto o foco cairia no body.
    rosterHeadRef.current?.focus();
    return null;
  }

  // Só o dono e o admin recebem a ação de escolher administradores; é ela que também libera remover um (D-14).
  const chooses = actions.manager !== undefined;

  // Caixa "Administrador do time" (D-14): grava ao tocar. Controlada pelo papel que o banco devolveu, então volta ao valor salvo se der erro.
  function changeManager(on: boolean) {
    if (!sel || isPending || !actions.manager) return;
    const userId = sel.user_id;
    const call = actions.manager;
    save(() => call(teamId, userId, on), managerDone(sel.name, on));
  }

  // Formulário próprio (sem SubmitButton/action): o valor digitado precisa ficar no campo quando há erro.
  function submitNumber(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!sel || isPending) return;
    const value = String(new FormData(e.currentTarget).get('number') ?? '');
    const n = parseNumber(value);
    if (n === undefined) {
      toast.warning(lineupError('23514', who));
      return;
    }
    const userId = sel.user_id;
    save(() => actions.number(teamId, userId, value), n === null ? 'Número removido.' : `Número salvo: ${n}.`);
  }

  return (
    <>
      <div className="board">
      <section className="section strong tinted" hidden={drawing} {...boardProps}>
        <div className="row between">
          {legend}
          <div className="row">
            <span className="label muted num">{formationNote(teamFormation, sportFormation)}</span>
            <div className="row" role="group" aria-label="Times no campinho" style={{ gap: 0 }}>
              <button
                type="button"
                className="btn btn-sm"
                style={{ minHeight: 44, borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
                aria-pressed={!twoTeams}
                aria-disabled={secondHasPlayers || undefined}
                title={secondHasPlayers ? LINEUP_TWO_BENCH : undefined}
                onClick={() => !secondHasPlayers && chooseTeams(false)}
              >
                1 time
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{ minHeight: 44, borderTopLeftRadius: 0, borderBottomLeftRadius: 0 }}
                aria-pressed={twoTeams}
                onClick={() => chooseTeams(true)}
              >
                2 times
              </button>
            </div>
            <button
              ref={changeRef}
              type="button"
              className="btn btn-sm"
              style={{ minHeight: 44 }}
              aria-expanded={editing}
              onClick={editFormation}
            >
              Trocar formação
            </button>
          </div>
        </div>
        {draft ? (
          <>
            <div ref={formationRef}>
              <TeamFormationForm
                current={sport.formation}
                sportFormation={sportFormation}
                goalkeeper={sport.goalkeeper}
                starters={sport.starters}
                players={sided}
                save={(form) => actions.formation(teamId, form)}
                onDraft={setDraft}
                onSaved={closeFormation}
                onCancel={closeFormation}
                submitClassName="btn btn-dark"
                game={game}
              />
            </div>
            {/* Formação inválida: fica o último desenho válido, apagado. */}
            <div style={draft.valid ? undefined : { opacity: 0.5 }}>
              <Pitch
                lines={draft.lines ?? sport.lines}
                goalkeeper={sport.goalkeeper}
                shape={sport.shape}
                suggest={{}}
                players={sided.filter((p) => p.slot === null || p.side !== 2)}
                label={teamPreviewLabel(draft.lines ?? sport.lines, sport.goalkeeper, who)}
              />
            </div>
          </>
        ) : (
          <div className="field">
          <div className="field-pitch" ref={pitchRef}>
            <Pitch
              lines={sport.lines}
              goalkeeper={sport.goalkeeper}
              shape={sport.shape}
              suggest={sport.suggest}
              players={twoTeams ? shown : shownA}
              duo={twoTeams}
              selectedId={selected}
              onPick={pick}
              disabled={isPending}
              dnd={{ sourceProps, draggingId: drag?.id ?? null, over, savingIds }}
            />
          </div>
          <div className="field-side">
          <div className="stack-xs">
            <span className="label muted">{`Banco de reservas · ${bench.length} de ${players.length}`}</span>
              <Pitch3D shape={sport.shape} two={false} bench interactive spots={bench.map((p) => benchSpot({ id: p.user_id, name: p.name, photo: p.avatar_url, crown: p.crown, tag: p.number != null ? String(p.number).padStart(2, '0') : null }))}>
            <div className={`bench ${shapeOf(sport.shape)}${over === 'banco' ? ' over' : ''}`} data-drop="banco">
              {bench.length === 0 && <span className="muted">Todo o elenco está escalado. Arraste alguém para cá para mandar para o banco.</span>}
              {bench.map((p) => {
                const lifting = p.user_id === drag?.id;
                const cls = ['spot', 'dnd', p.user_id === selected ? 'sel' : '', lifting ? 'lifting' : '', savingIds.includes(p.user_id) ? 'saving' : '']
                  .filter(Boolean)
                  .join(' ');
                return (
                  <button
                    key={p.user_id}
                    type="button"
                    className={cls}
                    aria-pressed={p.user_id === selected}
                    aria-label={`${p.name}${p.crown ? `, ${CROWN_LABEL}` : ''}, no banco de reservas`}
                    disabled={isPending}
                    onClick={() => toggle(p.user_id)}
                    {...sourceProps(p.user_id, null)}
                  >
                    <span className="dot face">
                      <Avatar src={p.avatar_url} name={p.name} className="" />
                      {p.crown && <Crown kind="partida" />}
                      {p.number != null && <span className="no num">{String(p.number).padStart(2, '0')}</span>}
                    </span>
                    <span className="name">{firstName(p.name)}</span>
                  </button>
                );
              })}
            </div>
              </Pitch3D>
          </div>
          </div>
          </div>
        )}
        <p className="muted" aria-live="polite">{hint()}</p>
      </section>

      <section className="section" {...boardProps}>
        <div ref={rosterHeadRef} tabIndex={-1}>{rosterHead}</div>
        <RosterPanel
          players={shown}
          meId={meId}
          selectedId={selected}
          onSelect={toggle}
          disabled={isPending || editing}
          presence={presence}
          pay={pay}
          grip={{ sourceProps, liftingId: drag?.id ?? null, disabled: isPending || editing }}
        />
      </section>
      </div>

      {sel && (
        <dialog ref={dialogRef} className="media-dialog" aria-label={`Escalar ${sel.name}`} onClose={() => closeRef.current()}>
        <div className="picker picker-in">
          <div className="row between" style={{ flexWrap: 'nowrap' }}>
            <div className="row">
              {sel.crown ? (
                <Crowned src={sel.avatar_url} name={sel.name} kind="partida" label={CROWN_LABEL} />
              ) : (
                <Avatar src={sel.avatar_url} name={sel.name} decorative club={sel.club} />
              )}
              <div className="stack-xs">
                <span className="label accent">Escalando</span>
                <h2 ref={titleRef} tabIndex={-1}>{sel.name}</h2>
              </div>
            </div>
            <button type="button" className="btn btn-sm" onClick={close}>Fechar</button>
          </div>

          <p className="muted">{nowLine(sel)}</p>
          {alsoPlays(sel.extra) && <p className="muted">{alsoPlays(sel.extra)}</p>}

          <p role="status" aria-live="polite">
            {isPending ? 'Salvando…' : ''}
          </p>

          <div className="picker-body">
            <div className="stack-xs">
              <span className="label muted">Destino</span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--gs)' }}>
                {(twoTeams ? [1, 2] : [1]).flatMap((side) => sport.slots.map((n) => n + (side === 2 ? SIDE_STEP : 0))).map((v) => {
                  const n = v;
                  const base = decSlot(v);
                  const occupant = players.find((p) => p.slot === n);
                  const role = sport.suggest[base.slot] ?? null;
                  return (
                    <button
                      key={n}
                      type="button"
                      className="btn dest"
                      aria-pressed={sel.slot === n}
                      aria-label={destLabel(players, sel, n, role)}
                      aria-disabled={isPending || undefined}
                      onClick={() => move(n)}
                    >
                      <span>{`${twoTeams ? (base.side === 2 ? 'B ' : 'A ') : ''}${role ? `${base.slot} · ${role}` : base.slot}`}</span>
                      <span className="label">{occupant ? firstName(occupant.name) : 'vago'}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="btn dest"
                  aria-pressed={sel.slot === null}
                  aria-label={destLabel(players, sel, null, null)}
                  aria-disabled={isPending || undefined}
                  onClick={() => move(null)}
                >
                  <span>Banco</span>
                  <span className="label">{benchLabel(players, sel.user_id)}</span>
                </button>
              </div>
            </div>

            {presence && (
              <div className="stack-xs">
                <span className="label muted">Presença no jogo</span>
                <p className="muted">{theirSituation(presence.answers.get(sel.user_id) ?? null, presence.game.goal_spots > 0)}</p>
                <div className="rsvp" role="group" aria-label={`Marcar presença de ${sel.name}`}>
                  {presenceMarks(presence.game, presence.answers.get(sel.user_id) ?? null).map(({ next, label, note }) => (
                    <button
                      key={label}
                      type="button"
                      className="btn dest"
                      aria-label={note && `${label}, ${note}`}
                      aria-pressed={next === null ? undefined : presence.answers.get(sel.user_id)?.answer === next}
                      aria-disabled={presence.pending || undefined}
                      onClick={() => presence.mark(sel, next)}
                    >
                      <span>{label}</span>
                      {note && <span className="label num">{note}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Só as posições ativas do esporte, na ordem dele. Posição desativada não pressiona nada; "Agora" ainda a mostra. */}
            <PositionsEditor
              positions={sport.positions}
              main={sel.position}
              extra={sel.extra ?? []}
              pending={isPending}
              onPick={changePositions}
            />

            <form
              noValidate
              key={sel.user_id}
              className="stack-xs"
              onSubmit={submitNumber}
            >
              <label className="field">
                <span className="label muted">Número da camisa</span>
                <div className="row">
                  <input
                    className="input short"
                    name="number"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={2}
                    autoComplete="off"
                    defaultValue={sel.number ?? ''}
                    placeholder="--"
                    readOnly={isPending}
                  />
                  <button type="submit" className="btn btn-sm btn-accent" aria-disabled={isPending || undefined}>
                    {isPending ? 'Salvando…' : 'Salvar número'}
                  </button>
                </div>
              </label>
              <p className="muted">De 1 a 99, sem repetir no time. Deixe vazio para tirar o número.</p>
            </form>
          </div>

          {/* Ficha (D-05): depois dos controles de escalação; a ação destrutiva continua por último. */}
          {sheets[sel.user_id] && (
            <div className="stack" style={{ borderTop: '1px solid var(--outline-variant)', paddingTop: 'var(--gm)' }}>
              <span className="label muted">Ficha</span>
              <PlayerSheet
                teamId={teamId}
                teamName={teamName}
                userId={sel.user_id}
                name={sel.name}
                meId={meId}
                data={sheets[sel.user_id]}
                links={
                  who === 'admin' ? (
                    <div className="row">
                      <Link className="btn btn-sm" style={{ minHeight: 44 }} href={`/admin/usuarios/${sel.user_id}`}>
                        Ver usuário
                      </Link>
                      {/* D-07: abre a aba Notas já na pessoa; o dono não tem este link. */}
                      <Link className="btn btn-sm" style={{ minHeight: 44 }} href={`/admin/times/${teamId}?ver=notas&jogador=${sel.user_id}`}>
                        Ver notas
                      </Link>
                    </div>
                  ) : undefined
                }
              />
            </div>
          )}

          {/* [P D-14] Só quem escolhe os administradores (dono ou admin) vê a caixa; nunca com o dono selecionado. */}
          {actions.manager && sel.role !== 'owner' && (
            <div className="stack-xs" style={{ borderTop: '1px solid var(--outline-variant)', paddingTop: 'var(--gm)' }}>
              <label className="check">
                <input
                  key={sel.user_id}
                  type="checkbox"
                  checked={sel.role === 'manager'}
                  aria-disabled={isPending || undefined}
                  onChange={(e) => changeManager(e.target.checked)}
                />
                <span>Administrador do time</span>
              </label>
              <p className="muted">Pode fazer o que o dono faz no dia a dia: escalação, formação, sorteio, jogo, presenças e remover jogadores.</p>
            </div>
          )}

          {/* [P D-05] O dono não sai do elenco; o admin o troca na aba Time. O dono do time não vê texto novo. */}
          {sel.role === 'owner' && who === 'admin' && (
            <div className="stack-xs" style={{ borderTop: '1px solid var(--outline-variant)', paddingTop: 'var(--gm)' }}>
              <p className="muted">O dono não sai do elenco. Passe o time para outra pessoa antes.</p>
              <Link
                className="btn btn-sm"
                style={{ minHeight: 44, alignSelf: 'flex-start' }}
                href={`/admin/times/${teamId}?ver=time#dono`}
              >
                Passar o time
              </Link>
            </div>
          )}

          {/* [P D-14] Quem só administra o time não remove outro administrador: a frase ocupa o lugar do botão. */}
          {removeNote(sel, meId, chooses) && (
            <p className="muted" style={{ borderTop: '1px solid var(--outline-variant)', paddingTop: 'var(--gm)' }}>
              {removeNote(sel, meId, chooses)}
            </p>
          )}

          {canRemove(sel, meId, chooses) && (
            <div style={{ borderTop: '1px solid var(--outline-variant)', paddingTop: 'var(--gm)' }}>
              <ConfirmInline
                key={sel.user_id}
                trigger="Remover do time"
                question={removeQuestion(sel.name)}
                confirmLabel="Remover do time"
                cancelLabel="Manter no time"
                pendingLabel="Removendo…"
                groupLabel={`Confirmar remoção de ${sel.name}`}
                disabled={isPending}
                onConfirm={removeSelected}
              />
            </div>
          )}
        </div>
        </dialog>
      )}

      {/* No body: dentro do campinho o transform e o overflow deslocariam e cortariam o fantasma. */}
      {dragged &&
        createPortal(
          <div ref={ghostRef} className="ghost" aria-hidden="true">
            <span className="dot face">
              <Avatar src={dragged.avatar_url} name={dragged.name} className="" />
            </span>
            <span className="name">{firstName(dragged.name)}</span>
          </div>,
          document.body,
        )}
    </>
  );
}
