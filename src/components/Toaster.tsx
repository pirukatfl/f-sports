'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { TOAST_LABEL, pushToast, toastDuration, toastUrgent, type Toast, type ToastKind } from '@/lib/toast';

type Api = {
  show: (kind: ToastKind, text: string) => void;
  success: (text: string) => void;
  error: (text: string) => void;
  warning: (text: string) => void;
  info: (text: string) => void;
};

const Context = createContext<Api | null>(null);

export function useToast(): Api {
  const api = useContext(Context);
  if (!api) throw new Error('useToast fora do ToastProvider');
  return api;
}

function Item({ toast, paused, close }: { toast: Toast; paused: boolean; close: (id: number) => void }) {
  const { id, kind, text } = toast;
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => close(id), toastDuration(kind, text));
    return () => clearTimeout(timer);
  }, [paused, id, kind, text, close]);

  return (
    <div className={`toast ${kind}`}>
      <p className="grow" aria-hidden="true">
        <span className="label">{TOAST_LABEL[kind]}</span>
        <br />
        {text}
      </p>
      <button type="button" className="toast-close" aria-label={`Fechar aviso: ${text}`} onClick={() => close(id)}>×</button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const counter = useRef(0);

  // Trocar de página limpa os avisos. Durante o render, e não num efeito: o efeito do Flash da
  // página nova roda antes do efeito do pai e teria o toast apagado.
  const pathname = usePathname();
  const [seen, setSeen] = useState(pathname);
  if (seen !== pathname) {
    setSeen(pathname);
    setList([]);
  }

  const api = useMemo<Api>(() => {
    const show = (kind: ToastKind, text: string) => {
      const id = ++counter.current;
      setList((l) => pushToast(l, { id, kind, text }));
    };
    return {
      show,
      success: (t) => show('success', t),
      error: (t) => show('error', t),
      warning: (t) => show('warning', t),
      info: (t) => show('info', t),
    };
  }, []);

  const close = useMemo(() => (id: number) => setList((l) => l.filter((t) => t.id !== id)), []);

  // Sem avisos na tela não há o que pausar (o botão fechado some sem disparar leave/blur).
  if (!list.length && (hovered || focused)) {
    setHovered(false);
    setFocused(false);
  }

  const region = (urgent: boolean) =>
    list.filter((t) => toastUrgent(t.kind) === urgent).map((t) => <p key={t.id}>{TOAST_LABEL[t.kind]}: {t.text}</p>);

  return (
    <Context.Provider value={api}>
      {children}
      <div className="sr-only" role="status" aria-live="polite">{region(false)}</div>
      <div className="sr-only" role="alert">{region(true)}</div>
      <div
        className="toasts"
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}
      >
        {[...list].reverse().map((t) => <Item key={t.id} toast={t} paused={hovered || focused} close={close} />)}
      </div>
    </Context.Provider>
  );
}
