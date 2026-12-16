'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { ConfirmInline } from '@/components/ConfirmInline';
import { RatingsOpen } from '@/components/RatingsOpen';
import { OWNER_BLOCKED_HELP, PASS_EMPTY, adminFail, keepOwner, passQuestion, soloOwner } from '@/lib/admin-text';
import { passOwner, renameTeam, setRatingsVisible, type TeamActionResult } from './actions';

const GENERIC = adminFail(undefined, 'time');

/** `blocked`: a conta está bloqueada e não pode receber o time; a opção aparece marcada e desligada. */
export type OwnerCandidate = { id: string; name: string; label: string; blocked: boolean };

/**
 * Aba Time (UI-SPEC §11, §15.4): os cartões "Nome", "Dono" e "Notas abertas no time"; "Apagar time" é o último cartão da página, ao lado.
 * Quem escreve é o banco (admin_rename_team e admin_set_team_owner); aqui só há o formulário e o resultado.
 */
export function TeamTab({
  teamId,
  teamName,
  ownerName,
  ownerBlocked,
  candidates,
  ratingsOpen,
}: {
  teamId: string;
  teamName: string;
  ownerName: string;
  /** [P D-02] O dono está com o acesso bloqueado. */
  ownerBlocked: boolean;
  /** O resto do elenco, em ordem alfabética, já com o texto da opção (nome, posição e número, para separar nomes iguais). */
  candidates: OwnerCandidate[];
  /** D-15: o valor salvo de teams.ratings_visible, lido por admin_team. */
  ratingsOpen: boolean;
}) {
  return (
    <>
      <NameCard teamId={teamId} name={teamName} />
      <OwnerCard teamId={teamId} teamName={teamName} ownerName={ownerName} ownerBlocked={ownerBlocked} candidates={candidates} />
      <RatingsOpen teamId={teamId} open={ratingsOpen} action={setRatingsVisible} variant="admin" />
    </>
  );
}

/**
 * Cartão "Nome" (D-08). Envio manual, como o nome de uma pessoa: um `<form action>` limparia o campo também no erro.
 * Com erro o texto digitado fica e o foco vai para o campo; com sucesso o h1 muda (a página é revalidada).
 */
