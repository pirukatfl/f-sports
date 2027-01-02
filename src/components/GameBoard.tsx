'use client';

import { useToast } from '@/components/Toaster';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { shapeOf } from '@/lib/courts';
import {
  GAME_STARTED,
  buttonNote,
  cancelQuestion,
  startedNote,
  stopQuestion,
  cancelledText,
  closeQuestion,
  confirmedText,
  fillRatio,
  fillText,
  fullNotice,
  fullTag,
  heldNote,
  priorityNotice,
  gameBlocks,
  gameError,
  gameSpots,
  gameTitle,
  goneText,
  lastGameNote,
  leaveNote,
  mySituation,
  myStatus,
  cheerText,
  placesTotal,
  presenceMarks,
  savedText,
  skippedNote,
  weeklyTag,
  theirSituation,
  theirStatus,
  type Answer,
  type GameForm as GameValues,
  type GameResult,
  mapsUrl,
  type GameSummary,
  type Presence,
  type PresenceResult,
} from '@/lib/game';
import { isGuestKey } from '@/lib/guests';
import { alsoPlays } from '@/lib/lineup';
import { fmt } from '@/lib/ratings';
import type { Player, SportConfig } from '@/lib/types';
import { AnswerMark } from './AnswerMark';
import { Pitch3D, benchSpot } from '@/components/Pitch3D';
import { Avatar } from './Avatar';
import { ConfirmInline } from './ConfirmInline';
import { GameForm } from './GameForm';
import { PresenceButtons } from './PresenceButtons';

type Mark = (gameId: string, userId: string, answer: Answer | null) => Promise<PresenceResult>;

/** O que o dono e o admin podem fazer. Ausente para o membro: nada disto vai para o HTML dele. */
type Manage = {
  places: string[];
  /** O último jogo foi cancelado: a lista dele não existe mais, então não há contagem a mostrar. */
  cancelled: boolean;
  save: (gameId: string | null, form: GameValues) => Promise<GameResult>;
  end: (gameId: string, how: 'cancelar' | 'encerrar' | 'parar') => Promise<GameResult>;
  mark: Mark;
};

/**
 * A aba Jogo inteira (D-02 a D-06), igual para jogador, dono e admin: cada página passa as suas actions.
 * Fase, vagas e ordem da fila vêm prontas do banco; aqui nada compara datas com o relógio.
 */
