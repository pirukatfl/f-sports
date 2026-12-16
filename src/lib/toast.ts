// Regras puras dos toasts (sem imports: os testes leem este arquivo direto pelo node --test).
export type ToastKind = 'success' | 'error' | 'warning' | 'info';
export type Toast = { id: number; kind: ToastKind; text: string };
export type FlashMessage = { kind: ToastKind; text: string };

export const TOAST_LABEL: Record<ToastKind, string> = { success: 'Sucesso', error: 'Erro', warning: 'Atenção', info: 'Aviso' };
export const TOAST_MAX = 3;
const MIN: Record<ToastKind, number> = { success: 5000, info: 6000, warning: 8000, error: 10000 };

/** Texto longo ganha mais tempo; erro é o que mais fica; teto de 20 s. */
export const toastDuration = (kind: ToastKind, text: string): number =>
  Math.min(20000, Math.max(MIN[kind], 80 * text.length));

export const toastUrgent = (kind: ToastKind): boolean => kind === 'error' || kind === 'warning';

/** Repetido (mesmo tipo e texto) sai e volta no fim com id novo, para ser lido de novo. */
export function pushToast(list: Toast[], toast: Toast, max = TOAST_MAX): Toast[] {
  return [...list.filter((t) => t.kind !== toast.kind || t.text !== toast.text), toast].slice(-max);
}

/** Tira parâmetros da query sem reescrever os outros. */
export function stripParams(search: string, keys: readonly string[]): string {
  const rest = search
    .replace(/^\?/, '')
    .split('&')
    .filter((pair) => pair && !keys.includes(new URLSearchParams(pair).keys().next().value ?? ''));
  return rest.length ? `?${rest.join('&')}` : '';
}
