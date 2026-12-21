'use client';

import { useState, useTransition } from 'react';
import { plain } from '@/lib/clubs';
import { SCOPE_LABEL, versus, type Classic } from '@/lib/classics';
import type { TeamResult } from '@/lib/team';
import { ClubMark } from './ClubFlag';
import { useToast } from './Toaster';

/**
 * Cartão "Clássico do time": lista com filtro (estado e busca) para o dono, o administrador do time e o admin escolherem
 * o clássico que pode acontecer. Quem decide de verdade é set_team_classic; a action chega por props.
 */
export function ClassicCard({
  teamId,
  classics,
  current,
  action,
}: {
  teamId: string;
  classics: Classic[];
  current: string | null;
  action: (teamId: string, classicId: string | null) => Promise<TeamResult>;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(current);
  const [sel, setSel] = useState<string | null>(current);
  const [q, setQ] = useState('');
  const [uf, setUf] = useState('');
  const states = [...new Set(classics.map((c) => c.state))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const term = plain(q.trim());
  const shown = classics.filter(
    (c) => (!uf || c.state === uf) && (!term || plain(`${c.name} ${versus(c)} ${c.state}`).includes(term)),
  );
  const chosen = classics.find((c) => c.id === saved) ?? null;

  function save() {
    start(async () => {
      const r = await action(teamId, sel);
      if (r.ok) setSaved(sel);
      if (r.ok) toast.success(r.msg);
      else toast.error(r.msg);
    });
  }

  return (
    <section className="card strong stack" style={{ gap: 'var(--gm)' }} aria-labelledby={`classico-${teamId}`}>
      <span className="label accent" id={`classico-${teamId}`}>Clássico do time</span>
      <p className="muted">
        {chosen ? (
          <span className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
            <ClubMark club={chosen.a} />
            <ClubMark club={chosen.b} />
            <span>{`${chosen.name}: ${versus(chosen)}`}</span>
          </span>
        ) : (
          'Nenhum clássico escolhido.'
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
        <span>Buscar clássico</span>
        <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: Grenal, Fla-Flu, Recife" autoComplete="off" />
      </label>
      <ul className="list club-list">
        <li>
          <button type="button" aria-pressed={sel === null} onClick={() => setSel(null)}>
            <span className="muted">Nenhum clássico</span>
          </button>
        </li>
        {shown.map((c) => (
          <li key={c.id}>
            <button type="button" aria-pressed={sel === c.id} onClick={() => setSel(c.id)}>
              <ClubMark club={c.a} />
              <ClubMark club={c.b} />
              <span className="stack-xs" style={{ minWidth: 0 }}>
                <span style={{ overflowWrap: 'anywhere' }}>{c.name}</span>
                <span className="muted">{versus(c)}</span>
              </span>
              <span className="muted" style={{ marginLeft: 'auto' }}>{`${c.state} · ${SCOPE_LABEL[c.scope]}`}</span>
            </button>
          </li>
        ))}
        {shown.length === 0 && <li><p className="muted" style={{ padding: 12 }}>Nenhum clássico encontrado.</p></li>}
      </ul>
      <button type="button" className="btn btn-accent btn-block" disabled={pending || sel === saved} onClick={save}>
        {pending ? 'Salvando…' : 'Salvar clássico'}
      </button>
    </section>
  );
}
