'use client';

import { useEffect, useOptimistic, useRef, useState, useTransition } from 'react';
import { buttonNote, gameError, loseQuestion, type Answer, type GameSummary, type Presence, type PresenceResult } from '@/lib/game';
import { ConfirmInline } from './ConfirmInline';

/**
 * Botões de presença de quem está olhando (D-03, D-05). Um toque salva; só pergunta antes quando a pessoa perderia a
 * vaga para outra. Nenhum resultado aparece antes da resposta do banco: só ele sabe se foi vaga ou espera.
 */
export function PresenceButtons({
  game,
  list,
  names,
  meId,
  save,
  onStart,
  onDone,
}: {
  game: GameSummary;
  list: Presence[];
  names: ReadonlyMap<string, string>;
  meId: string;
  save: (answer: Answer) => Promise<PresenceResult>;
  /** No toque, antes do envio: quem usa mostra "Salvando…". */
  onStart?: () => void;
  /** Na transição da página revalidada. Chamada com o `game` do toque: é o que myStatus precisa para dizer que lotou. */
  onDone: (result: PresenceResult, answer: Answer, seen: GameSummary) => void;
}) {
  const [asking, setAsking] = useState<Answer | null>(null);
  const [isPending, startTransition] = useTransition();
  const groupRef = useRef<HTMLDivElement>(null);
  // O botão marca no toque; se a action falhar, o fim da transição devolve a marca de antes. Vaga ou espera, só o banco diz.
  const [pressed, setPressed] = useOptimistic(game.my_answer);
  // Botão que abriu a pergunta: recebe o foco de volta quando ela fecha.
  const opener = useRef<Answer | null>(null);

  const question = asking && loseQuestion(game, list, meId, asking, names);
  // A página atualizada pode tirar o motivo da pergunta (ninguém mais espera): ela fecha e nada é salvo.
  if (asking && !question && !isPending) setAsking(null);
  const open = Boolean(question);
  useEffect(() => {
    if (open || opener.current === null) return;
    groupRef.current?.querySelector<HTMLElement>(`[data-answer="${opener.current}"]`)?.focus();
    opener.current = null;
  }, [open]);

  function send(answer: Answer): Promise<void> {
    onStart?.();
    navigator.vibrate?.(10);
    return new Promise((resolve) => {
      startTransition(async () => {
        setPressed(answer);
        let r: PresenceResult;
        try {
          r = await save(answer);
        } catch {
          r = { ok: false, msg: gameError(undefined, 'jogador', 'presenca') }; // rede ou 5xx: texto genérico
        }
        startTransition(() => {
          setAsking(null);
          onDone(r, answer, game);
        });
        resolve();
      });
    });
  }

  function tap(answer: Answer) {
    if (isPending || answer === game.my_answer) return;
    if (loseQuestion(game, list, meId, answer, names)) {
      opener.current = answer;
      setAsking(answer);
    } else send(answer);
  }

  if (asking && question) {
    return (
      <ConfirmInline
        key={asking}
        question={question.question}
        confirmLabel={question.confirm}
        cancelLabel="Manter minha vaga"
        pendingLabel="Salvando…"
        groupLabel="Confirmar a troca de presença"
        tall
        onConfirm={() => send(asking)}
        onClose={() => setAsking(null)}
      />
    );
  }

  const goalkeeper = game.goal_spots > 0;
  const me = game.my_answer && { answer: game.my_answer, wait: game.my_wait };
  const options: { answer: Answer; label: string; note?: string }[] = [
    { answer: 'line', label: goalkeeper ? 'Vou na linha' : 'Vou', note: buttonNote(game, 'line', me) },
    ...(goalkeeper ? [{ answer: 'goal' as const, label: 'Vou no gol', note: buttonNote(game, 'goal', me) }] : []),
    { answer: 'out', label: 'Não vou' },
  ];

  return (
    <div ref={groupRef} className="rsvp" role="group" aria-label="Sua presença">
      {options.map(({ answer, label, note }) => (
        // Só aria-disabled: `disabled` tiraria o foco do botão tocado.
        <button
          key={answer}
          type="button"
          data-answer={answer}
          className={answer === 'line' && pressed === null ? 'btn btn-accent dest' : 'btn dest'}
          aria-label={note && `${label}, ${note}`}
          aria-pressed={pressed === answer}
          aria-disabled={isPending || undefined}
          onClick={() => tap(answer)}
        >
          <span>{label}</span>
          {note && <span className="label num">{note}</span>}
        </button>
      ))}
    </div>
  );
}
