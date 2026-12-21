'use client';

import { useState } from 'react';
import { ClubFlag } from '@/components/ClubFlag';
import { SubmitButton } from '@/components/SubmitButton';
import { plain, type Club } from '@/lib/clubs';

/** Escolha do time do coração: busca por nome, cidade ou estado, com a bandeira de cada time. */
export function ClubPicker({ clubs, initial, save }: { clubs: Club[]; initial: string | null; save: (form: FormData) => Promise<void> }) {
  const [sel, setSel] = useState<string | null>(initial);
  const [q, setQ] = useState('');
  // Já vem preenchido: com time escolhido, o estado dele fica no filtro e ele aparece no topo.
  const [uf, setUf] = useState(clubs.find((c) => c.key === initial)?.state ?? '');
  const states = [...new Set(clubs.map((c) => c.state))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const term = plain(q.trim());
  const byState = uf ? clubs.filter((c) => c.state === uf) : clubs;
  const current = clubs.find((c) => c.key === sel) ?? null;
  const shown = term ? byState.filter((c) => plain(`${c.name} ${c.city} ${c.state}`).includes(term)) : byState;

  return (
    <form action={save} className="stack">
      <input type="hidden" name="club" value={sel ?? ''} />
      <p className="row" style={{ gap: 8, flexWrap: 'nowrap', minHeight: 32 }}>
        {current ? (
          <>
            <ClubFlag pattern={current.pattern} colors={current.colors} crest={current.crest_url} />
            <span>{`Seu time do coração: ${current.name}`}</span>
          </>
        ) : (
          <span className="muted">Você ainda não escolheu um time do coração.</span>
        )}
      </p>
      <label className="field">
        <span>Estado</span>
        <select className="input" value={uf} onChange={(e) => setUf(e.target.value)}>
          <option value="">Todos os estados</option>
          {states.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </label>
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
