// Fila de toques do modo quadra: cada toque é guardado no aparelho antes da rede e só sai quando o banco responde.
// Sem imports de runtime: o armazenamento e o envio chegam de fora (nos testes, falsos).
import type { NightEvent } from './night';

export type Stored = { pending: NightEvent[]; rejected: { event: NightEvent; why: string }[] };
export type Store = Pick<Storage, 'getItem' | 'setItem'>;
export type Sent =
  | { ok: true; done: string[]; rejected: { id: string; why: string }[] }
  | { ok: false; final: boolean };

export const BATCH = 100;
export const queueKey = (game: string) => `fs_noite:${game}`;
/** Espera entre tentativas: 2 s, 4 s, 8 s… até 30 s. */
export const backoff = (tries: number) => Math.min(30_000, 2000 * 2 ** Math.max(0, tries - 1));

const EMPTY: Stored = { pending: [], rejected: [] };

/** `memory` guarda o que o aparelho não conseguiu gravar (armazenamento cheio ou bloqueado). */
export function nightQueue(store: Store | null, game: string) {
  let memory: Stored | null = null;
  const read = (): Stored => {
    if (memory) return memory;
    try {
      const v = JSON.parse(store?.getItem(queueKey(game)) ?? 'null') as Stored | null;
      return v && Array.isArray(v.pending) && Array.isArray(v.rejected) ? v : EMPTY;
    } catch {
      return EMPTY;
    }
  };
  const write = (v: Stored) => {
    try {
      if (!store) throw new Error('sem armazenamento');
      store.setItem(queueKey(game), JSON.stringify(v));
      memory = null;
    } catch {
      memory = v;
    }
  };
  return {
    read,
    /** false = guardado só na memória desta aba: fechar a aba perde o toque, e a tela avisa. */
    saved: () => memory === null,
    push(...events: NightEvent[]) {
      const v = read();
      write({ ...v, pending: [...v.pending, ...events] });
    },
    /** Manda um lote. Relê a fila depois da resposta: toques dados durante o envio (ou em outra aba) ficam. */
    async flush(send: (events: NightEvent[]) => Promise<Sent>): Promise<'empty' | 'sent' | 'retry' | 'stopped'> {
      const batch = read().pending.slice(0, BATCH);
      if (batch.length === 0) return 'empty';
      let res: Sent;
      try {
        res = await send(batch);
      } catch {
        return 'retry';
      }
      if (!res.ok) return res.final ? 'stopped' : 'retry';
      const gone = new Set([...res.done, ...res.rejected.map((r) => r.id)]);
      const why = new Map(res.rejected.map((r) => [r.id, r.why]));
      const v = read();
      write({
        pending: v.pending.filter((e) => !gone.has(e.id)),
        rejected: [...v.rejected, ...batch.filter((e) => why.has(e.id)).map((event) => ({ event, why: why.get(event.id) as string }))],
      });
      return 'sent';
    },
    clearRejected() {
      write({ ...read(), rejected: [] });
    },
  };
}
