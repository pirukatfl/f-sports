'use client';

import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { SEARCH_FAILED, SEARCH_MAX, cleanSearch } from '@/lib/admin-text';

/** Resposta da Server Action de busca: o texto já limpo, a página e a lista dela. */
export type Found<L> = { q: string; page: number; list: L };

/**
 * O que a lista recebe. Sem busca, `list` é `initial` e `q` é ''. `page` é a da busca (1 sem busca: quem desenha
 * a lista sem busca já conhece a página, pelo endereço). `action` serve ao formulário das páginas do resultado:
 * campo oculto `q` com o texto já buscado e botão `page` com o número.
 */
export type View<L> = {
  list: L;
  q: string;
  page: number;
  pending: boolean;
  titleRef: RefObject<HTMLHeadingElement | null>;
  action: (form: FormData) => void;
};

type State<L> = { found: Found<L> | null; failed: boolean; focus: 'title' | 'field' | null; status: string };

/**
 * Busca das listas do painel (D-12): o texto digitado só viaja no corpo de um POST (Server Action) e só existe na
 * memória desta tela. Por isso aqui não há router, armazenamento do navegador nem endereço: nada que o guarde.
 * O formulário sempre tem `action` (nunca só onSubmit): antes de o JavaScript carregar, o React segura o envio e o
 * repete, em vez de o navegador mandar um GET com o texto na barra. O campo é controlado porque o React esvazia
 * campos não controlados depois de uma action.
 */
export function SearchBox<L>({
  label,
  submitLabel,
  initial,
  cleared,
  search,
  children,
}: {
  label: string;
  submitLabel: string;
  initial: L;
  /** Para o role="status" quando a busca é limpa, ex.: "Busca limpa. 124 usuários." */
  cleared: string;
  /** Server Action. null = falhou. */
  search: (form: FormData) => Promise<Found<L> | null>;
  children: (view: View<L>) => ReactNode;
}) {
  const [text, setText] = useState('');
  const busy = useRef(false);
  const field = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const [state, dispatch, pending] = useActionState<State<L>, FormData | null>(
    async (prev, form) => {
      try {
        // "Limpar busca" (null) ou campo vazio: volta à lista da página, sem ir ao servidor.
        if (form === null || cleanSearch(form.get('q')) === '') {
          return { found: null, failed: false, focus: 'field', status: cleared };
        }
        const found = await search(form);
        if (found) return { found, failed: false, focus: 'title', status: '' };
      } catch {
        // Rede ou 5xx: a action rejeita. Cai na falha abaixo, sem derrubar a página em error.tsx.
      } finally {
        busy.current = false;
      }
      // Falha: a lista e o texto anteriores ficam.
      return { ...prev, failed: true, focus: null, status: '' };
    },
    { found: null, failed: false, focus: null, status: '' },
  );

  // Envio repetido durante a busca é ignorado.
  const action = (form: FormData | null) => {
    if (busy.current) return;
    busy.current = true;
    if (form === null || cleanSearch(form.get('q')) === '') setText('');
    dispatch(form);
  };

  // Sem troca de página nada leva o foco sozinho: o resultado vai ao título da contagem, a busca limpa ao campo.
  useEffect(() => {
    if (state.focus === 'title') titleRef.current?.focus();
    else if (state.focus === 'field') field.current?.focus();
  }, [state]);

  const found = state.found;
  return (
    <>
      <form
        role="search"
        className="stack"
        style={{ maxWidth: 640 }}
        action={action}
        onSubmit={(e) => {
          if (pending) e.preventDefault();
        }}
      >
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <label className="field" style={{ flex: '1 1 240px', width: 'auto' }}>
            <span>{label}</span>
            <input
              ref={field}
              className="input"
              type="search"
              name="q"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={SEARCH_MAX}
              autoComplete="off"
              autoCapitalize="none"
              enterKeyHint="search"
              style={{ minHeight: 44 }}
            />
          </label>
          {/* Só aria-disabled: `disabled` tiraria o foco do botão a cada envio. */}
          <button
            type="submit"
            className="btn btn-dark"
            aria-disabled={pending}
            style={pending ? { cursor: 'progress' } : undefined}
          >
            {pending ? 'Buscando…' : submitLabel}
          </button>
          {found && (
            <button
              type="button"
              className="btn"
              aria-disabled={pending}
              onClick={() => {
                if (!pending) startTransition(() => action(null));
              }}
            >
              Limpar busca
            </button>
          )}
        </div>
      </form>
      {/* Região viva sempre montada. Fica vazia quando o resultado chega: quem fala é o foco no título. */}
      <p className="sr-only" role="status">
        {pending ? 'Buscando…' : state.status}
      </p>
      {state.failed && !pending && (
        <p className="alert" role="alert">
          {SEARCH_FAILED}
        </p>
      )}
      {children({
        list: found ? found.list : initial,
        q: found ? found.q : '',
        page: found ? found.page : 1,
        pending,
        titleRef,
        action,
      })}
    </>
  );
}
