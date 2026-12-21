'use client';

import { useState } from 'react';
import { ClubFlag } from '@/components/ClubFlag';
import { SubmitButton } from '@/components/SubmitButton';
import { plain, type Club } from '@/lib/clubs';

/** Escolha do time do coração: busca por nome, cidade ou estado, com a bandeira de cada time. */
export function ClubPicker({ clubs, initial, save }: { clubs: Club[]; initial: string | null; save: (form: FormData) => Promise<void> }) {
  const [sel, setSel] = useState<string | null>(initial);
  const [q, setQ] = useState('');
  const term = plain(q.trim());
  const shown = term ? clubs.filter((c) => plain(`${c.name} ${c.city} ${c.state}`).includes(term)) : clubs;

  return (
    <form action={save} className="stack">
      <input type="hidden" name="club" value={sel ?? ''} />
      <label className="field">
        <span>Buscar time</span>
        <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: Grêmio, Recife, SP" autoComplete="off" />
      </label>
      <ul className="list club-list">
        <li>
          <button type="button" aria-pressed={sel === null} onClick={() => setSel(null)}>
            <span className="muted">Nenhum time</span>
          </button>
        </li>
        {shown.map((c) => (
          <li key={c.key}>
            <button type="button" aria-pressed={sel === c.key} onClick={() => setSel(c.key)}>
              <ClubFlag pattern={c.pattern} colors={c.colors} crest={c.crest_url} />
              <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{c.name}</span>
              <span className="muted" style={{ marginLeft: 'auto' }}>{c.state}</span>
            </button>
          </li>
        ))}
        {shown.length === 0 && <li><p className="muted" style={{ padding: 12 }}>Nenhum time encontrado.</p></li>}
      </ul>
      <SubmitButton className="btn btn-accent btn-block" pendingText="Salvando…">
        Salvar time do coração
      </SubmitButton>
    </form>
  );
}
