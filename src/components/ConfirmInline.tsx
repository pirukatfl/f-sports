'use client';

import { useEffect, useRef, useState } from 'react';

type Props = {
  trigger: string;
  question: string;
  confirmLabel: string;
  cancelLabel: string;
  pendingLabel: string;
  groupLabel: string;
  /** Retorna uma mensagem de erro, ou nada quando o chamador navega/desmonta o componente. */
  onConfirm: () => Promise<string | null | void>;
  disabled?: boolean;
  /** Classe do botão que abre a confirmação (padrão: 'btn btn-sm danger'). */
  triggerClassName?: string;
};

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
}: Props) {
  const [open, setOpen] = useState(false);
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

  function close() {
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
      setError(message);
      close();
    }
    // null/undefined: o chamador navega; fica em "pendingLabel" até a página trocar.
  }

  if (!open) {
    return (
      <>
        <button
          ref={triggerRef}
          type="button"
          className={triggerClassName}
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
        <button type="button" className="btn btn-sm danger" disabled={busy} onClick={confirm}>
          {busy ? pendingLabel : confirmLabel}
        </button>
        <button ref={cancelRef} type="button" className="btn btn-sm" disabled={busy} onClick={close}>
          {cancelLabel}
        </button>
      </div>
    </div>
  );
}
