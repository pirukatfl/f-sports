'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { MAX_ACTIVE, adminError, limitMsg, type EntryKind } from '@/lib/sports';
import { addEntry, moveEntry, saveEntry, setEntryActive, type AdminResult } from '../../actions';

export type Entry = { key: string; label: string; short: string | null; active: boolean };

const GENERIC = adminError(undefined);
const EMPTY: Record<EntryKind, string> = {
  posicao: 'Nenhuma posição ainda. Adicione a primeira abaixo, ex.: GOL · Goleiro.',
  habilidade: 'Nenhuma habilidade ainda. Adicione a primeira abaixo, ex.: Passe · PAS.',
};

/**
 * Lista editável das seções 03 (posições) e 04 (habilidades): adicionar, renomear, desativar/reativar.
 * Envio manual (onSubmit + transição): um `<form action>` limparia o que foi digitado também no erro.
 * Os anúncios saem da região sr-only sempre montada; o .alert visível repete o texto com aria-hidden.
 */
export function EntryList({ sport, kind, items }: { sport: string; kind: EntryKind; items: Entry[] }) {
  const [message, setMessage] = useState<AdminResult | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // Qual envio está em andamento ('add', 'edit', 'active'), para o texto pendente certo.
  const [doing, setDoing] = useState<string | null>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  // Chave da linha cujo "Editar" recebe o foco quando a edição fecha.
  const returnTo = useRef<string | null>(null);
  // Botões Subir/Descer por `${key}:up` / `${key}:down`, e a linha que acabou de mudar de lugar.
  const orderButtons = useRef(new Map<string, HTMLButtonElement>());
  const moved = useRef<{ key: string; place: number; dir: -1 | 1 } | null>(null);

  const isPosition = kind === 'posicao';
  const activeCount = items.filter((i) => i.active).length;

  useEffect(() => {
    if (editing) nameRef.current?.focus();
    else if (returnTo.current) {
      editButtons.current.get(returnTo.current)?.focus();
      returnTo.current = null;
    }
  }, [editing]);

  // Depois de mover, o foco fica no mesmo botão da linha (o React move o nó e o navegador tira o foco);
  // se ela chegou ao topo ou ao fim, vai para o outro botão de ordem. Espera a lista chegar na nova ordem.
  useEffect(() => {
    const m = moved.current;
    if (!m) return;
    const i = items.findIndex((it) => it.key === m.key);
    if (i !== m.place) return;
    moved.current = null;
    const which = m.dir === -1 ? (i === 0 ? 'down' : 'up') : i === items.length - 1 ? 'up' : 'down';
    orderButtons.current.get(`${m.key}:${which}`)?.focus();
  }, [items, message]);

  function move(key: string, index: number, dir: -1 | 1) {
    const place = index + dir;
    if (isPending || place < 0 || place >= items.length) return;
    moved.current = null;
    run(
      'move',
      () => moveEntry(sport, kind, key, dir),
      (r) => {
        if (r.ok) moved.current = { key, place, dir };
      },
    );
  }

  function orderRef(id: string) {
    return (el: HTMLButtonElement | null) => {
      if (el) orderButtons.current.set(id, el);
      else orderButtons.current.delete(id);
    };
  }

  function closeEdit() {
    returnTo.current = editing;
    setEditing(null);
  }

  /** Roda uma action na transição e anuncia o resultado; devolve-o para o chamador. */
  function run(what: string, action: () => Promise<AdminResult>, after?: (r: AdminResult) => void) {
    if (isPending) return;
    setMessage(null);
    setDoing(what);
    startTransition(async () => {
      let r: AdminResult;
      try {
        r = await action();
      } catch {
        r = { ok: false, msg: GENERIC };
      }
      startTransition(() => {
        setMessage(r);
        after?.(r);
      });
    });
  }

  const busy = isPending ? 'true' : undefined;

  return (
    <div className="stack">
      <p className="sr-only" role="status" aria-live="polite">
        {isPending ? '' : (message?.msg ?? '')}
      </p>
      {!isPending && message && (
        <p className={message.ok ? 'alert ok' : 'alert'} aria-hidden="true">
          {message.msg}
        </p>
      )}

      {items.length === 0 ? (
        <p className="muted">{EMPTY[kind]}</p>
      ) : (
        <ul className="list">
          {items.map((item, i) => {
            const name = item.label;
            const tag = isPosition ? item.key : item.short;
            if (editing === item.key) {
              return (
                <li key={item.key} className={item.active ? 'entry' : 'entry off'}>
                  <form
                    className="stack"
                    style={{ width: '100%' }}
                    aria-label={`Editar ${name}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape' && !isPending) {
                        e.stopPropagation();
                        closeEdit();
                      }
                    }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget);
                      run(
                        'edit',
                        () => saveEntry(sport, kind, item.key, fd),
                        (r) => r.ok && closeEdit(),
                      );
                    }}
                  >
                    {isPosition && (
                      <div>
                        <span className="tag tag-soft">{item.key}</span>
                      </div>
                    )}
                    <label className="field">
                      <span>Nome</span>
                      <input
                        ref={nameRef}
                        className="input"
                        name="label"
                        minLength={2}
                        maxLength={30}
                        required
                        defaultValue={item.label}
                        readOnly={isPending}
                      />
                    </label>
                    {!isPosition && (
                      <label className="field">
                        <span>Sigla curta (opcional)</span>
                        <input
                          className="input short"
                          name="short"
                          maxLength={4}
                          autoCapitalize="characters"
                          placeholder="PAS"
                          defaultValue={item.short ?? ''}
                          readOnly={isPending}
                        />
                      </label>
                    )}
                    <div className="row">
                      <button type="submit" className="btn btn-sm btn-dark" aria-disabled={busy}>
                        {isPending && doing === 'edit' ? 'Salvando…' : 'Salvar alteração'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        aria-disabled={busy}
                        onClick={() => {
                          if (!isPending) closeEdit();
                        }}
                      >
                        Cancelar edição
                      </button>
                      <span className="grow" />
                      {item.active ? (
                        <button
                          type="button"
                          className="btn btn-sm danger"
                          aria-disabled={busy}
                          aria-label={`Desativar ${name}`}
                          onClick={() =>
                            run(
                              'active',
                              () => setEntryActive(sport, kind, item.key, false),
                              (r) => r.ok && closeEdit(),
                            )
                          }
                        >
                          Desativar
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm"
                          aria-disabled={busy}
                          aria-label={`Reativar ${name}`}
                          onClick={() =>
                            run(
                              'active',
                              () => setEntryActive(sport, kind, item.key, true),
                              (r) => r.ok && closeEdit(),
                            )
                          }
                        >
                          Reativar
                        </button>
                      )}
                    </div>
                  </form>
                </li>
              );
            }
            return (
              <li key={item.key} className={item.active ? 'entry' : 'entry off'}>
                <div className="row" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
                  <span className="num muted">{String(i + 1).padStart(2, '0')}</span>
                  {tag && <span className="tag tag-soft">{tag}</span>}
                  <span style={{ fontWeight: 500, overflowWrap: 'anywhere', minWidth: 0 }}>{name}</span>
                  {!item.active && <span className="tag tag-outline">Desativada</span>}
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <button
                    ref={orderRef(`${item.key}:up`)}
                    type="button"
                    className="btn btn-sm"
                    aria-disabled={i === 0 || isPending ? 'true' : undefined}
                    aria-label={`Subir ${name}`}
                    onClick={() => move(item.key, i, -1)}
                  >
                    Subir
                  </button>
                  <button
                    ref={orderRef(`${item.key}:down`)}
                    type="button"
                    className="btn btn-sm"
                    aria-disabled={i === items.length - 1 || isPending ? 'true' : undefined}
                    aria-label={`Descer ${name}`}
                    onClick={() => move(item.key, i, 1)}
                  >
                    Descer
                  </button>
                  <button
                    ref={(el) => {
                      if (el) editButtons.current.set(item.key, el);
                      else editButtons.current.delete(item.key);
                    }}
                    type="button"
                    className="btn btn-sm"
                    aria-disabled={busy}
                    aria-label={`Editar ${name}`}
                    onClick={() => {
                      if (isPending) return;
                      setMessage(null);
                      setEditing(item.key);
                    }}
                  >
                    Editar
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {activeCount >= MAX_ACTIVE ? (
        <p className="muted">{limitMsg(kind)}</p>
      ) : (
        <form
          className="row"
          style={{ alignItems: 'flex-end' }}
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const fd = new FormData(form);
            run(
              'add',
              () => addEntry(sport, kind, fd),
              (r) => {
                if (!r.ok) return;
                form.reset();
                firstFieldRef.current?.focus();
              },
            );
          }}
        >
          {isPosition ? (
            <>
              <label className="field" style={{ width: 'auto' }}>
                <span>Sigla</span>
                <input
                  ref={firstFieldRef}
                  className="input short"
                  name="key"
                  maxLength={4}
                  autoCapitalize="characters"
                  autoComplete="off"
                  placeholder="ALA"
                  required
                  readOnly={isPending}
                />
              </label>
              <label className="field grow" style={{ flex: '1 1 120px', minWidth: 0 }}>
                <span>Nome</span>
                <input className="input" name="label" minLength={2} maxLength={30} placeholder="Ala" required readOnly={isPending} />
              </label>
            </>
          ) : (
            <>
              <label className="field grow" style={{ flex: '1 1 120px', minWidth: 0 }}>
                <span>Nome</span>
                <input
                  ref={firstFieldRef}
                  className="input"
                  name="label"
                  minLength={2}
                  maxLength={30}
                  placeholder="Passe"
                  required
                  readOnly={isPending}
                />
              </label>
              <label className="field" style={{ width: 'auto' }}>
                <span>Sigla curta (opcional)</span>
                <input
                  className="input short"
                  name="short"
                  maxLength={4}
                  autoCapitalize="characters"
                  autoComplete="off"
                  placeholder="PAS"
                  readOnly={isPending}
                />
              </label>
            </>
          )}
          <button type="submit" className="btn btn-sm btn-dark" style={{ minHeight: 44, flexShrink: 0 }} aria-disabled={busy}>
            {isPending && doing === 'add' ? 'Adicionando…' : isPosition ? 'Adicionar posição' : 'Adicionar habilidade'}
          </button>
        </form>
      )}
    </div>
  );
}