export function GameBoard({
  game,
  list,
  players,
  sport,
  now,
  meId,
  answer,
  manage,
  top,
  positions = [],
  aside,
  hideList,
  heading: Heading = 'h2',
  submitClassName = 'btn btn-accent btn-block',
}: {
  game: GameSummary | null;
  list: Presence[];
  players: Player[];
  /** Esporte já com a formação do time (teamConfig). */
  sport: Pick<SportConfig, 'starters' | 'goalkeeper' | 'formation' | 'shape'>;
  /** localValue(new Date()) do servidor. */
  now: string;
  /** Quem está olhando e a action da própria resposta; ausentes no painel do admin. */
  meId?: string;
  answer?: Mark;
  manage?: Manage;
  /** Entra no começo do bloco "Próximo jogo" (a caixa do clássico). */
  top?: React.ReactNode;
  /** Posições do esporte, para a ficha mostrar o nome por extenso; sem elas, a sigla. */
  positions?: { key: string; label: string }[];
  /** Bloco ao lado de "Quem vai" (a presença nos últimos jogos); sem jogo aberto, aparece sozinho. */
  aside?: React.ReactNode;
  /** A lista "Quem vai" sai: quem a mostra é o elenco da página (RosterPanel com presença). O aside fica sozinho. */
  hideList?: boolean;
  heading?: 'h2' | 'h3';
  submitClassName?: string;
}) {
  const toast = useToast();
  // Só o "Salvando…": o resultado é toast.
  const [status, setStatus] = useState('');
  // Estado, e não ref: definido na transição da página revalidada, o efeito só roda com a tela nova no lugar.
  const [focus, setFocus] = useState<{ to: 'topo' | 'perdido' | 'editar' } | { row: string } | null>(null);
  // Jogo em edição e jogador com o painel aberto, por id: a atualização da página não fecha nenhum dos dois.
  // O painel guarda também o jogo: quando ele acaba ou outro abre, a escolha deixa de valer, e não volta no jogo seguinte.
  const [editing, setEditing] = useState<string | null>(null);
  const [pick, setPick] = useState<{ game: string; user: string } | null>(null);
  // Ficha aberta de quem não administra (quem administra a vê no painel de presença).
  const [look, setLook] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const id = useId();
  const headRef = useRef<HTMLHeadingElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLHeadingElement>(null);
  const panelRef = useRef<HTMLHeadingElement>(null);
  const gameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focus) return;
    // A linha do jogador, no bloco em que ela estiver agora; se ele saiu do time, o título das listas.
    if ('row' in focus) return (document.getElementById(`${id}-${focus.row}`) ?? listRef.current)?.focus();
    if (focus.to === 'editar') return editRef.current?.focus();
    // 'perdido': só se o botão com o foco saiu da tela com a atualização.
    if (focus.to === 'perdido' && document.activeElement !== document.body) return;
    headRef.current?.focus();
  }, [focus, id]);

  const live = game && (game.phase === 'open' || game.phase === 'started') ? game : null;
  const selected = pick && live && pick.game === live.game_id ? pick.user : null;
  const setSelected = (user: string | null) => setPick(user !== null && live ? { game: live.game_id, user } : null);
  // Derivado a cada render: quem saiu do time, ou um jogo que acabou ou mudou, fecha o painel.
  const sel = live && manage ? players.find((p) => p.user_id === selected) : undefined;
  const person = (sel && list.find((p) => p.user_id === sel.user_id)) ?? null;
  const open = sel !== undefined;

  // Ao abrir (ou trocar) o painel, o foco vai para o nome e a linha tocada sobe, se o painel a cobriu.
  useEffect(() => {
    const panel = panelRef.current;
    if (!selected || !panel) return;
    panel.focus();
    const row = document.getElementById(`${id}-${selected}`)?.getBoundingClientRect().bottom ?? 0;
    const top = panel.closest('.picker')?.getBoundingClientRect().top ?? row;
    if (row > top) window.scrollBy(0, row - top);
  }, [selected, id]);
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      // No alto da aba, Esc é da edição ou da confirmação.
      if (e.key === 'Escape' && !(e.target instanceof Node && gameRef.current?.contains(e.target))) closePanel();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const names = new Map(players.map((p) => [p.user_id, p.name]));
  const going = players.filter((p) => list.some((x) => x.user_id === p.user_id && x.wait === 0 && x.answer !== 'out'));
  const answerOf = new Map(list.map((p) => [p.user_id, p.answer]));
  function refused(msg: string) {
    setStatus('');
    toast.error(msg);
    setFocus({ to: 'perdido' });
  }

  function answered(r: PresenceResult, next: Answer, seen: GameSummary) {
    if (!r.ok) return refused(r.msg);
    setStatus('');
    toast.success(myStatus(seen, next, r.wait, r.promoted.flatMap((up) => names.get(up) ?? [])) + cheerText(seen, next, r.wait));
    setFocus({ to: 'perdido' });
  }

  function closePanel() {
    if (selected === null) return;
    setSelected(null);
    setFocus({ row: selected });
  }

  function openPanel(userId: string) {
    if (userId === selected) return closePanel();
    setStatus('');
    setSelected(userId);
  }

  /** O dono marca por alguém (D-03): um toque salva e fecha o painel; com erro, ele fica aberto. */
  function markFor(who: { user_id: string; name: string }, current: Answer | null, next: Answer | null) {
    if (!manage || !live || isPending || current === next) return;
    const { user_id, name } = who;
    const goalkeeper = live.goal_spots > 0;
    setStatus('Salvando…');
    startTransition(async () => {
      let r: PresenceResult;
      try {
        r = await manage.mark(live.game_id, user_id, next);
      } catch {
        r = { ok: false, msg: gameError(undefined, 'dono', 'presenca') }; // rede ou 5xx: texto genérico
      }
      // Na mesma transição da página revalidada: o foco encontra a linha já no bloco novo.
      startTransition(() => {
        if (!r.ok && !r.gone) return refused(r.msg);
        setSelected(null);
        setFocus({ row: user_id });
        setStatus('');
        if (r.ok) return toast.success(theirStatus(name, next, r.wait, r.promoted.flatMap((up) => names.get(up) ?? []), goalkeeper));
        toast.warning(goneText(name));
      });
    });
  }

  function markSelected(next: Answer | null) {
    if (sel) markFor(sel, person?.answer ?? null, next);
  }

  function edit(gameId: string) {
    setStatus('');
    setSelected(null);
    setEditing(gameId);
    setFocus({ to: 'topo' });
  }

  function stopEditing(text?: string) {
    setStatus('');
    if (text) toast.success(text);
    setEditing(null);
    setFocus({ to: 'editar' });
  }

  /** Cancela ou encerra. Com erro devolve '': a pergunta fecha e o aviso fica no quadro, que continua na tela. */
  function finish(gameId: string, how: 'cancelar' | 'encerrar' | 'parar'): Promise<string | void> {
    if (!manage) return Promise.resolve('');
    setStatus('');
    setSelected(null);
    return new Promise((resolve) => {
      startTransition(async () => {
        let r: GameResult;
        try {
          r = await manage.end(gameId, how);
        } catch {
          r = { ok: false, msg: gameError(undefined, 'dono', 'jogo') };
        }
        startTransition(() => {
          if (!r.ok) return refused(r.msg);
          toast.success(how === 'encerrar' ? 'Jogo encerrado.' : how === 'parar' ? 'Jogo cancelado e repetição encerrada.' : 'Jogo cancelado.');
          setFocus({ to: 'topo' });
        });
        resolve(r.ok ? undefined : '');
      });
    });
  }

  /** Status depois de salvar, com os valores que foram para o banco. */
  function saved(what: 'aberto' | 'atualizado', local: string, reserves: number) {
    const { line, goal } = gameSpots(sport.starters, sport.goalkeeper, reserves);
    return savedText(what, local, line + goal);
  }

  const full = live && fullTag(live);

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {live && manage && editing === live.game_id ? (
        <div ref={gameRef}>
          <GameForm
            key={`editar-${live.game_id}`}
            last={live}
            editing={{ list, names, onCancel: () => stopEditing() }}
            places={manage.places}
            sport={sport}
            now={now}
            save={(form) => manage.save(live.game_id, form)}
            onStart={() => {
              setStatus('');
              setSelected(null);
            }}
            onSaved={({ local, reserves }) => stopEditing(saved('atualizado', local, reserves))}
            onFail={refused}
            heading={Heading}
            titleRef={headRef}
            submitClassName="btn btn-dark"
          />
        </div>
      ) : live ? (
        <section className="section strong" ref={gameRef}>
          {top}
          <div className="row between">
            <span className="label accent">{live.phase === 'open' ? 'Próximo jogo' : 'Jogo de agora'}</span>
            <div className="row">
              {live.weekly && <span className="tag tag-outline">{weeklyTag(live.starts_at)}</span>}
              <span className="tag tag-soft num">{confirmedText(live)}</span>
              {full && <span className="tag tag-dark">{full}</span>}
            </div>
          </div>
          <div className="stack-xs">
            <Heading className="headline-md num" tabIndex={-1} ref={headRef}>{gameTitle(live.starts_at, now)}</Heading>
            <p className="muted" style={{ overflowWrap: 'anywhere' }}>
              <a href={mapsUrl(live)} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline', textUnderlineOffset: 3 }}>
                {live.place}
              </a>
            </p>
            {live.phase === 'started' && <p className="small muted">{startedNote(live.starts_at, live.weekly === true)}</p>}
            {live.weekly && skippedNote(live.starts_at, now) && <p className="small muted">{skippedNote(live.starts_at, now)}</p>}
          </div>
          <p className="num">{placesTotal(sport.starters, sport.goalkeeper, live.reserves)}</p>
          <div className="fillbar" role="progressbar" aria-label={fillText(live)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fillRatio(live) * 100)}>
            <span style={{ transform: `scaleX(${fillRatio(live)})` }} />
          </div>
          <p className="small muted">{fillText(live)}</p>
          {meId && answer && (
            <>
              <div className="stack-xs">
                <p style={{ fontWeight: 500 }}>{mySituation(live)}</p>
                {live.phase === 'started' && <p className="muted">{GAME_STARTED}</p>}
                {live.phase === 'open' && live.my_answer === null && fullNotice(live) && <p className="muted">{fullNotice(live)}</p>}
                {live.held_until && live.my_answer === null && <p className="muted">{priorityNotice(live.held_until)}</p>}
                {live.held_until && list.some((p) => p.user_id === meId && p.held) && (
                  <p className="muted">{heldNote(live.held_until)}</p>
                )}
                {live.phase === 'open' && Boolean(live.my_wait) && (
                  <p className="muted">Se abrir vaga, sua presença é confirmada sozinha.</p>
                )}
              </div>
              {live.phase === 'open' && (
                <PresenceButtons
                  game={live}
                  list={list}
                  names={names}
                  meId={meId}
                  save={(next) => answer(live.game_id, meId, next)}
                  onStart={() => {
                    setStatus('Salvando…');
                    setSelected(null);
                  }}
                  onDone={answered}
                />
              )}
            </>
          )}
          {/* Na página do time, quem vai aparece aqui em fotos; a lista completa é a do elenco (D-14). */}
          {hideList && going.length > 0 && (
            <div className="row between" style={{ flexWrap: 'nowrap' }}>
              <div className="faces" role="img" aria-label={`Confirmados: ${going.map((p) => p.name).join(', ')}`}>
                {going.slice(0, 8).map((p) => (
                  <Avatar key={p.user_id} src={p.avatar_url} name={p.name} />
                ))}
                {going.length > 8 && <span className="label muted num">+{going.length - 8}</span>}
              </div>
              <a className="btn btn-sm" href="#elenco" style={{ minHeight: 44, flex: 'none' }}>Quem vai</a>
            </div>
          )}
          {manage && (
            <div className="row">
              <button ref={editRef} type="button" className="btn btn-sm" style={{ minHeight: 44 }} onClick={() => edit(live.game_id)}>
                Editar jogo
              </button>
              {live.phase === 'open' ? (
                <ConfirmInline
                  key={`cancelar-${live.game_id}`}
                  trigger={live.weekly ? 'Cancelar só esta data' : 'Cancelar jogo'}
                  question={cancelQuestion(live.starts_at, live.weekly === true, now)}
                  confirmLabel="Cancelar jogo"
                  cancelLabel="Manter jogo"
                  pendingLabel="Cancelando…"
                  groupLabel="Confirmar o cancelamento do jogo"
                  tall
                  onConfirm={() => finish(live.game_id, 'cancelar')}
                />
              ) : (
                <ConfirmInline
                  key={`encerrar-${live.game_id}`}
                  trigger="Encerrar jogo"
                  question={closeQuestion(live.starts_at, live.weekly)}
                  confirmLabel="Encerrar jogo"
                  cancelLabel="Manter jogo"
                  pendingLabel="Encerrando…"
                  groupLabel="Confirmar o fim do jogo"
                  tall
                  onConfirm={() => finish(live.game_id, 'encerrar')}
                />
              )}
              {live.phase === 'open' && live.weekly === true && (
                <ConfirmInline
                  key={`parar-${live.game_id}`}
                  trigger="Cancelar e parar de repetir"
                  question={stopQuestion(live.starts_at)}
                  confirmLabel="Cancelar e parar"
                  cancelLabel="Manter jogo"
                  pendingLabel="Cancelando…"
                  groupLabel="Confirmar o cancelamento e o fim da repetição"
                  tall
                  onConfirm={() => finish(live.game_id, 'parar')}
                />
              )}
            </div>
          )}
        </section>
      ) : manage ? (
        <GameForm
          key={`abrir-${game?.game_id}`}
          last={game}
          places={manage.places}
          sport={sport}
          now={now}
          save={(form) => manage.save(null, form)}
          onStart={() => setStatus('')}
          onSaved={({ local, reserves }) => {
            toast.success(saved('aberto', local, reserves));
            setFocus({ to: 'topo' });
          }}
          onFail={(msg) => {
            toast.error(msg);
            setFocus({ to: 'topo' });
          }}
          heading={Heading}
          titleRef={headRef}
          note={
            game?.phase === 'cancelled' ? (
              <p className="num">{cancelledText(game.starts_at)}</p>
            ) : (
              game && !manage.cancelled && (
                <p className="muted num">{lastGameNote(game.starts_at, game.line_in + game.goal_in)}</p>
              )
            )
          }
          submitClassName={submitClassName}
        />
      ) : (
        <section className="section">
          <Heading className="num" style={{ font: 'inherit', fontWeight: 500 }} tabIndex={-1} ref={headRef}>
            {game?.phase === 'cancelled' ? cancelledText(game.starts_at) : 'Nenhum jogo aberto'}
          </Heading>
          <p className="muted">Quando o próximo jogo for aberto, você confirma sua presença aqui.</p>
        </section>
      )}

      {/* Uma região só, sempre montada: "Jogo aberto: …" continua aqui quando o formulário dá lugar ao jogo.
          Com o formulário, aparece acima dele; com o jogo, entre os botões e as listas. */}
      <div role="status" aria-live="polite" style={{ order: live ? undefined : -1 }}>
        {status && <p className="num" style={{ padding: 'var(--gm)' }}>{status}</p>}
      </div>

      {live && !hideList && (
        <div className={aside ? 'quemvai' : undefined}>
        <div className={aside ? 'quemvai-in' : undefined}>
        <section className="section" style={status ? { borderTop: '1px solid var(--outline-variant)' } : undefined}>
          <Heading className="label accent" tabIndex={-1} ref={listRef}>Quem vai</Heading>
          <p className="muted">
            {manage
              ? 'O elenco todo. Marque a caixa de quem vai, ou toque no nome para ver a ficha e escolher gol ou linha.'
              : 'O elenco todo. Toque no nome para ver a posição.'}
          </p>
          {(() => {
            // Titulares: o gol confirmado e os primeiros da linha. O banco tem um círculo para cada outra pessoa do time.
            const blocks = gameBlocks(players, list, live);
            const titulares = new Set([
              ...(blocks.find((x) => x.key === 'goal')?.people ?? []).map((p) => p.user_id),
              ...(blocks.find((x) => x.key === 'line')?.people ?? []).slice(0, Math.max(0, live.line_spots - live.reserves)).map((p) => p.user_id),
            ]);
            const confirmados = new Set(
              list.filter((p) => p.answer !== 'out' && (p.wait ?? 0) === 0).map((p) => p.user_id),
            );
            // Só quem confirmou e não é titular: quem não respondeu ou não vai fica na lista abaixo, nunca no banco.
            const reservas = players.filter((p) => !titulares.has(p.user_id) && confirmados.has(p.user_id));
            if (reservas.length === 0) return null;
            return (
              <div className="stack-xs">
                <span className="label muted num">{`Reservas confirmados · ${reservas.length}`}</span>
                <Pitch3D shape={sport.shape} two={false} bench spots={reservas.map((p) => benchSpot({ id: p.user_id, name: p.name, photo: p.avatar_url, crown: p.crown }))}>
                <div className={`bench ${shapeOf(sport.shape)}`} role="list" aria-label="Reservas confirmados">
                  {reservas.map((p) => (
                    <div
                      key={p.user_id}
                      role="listitem"
                      className="spot"
                      aria-label={`${p.name}, reserva confirmado`}
                    >
                      <span className="dot face">
                        <Avatar src={p.avatar_url} name={p.name} className="" />
                        <AnswerMark answer={answerOf.get(p.user_id)} corner />
                      </span>
                      <span className="name">{p.name.split(' ')[0]}</span>
                    </div>
                  ))}
                </div>
                </Pitch3D>
              </div>
            );
          })()}
          <div className="teams one">
            {gameBlocks(players, list, live).map((block) => (
              <ul key={block.key} className="list" aria-label={block.label} style={{ alignSelf: 'start' }}>
                <li>
                  <div className="item" style={{ background: 'var(--surface-low)' }}>
                    <span className="label num">{block.title}</span>
                  </div>
                </li>
                {block.people.map((p, i) => {
                  const order = block.key !== 'none' && block.key !== 'out';
                  const row = (
                    <>
                      {order && (
                        <span className="num muted" id={`${id}-${p.user_id}-ordem`}>
                          {block.waiting ? `${p.wait}º` : String(i + 1).padStart(2, '0')}
                        </span>
                      )}
                      <Avatar src={p.avatar_url} name={p.name} size="sm" club={p.club} />
                      <AnswerMark answer={answerOf.get(p.user_id)} />
                      <span className="grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                        {p.name}
                        {p.user_id === meId && <span className="muted"> (você)</span>}
                      </span>
                      {p.position && <span className="tag tag-soft">{p.position}</span>}
                    </>
                  );
                  const going = answerOf.get(p.user_id) !== undefined && answerOf.get(p.user_id) !== 'out';
                  // Convidado: sem caixa, ficha ou presença; quem cuida dele é o bloco "Convidados".
                  if (isGuestKey(p.user_id)) {
                    return (
                      <li key={p.user_id}>
                        <div className="item" style={manage ? { paddingLeft: 44 } : undefined}>{row}</div>
                      </li>
                    );
                  }
                  return (
                    <li key={p.user_id} className={p.user_id === sel?.user_id ? 'sel' : undefined}>
                      {manage ? (
                        <div className="row" style={{ flexWrap: 'nowrap', gap: 0 }}>
                          <label className="row" style={{ flex: 'none', minWidth: 44, minHeight: 44, justifyContent: 'center' }}>
                            <input
                              type="checkbox"
                              style={{ width: 24, height: 24 }}
                              aria-label={`${p.name} vai`}
                              checked={going}
                              disabled={isPending}
                              onChange={(e) => markFor(p, answerOf.get(p.user_id) ?? null, e.target.checked ? 'line' : 'out')}
                            />
                          </label>
                          <button
                            type="button"
                            id={`${id}-${p.user_id}`}
                            className="pick item grow"
                            style={{ outlineOffset: -4 }} // por fora, o overflow da lista cortaria o contorno de foco
                            aria-label={`Ficha e presença de ${p.name}`}
                            aria-describedby={order ? `${id}-${p.user_id}-ordem` : undefined}
                            aria-pressed={p.user_id === sel?.user_id}
                            onClick={() => openPanel(p.user_id)}
                          >
                            {row}
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            id={`${id}-${p.user_id}`}
                            className="pick item"
                            style={{ outlineOffset: -4, width: '100%' }}
                            aria-expanded={look === p.user_id}
                            onClick={() => setLook(look === p.user_id ? null : p.user_id)}
                          >
                            {row}
                          </button>
                          {look === p.user_id && <PlayerInfo player={p} positions={positions} />}
                        </>
                      )}
                    </li>
                  );
                })}
                {block.people.length === 0 && (
                  <li>
                    <p className="item muted">Ninguém ainda.</p>
                  </li>
                )}
              </ul>
            ))}
          </div>
        </section>
        {aside}
        </div>
        </div>
      )}
      {(!live || hideList) && aside}

      {live && sel && (
        <section className="picker" role="region" aria-label={`Presença de ${sel.name}`}>
          <div className="row between" style={{ flexWrap: 'nowrap' }}>
            <div className="row" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
              <Avatar src={sel.avatar_url} name={sel.name} club={sel.club} />
              <div className="stack-xs" style={{ minWidth: 0 }}>
                <span className="label accent">Presença</span>
                <Heading ref={panelRef} tabIndex={-1}>{sel.name}</Heading>
              </div>
            </div>
            <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} onClick={closePanel}>Fechar</button>
          </div>

          <PlayerInfo player={sel} positions={positions} plain />
          <div className="stack-xs">
            <p className="muted">{theirSituation(person, live.goal_spots > 0)}</p>
            {leaveNote(list, sel.user_id, names) && <p className="muted">{leaveNote(list, sel.user_id, names)}</p>}
          </div>

          <div className="rsvp" role="group" aria-label={`Marcar presença de ${sel.name}`}>
            {presenceMarks(live, person).map(({ next, label, note }) => (
              <button
                key={label}
                type="button"
                className="btn dest"
                aria-label={note && `${label}, ${note}`}
                aria-pressed={next === null ? undefined : person?.answer === next}
                aria-disabled={isPending || undefined}
                onClick={() => markSelected(next)}
              >
                <span>{label}</span>
                {note && <span className="label num">{note}</span>}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** Ficha curta do jogador: posição, "também joga", camisa e nota. Só leitura. */
function PlayerInfo({ player: p, positions, plain }: { player: Player; positions: { key: string; label: string }[]; plain?: boolean }) {
  const main = positions.find((k) => k.key === p.position)?.label ?? p.position;
  return (
    <div className="stack-xs" style={plain ? undefined : { padding: 'var(--gs) var(--gm)', background: 'var(--surface-low)' }}>
      <span>{main ? `Posição: ${main}.` : 'Sem posição principal.'}</span>
      {alsoPlays(p.extra) && <span className="muted">{alsoPlays(p.extra)}</span>}
      {p.number != null && <span className="muted">{`Camisa ${p.number}.`}</span>}
      <span className="muted">{p.overall == null ? 'Sem nota ainda.' : `Nota ${fmt(p.overall)}.`}</span>
    </div>
  );
}
