'use client';

import { useRef, useTransition } from 'react';
import { useToast } from '@/components/Toaster';
import { DEFAULT_LEVEL, GUEST_LEVELS, guestStanding, type Guest, type GuestResult } from '@/lib/guests';
import { ConfirmInline } from './ConfirmInline';

export type GuestActions = {
  add: (gameId: string, name: string, answer: string, level: number) => Promise<GuestResult>;
  update: (guestId: string, name: string, answer: string, level: number) => Promise<GuestResult>;
  remove: (guestId: string) => Promise<GuestResult>;
};

/**
 * Convidados do jogo (fase 13): o elenco só vê os nomes; quem administra (e o admin) adiciona, dá o nível do sorteio e
 * remove. Vaga ou espera vem do banco.
 */
export function GuestsSection({
  gameId,
  guests,
  names,
  goalkeeper,
  actions,
  note,
}: {
  gameId: string;
  guests: Guest[];
  /** Elenco: user_id -> nome, para o "trazido por". */
  names: Record<string, string>;
  goalkeeper: boolean;
  actions?: GuestActions;
  note?: React.ReactNode;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function run(write: () => Promise<GuestResult>, done?: () => void) {
    start(async () => {
      let r: GuestResult;
      try {
        r = await write();
      } catch {
        r = { ok: false, msg: 'Não foi possível salvar. Verifique a conexão e tente de novo.' };
      }
      if (!r.ok) return void toast.error(r.msg);
      if (r.msg) toast.success(r.msg);
      done?.();
    });
  }

  function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!actions || pending) return;
    const form = new FormData(e.currentTarget);
    run(
      () => actions.add(gameId, String(form.get('name')), String(form.get('answer') ?? 'line'), Number(form.get('level'))),
      () => formRef.current?.reset(),
    );
  }

  return (
    <section className="section" style={{ gap: 'var(--gs)' }} aria-label="Convidados">
      <span className="label accent num">{`Convidados (${guests.length})`}</span>
      {guests.length > 0 && (
        <ul className="list">
          {guests.map((g) => (
            <li key={g.guest_id} className="entry">
              <span className="stack-xs" style={{ minWidth: 0 }}>
                <strong style={{ overflowWrap: 'anywhere' }}>{g.name}</strong>
                <span className="small muted">
                  {guestStanding(g, goalkeeper)}
                  {g.added_by && names[g.added_by] ? ` · trazido por ${names[g.added_by]}` : ''}
                </span>
              </span>
              {actions && (
                <span className="row">
                  <label>
                    <span className="sr-only">{`Nível de ${g.name} no sorteio`}</span>
                    <select
                      className="input"
                      style={{ minHeight: 44 }}
                      value={g.level ?? DEFAULT_LEVEL}
                      disabled={pending}
                      onChange={(e) => {
                        const level = Number(e.target.value);
                        run(() => actions.update(g.guest_id, g.name, g.answer, level));
                      }}
                    >
                      {GUEST_LEVELS.map((l) => (
                        <option key={l.value} value={l.value}>{l.label}</option>
                      ))}
                    </select>
                  </label>
                  <ConfirmInline
                    trigger="Remover"
                    triggerLabel={`Remover ${g.name}`}
                    question={`Tirar ${g.name} deste jogo?`}
                    confirmLabel="Remover"
                    cancelLabel="Manter"
                    pendingLabel="Removendo…"
                    groupLabel="Confirmar a remoção do convidado"
                    tall
                    onConfirm={async () => {
                      const r = await actions.remove(g.guest_id);
                      if (!r.ok) return r.msg;
                      toast.success(r.msg ?? 'Convidado removido.');
                      return null;
                    }}
                  />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {actions && (
        <details>
          <summary className="label-lg" style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
            + Convidado
          </summary>
          <form ref={formRef} onSubmit={add} className="stack" style={{ gap: 'var(--gs)' }}>
            <label className="field">
              <span>Nome</span>
              <input className="input" name="name" required minLength={2} maxLength={40} autoComplete="off" />
            </label>
            {goalkeeper && (
              <label className="field">
                <span>Onde joga</span>
                <select className="input" name="answer" defaultValue="line">
                  <option value="line">Na linha</option>
                  <option value="goal">No gol</option>
                </select>
              </label>
            )}
            <label className="field">
              <span>Nível no sorteio</span>
              <select className="input" name="level" defaultValue={DEFAULT_LEVEL}>
                {GUEST_LEVELS.map((l) => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
            </label>
            <button className="btn btn-dark" style={{ minHeight: 44 }} aria-disabled={pending || undefined}>
              {pending ? 'Salvando…' : 'Adicionar'}
            </button>
          </form>
        </details>
      )}
      {note}
    </section>
  );
}
