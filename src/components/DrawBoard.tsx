'use client';

import { useToast } from '@/components/Toaster';
import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { shapeOf } from '@/lib/courts';
import { alsoPlays, firstName, goalBlock } from '@/lib/lineup';
import { useLineupDrag } from './lineup/useLineupDrag';
import {
  DRAW_DONE,
  DRAW_FEW,
  DRAW_MODES,
  DRAW_PRESENCE,
  draw,
  drawDate,
  gamePositions,
  leftText,
  movePick,
  presenceIssue,
  type DrawMode,
  type DrawPick,
  type DrawSaveResult,
  type DrawnWith,
  type SavedDraw,
} from '@/lib/draw';
import { goalkeeperKey } from '@/lib/formation';
import { GOAL_ANSWER, drawHeader, presenceKey, presenceStale, type DrawFrom, type Presence } from '@/lib/game';
import { SOURCE_LABEL, START, fmt } from '@/lib/ratings';
import { teamError } from '@/lib/team';
import type { Player, SportConfig } from '@/lib/types';
import { Avatar } from './Avatar';
import { DrawPitch } from './DrawResult';
import { useDrawOnStage } from './DrawStage';

/**
 * Sorteio na tela, ainda não salvo. `names` guarda quem estava no elenco: quem sai depois some dos dados da página.
 * `from` = o jogo e a lista de confirmados de onde saiu; null quando foi sorteado sem jogo.
 */
type Preview = Omit<SavedDraw, 'createdAt'> & { names: Map<string, string>; from: DrawFrom | null };

/** Jogo aberto ou começado do time: o sorteio parte de quem confirmou (D-07). `href` = onde está a lista dele (sem ele, a lista está na mesma tela). */
export type DrawGame = { id: string; startsAt: string; list: Presence[]; href?: string };

/** Marcas feitas à mão, só onde diferem do começo: quem confirmar (ou entrar no time) depois já começa marcado. */
type Marks = { game: string | undefined; by: ReadonlyMap<string, boolean> };

/** Por que alguém do elenco não começa marcado. */
const absence = (p: Presence | undefined) => (p === undefined ? 'Sem resposta' : p.answer === 'out' ? 'Não vai' : 'Espera');

const plainFieldset = { border: 0, padding: 0, margin: 0, minWidth: 0 };

/**
 * Sorteio do time (D-04, D-05), igual para o dono e para o admin: cada página passa a sua action em `save`.
 * O sorteio roda aqui, no toque do botão (nunca no render nem no servidor), e já é gravado, assim como cada ajuste.
 * Se a gravação falhar, a prévia fica na tela com "Salvar sorteio" para tentar de novo. Vale até o fim do dia do jogo.
 */
