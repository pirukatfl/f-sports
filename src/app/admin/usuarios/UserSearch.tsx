'use client';

import Link from 'next/link';
import { useState } from 'react';
import { PAGE_EMPTY, PAGE_SIZE, clearedText, countTitle, emptyHelp, pageCount, pageText } from '@/lib/admin-text';
import { SearchBox, type View } from '../SearchBox';
import { searchUsers } from './actions';
import { UserList } from './UserList';
import type { UserList as Users } from './read';

const BASE = '/admin/usuarios';
const tall = { minHeight: 44 } as const;

/**
 * Busca e páginas de /admin/usuarios. `initial` é a lista da página, vinda pronta do servidor; `page` é a que o
 * endereço diz. Sem busca as páginas são links com só o número no endereço; com busca são botões de um formulário
 * que usa a mesma action, com o texto já buscado num campo oculto (D-12).
 */
export function UserSearch({ initial, page }: { initial: Users; page: number }) {
  return (
    <SearchBox
      label="Nome ou e-mail"
      submitLabel="Buscar usuários"
      initial={initial}
      cleared={clearedText('usuarios', initial.total)}
      search={searchUsers}
    >
      {(view) => <Result view={view} urlPage={page} />}
    </SearchBox>
  );
}

function Result({ view, urlPage }: { view: View<Users>; urlPage: number }) {
  const { list, q, titleRef } = view;
  const searching = q !== '';
  const past = list.rows.length === 0 && list.total > 0;
  return (
    <>
      <h2 ref={titleRef} tabIndex={-1} className="num" style={{ fontWeight: 500, scrollMarginTop: 'var(--section)' }}>
        {countTitle('usuarios', list.total, q)}
      </h2>
      {list.total === 0 && searching && <p className="muted">{emptyHelp('usuarios')}</p>}
      {past && <p className="muted">{PAGE_EMPTY}</p>}
      <UserList rows={list.rows} />
      <Pages view={view} current={searching ? view.page : urlPage} past={past} />
    </>
  );
}

function Pages({ view, current, past }: { view: View<Users>; current: number; past: boolean }) {
  // Qual botão foi tocado, para ele dizer "Buscando…" (os outros só ficam aria-disabled).
  const [tapped, setTapped] = useState<number | null>(null);
  const { list, q, pending, action } = view;
  const searching = q !== '';
  const total = pageCount(list.total);
  if (list.total <= PAGE_SIZE && !past) return null;

  const tap = (e: React.MouseEvent, n: number) => {
    if (pending) e.preventDefault();
    else setTapped(n);
  };

  const control = (n: number, label: string) =>
    searching ? (
      <button
        type="submit"
        name="page"
        value={n}
        className="btn"
        style={tall}
        aria-disabled={pending}
        onClick={(e) => tap(e, n)}
      >
        {pending && tapped === n ? 'Buscando…' : label}
      </button>
    ) : (
      <Link
        href={n === 1 ? BASE : `${BASE}?pagina=${n}`}
        prefetch={false}
        className="btn"
        style={tall}
        aria-disabled={pending}
        onClick={(e) => tap(e, n)}
      >
        {label}
      </Link>
    );

  // O espaço do botão que não existe (primeira ou última página) fica: invisível e fora da leitura de tela.
  const gap = (label: string) => (
    <span className="btn" aria-hidden="true" style={{ visibility: 'hidden', ...tall }}>
      {label}
    </span>
  );

  const nav = past ? (
    <div>{control(1, 'Ir para a primeira página')}</div>
  ) : (
    <nav className="row between" aria-label="Páginas de usuários">
      {current > 1 ? control(current - 1, 'Página anterior') : gap('Página anterior')}
      <span className="num">{pageText(current, list.total)}</span>
      {current < total ? control(current + 1, 'Próxima página') : gap('Próxima página')}
    </nav>
  );

  return searching ? (
    <form action={action}>
      <input type="hidden" name="q" value={q} />
      {nav}
    </form>
  ) : (
    nav
  );
}
