'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ConfirmInline } from '@/components/ConfirmInline';
import { RATINGS_OPEN, ratingsOpenError, ratingsOpenHelp } from '@/lib/ratings';
import type { TeamResult } from '@/lib/team';

/**
 * Cartão "Notas abertas no time" (D-15), o mesmo para o dono (/times/[id]) e para o admin (aba Time do painel); a action
 * chega por props. Abrir pede confirmação, porque as notas já dadas também aparecem; fechar só esconde e grava na hora.
 * Quem decide de verdade é set_team_ratings_visible: aqui há só a caixa, a pergunta e o resultado.
 */
export function RatingsOpen({
  teamId,
  open,
  action,
  variant = 'dono',
}: {
  teamId: string;
  /** O valor salvo (teams.ratings_visible). */
  open: boolean;
  action: (teamId: string, open: boolean) => Promise<TeamResult>;
  /** `dono` = cartão do trilho da página do time; `admin` = cartão da aba Time do painel. */
  variant?: 'dono' | 'admin';
}) {
  const box = useRef<HTMLInputElement>(null);
  const helpId = useId();
  // `saved` acompanha o servidor: se a página chega com outro valor (o admin mexeu), a caixa também muda.
  const [seen, setSeen] = useState(open);
  const [saved, setSaved] = useState(open);
  const [checked, setChecked] = useState(open);
  if (open !== seen) {
    setSeen(open);
    setSaved(open);
    setChecked(open);
  }
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TeamResult | null>(null);
  const [focusBox, setFocusBox] = useState(false);

  // A confirmação some da tela (desistiu, deu certo ou falhou): o foco volta para a caixa, nunca para o body.
  useEffect(() => {
    if (!focusBox) return;
    box.current?.focus();
    setFocusBox(false);
  }, [focusBox]);

  async function save(next: boolean) {
    setBusy(true);
    setResult(null);
    let r: TeamResult;
    try {
      r = await action(teamId, next);
    } catch {
      r = { ok: false, msg: ratingsOpenError(undefined) };
    }
    setBusy(false);
    setResult(r);
    // Erro: a caixa volta para o valor salvo.
    const now = r.ok ? next : saved;
    setSaved(now);
    setChecked(now);
    setConfirming(false);
    setFocusBox(true);
  }

  const Title = variant === 'admin' ? 'h2' : 'span';
  return (
    <div
      className={variant === 'admin' ? 'card strong' : 'card'}
      style={variant === 'admin' ? { gap: 'var(--gm)' } : undefined}
    >
      <Title className="label muted">{RATINGS_OPEN.title}</Title>
      <label className="check" style={{ alignItems: 'flex-start', paddingBlock: 'var(--gs)' }}>
        <input
          ref={box}
          type="checkbox"
          checked={checked}
          aria-disabled={busy || undefined}
          aria-describedby={helpId}
          onChange={(e) => {
            // Salvando: a caixa não muda de novo (aria-disabled não impede o clique, então o clique é ignorado aqui).
            if (busy) return;
            setResult(null);
            if (e.target.checked) {
              // Abrir não grava: a pergunta vem primeiro.
              setChecked(true);
              setConfirming(true);
            } else if (confirming) {
              // Desmarcou com a pergunta na tela: é desistir.
              setChecked(saved);
              setConfirming(false);
            } else {
              setChecked(false);
              void save(false);
            }
          }}
        />
        <span>{RATINGS_OPEN.check}</span>
      </label>
      <p id={helpId} className={variant === 'admin' ? 'muted' : 'small muted'}>
        {ratingsOpenHelp(saved)}
      </p>

      {confirming && (
        <ConfirmInline
          tall
          question={RATINGS_OPEN.question}
          confirmLabel={RATINGS_OPEN.confirm}
          cancelLabel={RATINGS_OPEN.keep}
          pendingLabel={RATINGS_OPEN.pending}
          groupLabel={RATINGS_OPEN.group}
          onConfirm={() => {
            // Resolve sem texto: quem tira a confirmação da tela é `save` (ConfirmInline fica em "Abrindo…" até lá).
            setBusy(true);
            return save(true);
          }}
          onClose={(error) => {
            // Desistiu (null) ou a action rejeitou (texto do ConfirmInline): nada foi gravado, a caixa volta ao salvo.
            setConfirming(false);
            setChecked(saved);
            if (error !== null) setResult({ ok: false, msg: ratingsOpenError(undefined) });
            setFocusBox(true);
          }}
        />
      )}

      {/* Região viva sempre montada; o aviso visível repete o texto (o leitor de tela já o anunciou). */}
      <p className="sr-only" role="status" aria-live="polite">
        {busy ? '' : (result?.msg ?? '')}
      </p>
      {!busy && result && (
        <p className={result.ok ? 'alert ok' : 'alert'} aria-hidden="true">
          {result.msg}
        </p>
      )}
    </div>
  );
}