export function DrawBoard({
  players,
  sport,
  config,
  saved,
  save,
  emptyNote,
  game,
  classic,
  clear,
}: {
  players: Player[];
  /** O esporte como ele é: diz qual posição é a do goleiro, mesmo com formação própria do time. */
  sport: SportConfig;
  /** O esporte com a formação do time (teamConfig): titulares e sugestões das vagas. */
  config: SportConfig;
  saved: SavedDraw | null;
  /** `drawn` = formação da prévia: o servidor recusa se a do time mudou depois do sorteio. */
  save: (mode: DrawMode, picks: DrawPick[], drawn: DrawnWith) => Promise<DrawSaveResult>;
  /** Aviso acima do painel enquanto não há sorteio. */
  emptyNote?: string;
  /** Ausente sem jogo: todos começam marcados. */
  game?: DrawGame;
  /** Jogo marcado como clássico: as chaves dos dois clubes do clássico do time. O sorteio separa os torcedores. */
  classic?: { a: string; b: string } | null;
  /** Apaga o sorteio salvo e devolve o campinho à escalação do time. Ausente = sem o botão. */
  clear?: () => Promise<{ ok: boolean; msg: string }>;
}) {
  const [mode, setMode] = useState<DrawMode>('equilibrado');
  // Não vai para o servidor nem muda a lista do jogo. Outro jogo (ou nenhum) recomeça as marcas e mantém a prévia.
  const [marks, setMarks] = useState<Marks>({ game: game?.id, by: new Map() });
  // Guarda a formação do momento do sorteio: dados novos da página não redesenham a prévia.
  const [preview, setPreview] = useState<Preview | null>(null);
  // Jogador escolhido com um toque, para mandar a uma vaga ou trocar com outro.
  const [selected, setSelected] = useState<string | null>(null);
  // Jogador com a ficha aberta na lista "Quem vai".
  const [info, setInfo] = useState<string | null>(null);
  const toast = useToast();
  const [isPending, startTransition] = useTransition();
  // Sorteios feitos nesta tela: cada um novo faz o time entrar em campo de novo (fase 6, D-07). Abrir a página = 0.
  const [rounds, setRounds] = useState(0);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const drawRef = useRef<HTMLButtonElement>(null);

  const shown = preview ?? saved;
  // Com um sorteio na tela, o campinho é o dele: a escalação do time se esconde (ver DrawStage).
  useDrawOnStage(shown !== null);
  const roster = [...players].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const answers = new Map(game?.list.map((p) => [p.user_id, p]));
  const byHand: Marks['by'] = marks.game === game?.id ? marks.by : new Map();
  const confirmed = game ? players.filter((p) => answers.get(p.user_id)?.wait === 0).length : 0;
  // Com jogo e gente confirmada, o sorteio começa por quem confirmou; com menos de 2, por todo o elenco.
  const byList = confirmed >= 2;
  const starts = (id: string) => !byList || answers.get(id)?.wait === 0;
  const comes = (id: string) => byHand.get(id) ?? starts(id);
  // A prévia segue na tela, mas não pode ser salva se a lista de confirmados de que saiu já não é a de agora. Marcas à mão
  // não entram: `presenceKey` olha só a lista do jogo.
  const stale = preview !== null && presenceStale(preview.from, game ? { id: game.id, list: game.list } : null);
  const present = players.filter((p) => comes(p.user_id));
  const few = players.length < 2;
  const blocked = isPending || (few && mode !== 'melhores');

  function mark(ids: string[], coming: (id: string) => boolean) {
    const by = new Map(byHand);
    for (const id of ids) {
      if (coming(id) === starts(id)) by.delete(id);
      else by.set(id, coming(id));
    }
    setMarks({ game: game?.id, by });
  }

  // O sorteio salvo só pode ser mexido se a formação do time ainda é a dele: o banco recusaria salvar.
  const editable =
    shown !== null && (preview !== null || (shown.formation === config.formation && shown.goalkeeper === config.goalkeeper));
  /** Os jogadores do sorteio com a vaga como o campinho a vê (Time B = vaga + 100). */
  const placed = (picks: readonly DrawPick[]) =>
    picks.flatMap((k) => {
      const p = players.find((x) => x.user_id === k.user_id);
      return p ? [{ ...p, slot: k.slot === null ? null : k.slot + (k.side === 2 ? 100 : 0), bench: k.bench ?? null }] : [];
    });
  const spotted = placed(shown?.picks ?? []);
  const reserves = spotted.filter((p) => p.slot === null);
  // Um banco para cada time; quem não é banco de ninguém (modo dos melhores, sorteio antigo) fica em "Sem time".
  const benchOf = (b: 1 | 2 | null) => reserves.filter((p) => (p.bench ?? null) === b);
  const chosen = editable ? spotted.find((p) => p.user_id === selected) : undefined;

  function move(userId: string, target: number | null, toBench?: 1 | 2) {
    if (!shown || !editable || isPending) return;
    setSelected(null);
    const picks = movePick(shown.picks, userId, target, toBench);
    if (!picks.some((k) => k.side === 1)) return void toast.warning('O Time A precisa de pelo menos 1 jogador.');
    if (shown.goalkeeper) {
      const why = goalBlock(placed(shown.picks), placed(picks), goalkeeperKey(sport), game?.list ?? null);
      if (why) return void toast.warning(why);
    }
    // Mexer no sorteio salvo parte dele; quem saiu do time fica de fora. A prévia segura a tela enquanto grava.
    salvar(
      preview
        ? { ...preview, picks }
        : {
            mode: shown.mode,
            formation: shown.formation,
            goalkeeper: shown.goalkeeper,
            picks: picks.filter((k) => players.some((p) => p.user_id === k.user_id)),
            names: new Map(players.map((p) => [p.user_id, p.name])),
            from: game ? { id: game.id, key: presenceKey(game.list) } : null,
          },
      false,
    );
  }

  const { drag, over, ghostRef, sourceProps, boardProps } = useLineupDrag({
    disabled: isPending || !editable,
    onStart: () => setSelected(null),
    onDrop: move,
  });
  const dragged = drag && spotted.find((p) => p.user_id === drag.id);

  function pickSpot(target: number) {
    const occupant = spotted.find((p) => p.slot === target);
    if (!chosen) setSelected(occupant?.user_id ?? null);
    else if (chosen.slot === target) setSelected(null);
    else move(chosen.user_id, target);
  }

  function pickReserve(userId: string) {
    if (chosen && chosen.slot !== null) move(userId, chosen.slot);
    else setSelected(chosen?.user_id === userId ? null : userId);
  }

  function sortear() {
    if (blocked) return;
    setSelected(null);
    const issue = presenceIssue(present.length, mode);
    if (issue) return toast.warning(issue);
    // Com jogo, é goleiro quem confirmou no gol, mesmo que o esporte não diga qual é a posição de goleiro.
    const gkKey = goalkeeperKey(sport) ?? (game && sport.goalkeeper ? GOAL_ANSWER : null);
    // Todas as posições de cada um, a principal primeiro; com jogo, as do jogo (gamePositions).
    const positions = game && gamePositions(present, game.list, gkKey);
    // Clássico: quem torce para o primeiro clube joga no Time A, quem torce para o outro, no Time B.
    const fans: Record<string, 1 | 2> = {};
    if (classic && mode !== 'melhores') {
      for (const p of present) {
        const k = p.club?.key;
        if (k === classic.a) fans[p.user_id] = 1;
        else if (k === classic.b) fans[p.user_id] = 2;
      }
    }
    const setup = {
      starters: config.starters,
      gkKey,
      suggest: config.suggest,
      neutral: START,
      ...(Object.keys(fans).length > 0 ? { fans } : {}),
    };
    const people = present.map((p) => {
      const all = positions ? (positions.get(p.user_id) ?? []) : [p.position, ...(p.extra ?? [])].filter((k) => k !== null);
      return { id: p.user_id, score: p.overall, position: all[0] ?? null, extra: all.slice(1) };
    });
    salvar(
      {
        mode,
        formation: config.formation,
        goalkeeper: config.goalkeeper,
        picks: draw(people, mode, setup, Math.random),
        names: new Map(players.map((p) => [p.user_id, p.name])),
        from: game ? { id: game.id, key: presenceKey(game.list) } : null,
      },
      true,
    );
  }

  // Jogo que acaba de virar clássico: já sorteia separando os torcedores (quem não tem time vai aleatório). Abrir a página
  // com o clássico já marcado não sorteia de novo.
  const wasClassic = useRef(!!classic);
  useEffect(() => {
    const now = !!classic;
    if (now && !wasClassic.current && game) sortear();
    wasClassic.current = now;
  }, [classic]);

  function descartar() {
    if (isPending) return;
    setSelected(null);
    setPreview(null);
    // O botão "Descartar" some: sem isto o foco cairia no body.
    drawRef.current?.focus();
  }

  /** Grava o sorteio na hora. `fresh` = acabou de ser sorteado (o aviso muda). */
  function salvar(next: Preview, fresh: boolean) {
    if (isPending) return;
    if (fresh) setRounds((n) => n + 1);
    const preview = next;
    setPreview(preview);
    startTransition(async () => {
      let r: DrawSaveResult;
      try {
        r = await save(preview.mode, preview.picks, {
          formation: preview.formation,
          goalkeeper: preview.goalkeeper,
          game: preview.from,
        });
      } catch {
        r = { ok: false, msg: teamError(undefined, 'dono', 'sorteio') }; // rede ou 5xx: texto genérico
      }
      const gone = r.left?.map((id) => preview.names.get(id)).find((name) => name !== undefined);
      // Na mesma transição da página revalidada: a prévia sai quando o sorteio salvo chega, sem piscar o anterior.
      startTransition(() => {
        if (r.ok) {
          setPreview(null);
          if (fresh) toast.success(DRAW_DONE);
        } else if (gone !== undefined) toast.error(leftText(gone));
        else toast.show(r.msg === DRAW_PRESENCE ? 'warning' : 'error', r.msg);
      });
      if (r.ok && fresh) titleRef.current?.focus();
    });
  }

  function tentarDeNovo() {
    if (!preview || isPending || stale) return;
    salvar(preview, false);
  }


  /** Banco de reservas de um time (ou o das reservas soltas): cada um é um alvo de arraste. */
  const benchBox = (title: string, list: typeof reserves, drop: 'banco' | 'bancoA' | 'bancoB', empty: string) => (
    <div className="stack-xs" key={drop}>
      <span className="label muted num">{`${title} · ${list.length}`}</span>
      <div className={`bench ${shapeOf(sport.shape)}${over === drop ? ' over' : ''}`} data-drop={drop}>
        {list.length === 0 && empty && <span className="muted">{empty}</span>}
        {list.map((p) => {
          const cls = ['spot', 'dnd', p.user_id === chosen?.user_id ? 'sel' : '', p.user_id === drag?.id ? 'lifting' : '']
            .filter(Boolean)
            .join(' ');
          return (
            <button
              key={p.user_id}
              type="button"
              className={cls}
              aria-pressed={p.user_id === chosen?.user_id}
              aria-label={`${p.name}, ${title.toLowerCase()}`}
              disabled={isPending}
              onClick={() => pickReserve(p.user_id)}
              {...sourceProps(p.user_id, null)}
            >
              <span className="dot face">
                <Avatar src={p.avatar_url} name={p.name} className="" />
                <span className="no num">{fmt(p.overall)}</span>
              </span>
              <span className="name">{firstName(p.name)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      {/* Telas largas: as opções do sorteio à esquerda e o campinho com os jogadores à direita (CSS .draw-split). */}
      <div className="draw-split">
      {shown && (
        <div className="draw-stage" {...boardProps}>
        <DrawPitch
          enter={rounds}
          picks={shown?.picks ?? []}
          mode={shown?.mode ?? 'equilibrado'}
          formation={shown?.formation ?? config.formation}
          goalkeeper={shown?.goalkeeper ?? config.goalkeeper}
          shape={sport.shape}
          players={players}
          edit={
            editable
              ? { selectedId: chosen?.user_id ?? null, onPick: pickSpot, dnd: { sourceProps, draggingId: drag?.id ?? null, over, savingIds: [] } }
              : undefined
          }
          status={
            preview ? (
              <span className="tag tag-outline">{isPending ? 'Salvando…' : 'Não salvo'}</span>
            ) : (
              saved && <span className="tag tag-soft num">Salvo em {drawDate(saved.createdAt)}</span>
            )
          }
        >
        {editable && (
          <div className="stack">
            {shown.mode === 'melhores' ? (
              benchBox('Reservas', benchOf(null), 'banco', 'Arraste alguém para cá para tirar do time.')
            ) : (
              <>
                {benchBox('Banco do Time A', benchOf(1), 'bancoA', 'Arraste alguém para cá.')}
                {benchBox('Banco do Time B', benchOf(2), 'bancoB', 'Arraste alguém para cá.')}
                {benchOf(null).length > 0 && benchBox('Sem time', benchOf(null), 'banco', '')}
              </>
            )}
            <p className="muted" aria-live="polite">
              {chosen
                ? `${firstName(chosen.name)}: toque na vaga de destino ou em outro jogador para trocar.`
                : 'Arraste, ou toque num jogador e depois na vaga, para ajustar os times.'}
            </p>
            {chosen && chosen.slot !== null && (
              <div className="row">
                {shown.mode === 'melhores' ? (
                  <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} onClick={() => move(chosen.user_id, null)}>
                    Mandar para as reservas
                  </button>
                ) : (
                  <>
                    <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} onClick={() => move(chosen.user_id, null, 1)}>
                      Banco do Time A
                    </button>
                    <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} onClick={() => move(chosen.user_id, null, 2)}>
                      Banco do Time B
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
        {!editable && <p className="muted">A formação do time mudou. Sorteie de novo para ajustar os jogadores.</p>}
        {clear && saved && !preview && (
          <button
            type="button"
            className="btn btn-sm"
            style={{ minHeight: 44, alignSelf: 'flex-start' }}
            aria-disabled={isPending || undefined}
            onClick={() => {
              if (isPending) return;
              startTransition(async () => {
                const r = await clear();
                if (!r.ok) toast.error(r.msg);
              });
            }}
          >
            Voltar à escalação do time
          </button>
        )}
        </DrawPitch>
        </div>
      )}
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

      <section className="section draw-options">
        {!shown && emptyNote && <p className="muted">{emptyNote}</p>}
        {!shown && <p className="muted">Escolha o modo e toque em Sortear.</p>}
        <h2 className="label accent" tabIndex={-1} ref={titleRef}>Como sortear</h2>
        {game && (
          <div className="row between" style={{ flexWrap: 'nowrap' }}>
            <p className="num">{drawHeader(game.startsAt, confirmed)}</p>
            {game.href && <Link href={game.href} className="btn btn-sm" style={{ minHeight: 44, flex: 'none' }}>Ver jogo</Link>}
          </div>
        )}

        <fieldset style={plainFieldset}>
          <legend className="label muted">Modo</legend>
          {DRAW_MODES.map((m) => (
            <label key={m.key} className="check" style={{ display: 'flex', alignItems: 'flex-start', paddingBlock: 'var(--gs)' }}>
              <input
                type="radio"
                name="modo"
                style={{ flex: 'none' }}
                checked={mode === m.key}
                onChange={() => setMode(m.key)}
              />
              <span className="stack-xs">
                <span style={{ fontWeight: 500 }}>{m.name}</span>
                <span className="muted">{m.help(config.starters, config.goalkeeper)}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {/* A lista do elenco com um "vai / não vai" por jogador. Tocar no nome mostra posição, número e nota. As marcas valem só para este sorteio. */}
        <div className="stack" style={{ gap: 'var(--gs)' }}>
          <span className="label muted num">{`Quem vai · ${present.length} de ${players.length}`}</span>
          <p className="muted">
            {byList
              ? 'Começa com quem confirmou. Mudar aqui vale só para este sorteio, não muda a lista do jogo.'
              : 'Desmarque quem não vem hoje.'}{' '}
            Sem nota conta como {START}. Toque no nome para ver a posição.
          </p>
          <div className="row">
            <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} onClick={() => mark(players.map((p) => p.user_id), starts)}>
              {byList ? 'Só os confirmados' : 'Marcar todos'}
            </button>
            <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} onClick={() => mark(players.map((p) => p.user_id), () => false)}>
              Desmarcar todos
            </button>
          </div>
          <ul className="list" aria-label="Quem vai jogar">
            {roster.map((p) => {
              const open = info === p.user_id;
              const main = config.positions.find((k) => k.key === p.position)?.label ?? p.position;
              return (
                <li key={p.user_id}>
                  <div className="item" style={{ justifyContent: 'flex-start' }}>
                    <input
                      type="checkbox"
                      style={{ flex: 'none', width: 24, height: 24 }}
                      aria-label={`${p.name} vai jogar`}
                      checked={comes(p.user_id)}
                      onChange={(e) => mark([p.user_id], () => e.target.checked)}
                    />
                    <button
                      type="button"
                      className="row grow"
                      style={{ minWidth: 0, minHeight: 44, flexWrap: 'nowrap', textAlign: 'left' }}
                      aria-expanded={open}
                      onClick={() => setInfo(open ? null : p.user_id)}
                    >
                      <Avatar src={p.avatar_url} name={p.name} size="sm" club={p.club} />
                      <span className="grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{p.name}</span>
                      {p.position && <span className="tag tag-soft">{p.position}</span>}
                      {!starts(p.user_id) && <span className="tag tag-outline">{absence(answers.get(p.user_id))}</span>}
                      <span className="num">{fmt(p.overall)}</span>
                    </button>
                  </div>
                  {open && (
                    <div className="item stack-xs" style={{ alignItems: 'flex-start', background: 'var(--surface-low)' }}>
                      <span>{main ? `Posição: ${main}.` : 'Sem posição principal.'}</span>
                      {alsoPlays(p.extra) && <span className="muted">{alsoPlays(p.extra)}</span>}
                      {p.number != null && <span className="muted">{`Camisa ${p.number}.`}</span>}
                      <span className="muted">{`Nota ${fmt(p.overall)}${p.source ? ` · ${SOURCE_LABEL[p.source]}` : ''}.`}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        {few && <p className="muted" id="sorteio-pouca-gente">{DRAW_FEW}</p>}
        {game && !few && !byList && (
          <p className="muted">
            Ainda há menos de 2 confirmados, então o elenco todo entra no sorteio. Desmarque quem não vem em Quem vai.
          </p>
        )}
        {/* Região sempre montada: um role="status" que já nasce com texto costuma não ser lido. */}
        <div role="status" aria-live="polite">
          {stale && <p className="alert warn">{DRAW_PRESENCE}</p>}
        </div>

        {/* Um só botão em acento por estado. Só aria-disabled: `disabled` tiraria o foco do botão. */}
        <div className="row">
          {preview && !isPending && (
            <button
              key="salvar"
              type="button"
              className="btn btn-accent"
              aria-disabled={isPending || stale || undefined}
              // Este botão nasce onde estava "Sortear": o segundo toque de um toque duplo não pode salvar.
              onClick={(e) => e.detail < 2 && tentarDeNovo()}
            >
              Salvar sorteio
            </button>
          )}
          <button
            key="sortear"
            ref={drawRef}
            type="button"
            className={preview && !isPending ? 'btn' : 'btn btn-accent'}
            aria-disabled={blocked || undefined}
            aria-describedby={few ? 'sorteio-pouca-gente' : undefined}
            onClick={sortear}
          >
            {shown ? 'Sortear de novo' : 'Sortear'}
          </button>
          {preview && !isPending && (
            <button key="descartar" type="button" className="btn" aria-disabled={isPending || undefined} onClick={descartar}>
              Descartar
            </button>
          )}
        </div>
        {shown && (
          <p className="muted">
            {preview && !isPending
              ? 'Não deu para salvar. Salvar troca o sorteio que o time vê; a escalação não muda.'
              : 'O time vê este sorteio no bloco Sorteio até o fim do dia do jogo. No dia seguinte ele some e dá para sortear de novo.'}
          </p>
        )}
      </section>
      </div>

    </>
  );
}