function NameCard({ teamId, name }: { teamId: string; name: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<TeamActionResult | null>(null);
  const [isPending, startTransition] = useTransition();
  const failed = result !== null && !result.ok;

  return (
    <form
      className="card strong"
      style={{ gap: 'var(--gm)' }}
      onSubmit={(e) => {
        e.preventDefault();
        if (isPending) return;
        const fd = new FormData(e.currentTarget);
        setResult(null);
        startTransition(async () => {
          let r: TeamActionResult;
          try {
            r = await renameTeam(teamId, fd);
          } catch {
            r = { ok: false, msg: GENERIC };
          }
          startTransition(() => {
            setResult(r);
            if (!r.ok) field.current?.focus();
          });
        });
      }}
    >
      <h2 className="label muted">Nome</h2>
      <label className="field">
        <span>Nome do time</span>
        <input
          ref={field}
          className="input"
          name="name"
          required
          minLength={2}
          maxLength={40}
          autoComplete="off"
          defaultValue={name}
          readOnly={isPending}
          aria-invalid={failed || undefined}
          aria-describedby={failed ? 'time-nome-ajuda time-nome-erro' : 'time-nome-ajuda'}
          style={{ minHeight: 44 }}
        />
      </label>
      <p className="muted" id="time-nome-ajuda">
        De 2 a 40 caracteres.
      </p>
      <p className="sr-only" id="time-nome-erro" role="status" aria-live="polite">
        {isPending ? '' : (result?.msg ?? '')}
      </p>
      {!isPending && result && (
        <p className={result.ok ? 'alert ok' : 'alert'} aria-hidden="true">
          {result.msg}
        </p>
      )}
      <button
        type="submit"
        className="btn btn-dark"
        aria-disabled={isPending}
        style={{ minHeight: 44, ...(isPending ? { cursor: 'progress' } : {}) }}
      >
        {isPending ? 'Salvando…' : 'Salvar nome'}
      </button>
    </form>
  );
}

/**
 * Cartão "Dono" [P D-05]. "Passar o time" sem escolha põe o erro no campo; com escolha, a confirmação entra no lugar do
 * botão e o campo fica travado até a resposta. Nada muda antes de o banco responder (só ele troca dono e papel juntos).
 */
function OwnerCard({
  teamId,
  teamName,
  ownerName,
  ownerBlocked,
  candidates,
}: {
  teamId: string;
  teamName: string;
  ownerName: string;
  ownerBlocked: boolean;
  candidates: OwnerCandidate[];
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const select = useRef<HTMLSelectElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [choice, setChoice] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<TeamActionResult | null>(null);
  // Quem pede o foco depois que a confirmação sai da tela: o botão (desistiu ou falhou) ou o título (deu certo).
  const [focusAfter, setFocusAfter] = useState<'button' | 'title' | null>(null);
  const [emptyPick, setEmptyPick] = useState(false);

  useEffect(() => {
    if (focusAfter === 'button') button.current?.focus();
    else if (focusAfter === 'title') title.current?.focus();
    if (focusAfter) setFocusAfter(null);
  }, [focusAfter]);

  const next = candidates.find((c) => c.id === choice);
  const nextName = next?.name ?? '';

  return (
    <section className="card strong" id="dono" style={{ gap: 'var(--gm)', scrollMarginTop: 'var(--section)' }}>
      <h2 ref={title} tabIndex={-1} className="label muted">
        Dono
      </h2>
      <p>
        Hoje: <strong>{ownerName}</strong>.
      </p>
      {ownerBlocked && <p>Esta conta está bloqueada: só o admin cuida deste time.</p>}

      {candidates.length === 0 ? (
        <p className="muted">{soloOwner(ownerName)}</p>
      ) : (
        <>
          <label className="field">
            <span>Novo dono</span>
            <select
              ref={select}
              className="input"
              value={choice}
              disabled={confirming}
              aria-invalid={emptyPick || undefined}
              aria-describedby={emptyPick ? 'dono-ajuda dono-vazio' : 'dono-ajuda'}
              style={{ minHeight: 44 }}
              onChange={(e) => {
                setChoice(e.target.value);
                setEmptyPick(false);
              }}
            >
              <option value="">Escolha o jogador</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id} disabled={c.blocked}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          {emptyPick && (
            <p className="alert" id="dono-vazio" role="alert">
              {PASS_EMPTY}
            </p>
          )}
          <p className="muted" id="dono-ajuda">
            O novo dono cuida da escalação, do jogo e do sorteio. Quem é dono hoje continua no elenco como jogador.
            {candidates.some((c) => c.blocked) && ` ${OWNER_BLOCKED_HELP}`}
          </p>

          <p className="sr-only" role="status" aria-live="polite">
            {result?.msg ?? ''}
          </p>
          {result && (
            <p className={result.ok ? 'alert ok' : 'alert'} aria-hidden="true">
              {result.msg}
            </p>
          )}

          {confirming && next ? (
            <ConfirmInline
              tall
              question={passQuestion(teamName, nextName, ownerName)}
              confirmLabel="Passar o time"
              cancelLabel={keepOwner(ownerName)}
              pendingLabel="Passando…"
              groupLabel={`Confirmar a passagem do ${teamName} para ${nextName}`}
              onConfirm={async () => {
                let r: TeamActionResult;
                try {
                  r = await passOwner(teamId, choice);
                } catch {
                  r = { ok: false, msg: GENERIC };
                }
                // A tela de agora vem do servidor, e a escolha pode já não existir nela.
                setChoice('');
                setResult(r);
                setConfirming(false);
                setFocusAfter(r.ok ? 'title' : 'button');
              }}
              onClose={() => {
                // Desistiu (a falha da action não passa por aqui: ela fecha em onConfirm).
                setConfirming(false);
                setFocusAfter('button');
              }}
            />
          ) : (
            <button
              ref={button}
              type="button"
              className="btn btn-dark"
              style={{ minHeight: 44 }}
              onClick={() => {
                setResult(null);
                if (!next) {
                  setEmptyPick(true);
                  select.current?.focus();
                  return;
                }
                setConfirming(true);
              }}
            >
              Passar o time
            </button>
          )}
        </>
      )}
    </section>
  );
}
