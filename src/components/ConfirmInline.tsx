'use client';

import { useEffect, useRef, useState } from 'react';

type Props = {
  question: string;
  confirmLabel: string;
  cancelLabel: string;
  pendingLabel: string;
  groupLabel: string;
  /** Retorna uma mensagem de erro, ou nada quando o chamador navega/desmonta o componente. */
  onConfirm: () => Promise<string | null | void>;
  /** Botões com 44px de altura. */
  tall?: boolean;
} & (
  | {
      trigger: string;
      disabled?: boolean;
      /** Classe do botão que abre a confirmação (padrão: 'btn btn-sm danger'). */
      triggerClassName?: string;
      /** Nome acessível do gatilho, para botões repetidos na tela ("Bloquear acesso de Ana", não só "Bloquear acesso"). */
      triggerLabel?: string;
      onClose?: undefined;
    }
  | {
      /**
       * Sem gatilho próprio: já nasce aberta. Chamada quando a pessoa desiste (null) ou a ação falha (mensagem);
       * quem usa tira a confirmação da tela, mostra o erro e devolve o foco. No sucesso também é quem usa que a tira.
       */
      onClose: (error: string | null) => void;
      trigger?: undefined;
      disabled?: undefined;
      triggerClassName?: undefined;
      triggerLabel?: undefined;
    }
);

const GENERIC_ERROR = 'Não foi possível concluir. Tente de novo.';

/** Confirmação destrutiva no lugar do botão (sem modal e sem confirm nativo do navegador). */
export function ConfirmInline({
  trigger,
  question,
  confirmLabel,
  cancelLabel,
  pendingLabel,
  groupLabel,
  onConfirm,
  disabled,
  triggerClassName = 'btn btn-sm danger',
  triggerLabel,
  tall,
  onClose,
}: Props) {
  const [open, setOpen] = useState(onClose !== undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  // Quando a confirmação fecha (cancelar, Esc ou erro), o foco volta ao gatilho.
  const returnFocus = useRef(false);

  useEffect(() => {
    if (open) cancelRef.current?.focus();
    else if (returnFocus.current) {
      returnFocus.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  const style = tall ? { minHeight: 44 } : undefined;

  function close(message: string | null = null) {
    if (onClose) return onClose(message);
    if (message !== null) setError(message);
    returnFocus.current = true;
    setOpen(false);
  }

  async function confirm() {
    setBusy(true);
    let message: string | null | void;
    try {
      message = await onConfirm();
    } catch {
      message = GENERIC_ERROR;
    }
    if (typeof message === 'string') {
      setBusy(false);
      close(message);
    }
    // null/undefined: o chamador navega ou tira a confirmação da tela; fica em "pendingLabel" até a página trocar.
  }

  if (!open) {
    return (
      <>
        <button
          ref={triggerRef}
          type="button"
          className={triggerClassName}
          style={style}
          aria-label={triggerLabel}
          disabled={disabled}
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
        >
          {trigger}
        </button>
        {error && <p className="alert" role="alert">{error}</p>}
      </>
    );
  }

  return (
    <div
      role="group"
      aria-label={groupLabel}
      className="stack-xs"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !busy) {
          e.stopPropagation();
          close();
        }
      }}
    >
      <p>{question}</p>
      <div className="row">
        <button type="button" className="btn btn-sm danger" style={style} disabled={busy} onClick={confirm}>
          {busy ? pendingLabel : confirmLabel}
        </button>
        <button ref={cancelRef} type="button" className="btn btn-sm" style={style} disabled={busy} onClick={() => close()}>
          {cancelLabel}
        </button>
      </div>
    </div>
  );
}
