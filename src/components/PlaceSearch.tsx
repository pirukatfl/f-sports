'use client';

import { useId, useState } from 'react';
import { embedUrl, parsePlaces, searchUrl, type PlaceHit } from '@/lib/place-search';

/**
 * Busca o local do jogo no mapa: digita, busca, escolhe e o nome vai para o campo "Local" (o jogo guarda só o texto;
 * o link do Maps já nasce dele). Busca só ao pedir (botão ou Enter), nunca a cada tecla.
 */
export function PlaceSearch({ disabled, onPick }: { disabled: boolean; onPick: (place: string) => void }) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<PlaceHit[] | null>(null);
  const [chosen, setChosen] = useState<PlaceHit | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function search() {
    if (disabled || busy || query.trim().length < 3) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(searchUrl(query), { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error();
      setHits(parsePlaces(await res.json()));
    } catch {
      setHits(null);
      setError('Não foi possível buscar agora. Digite o local no campo acima.');
    } finally {
      setBusy(false);
    }
  }

  function pick(hit: PlaceHit) {
    setChosen(hit);
    setHits(null);
    onPick(hit.label);
  }

  return (
    <div className="stack-xs">
      <label className="field" htmlFor={`${id}-q`}>
        <span>Buscar no mapa</span>
      </label>
      <div className="row">
        <input
          id={`${id}-q`}
          className="input"
          style={{ minHeight: 44, flex: 1 }}
          type="search"
          autoComplete="off"
          placeholder="Ex.: Escola Medianeira, Curitiba"
          value={query}
          readOnly={disabled}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault(); // Enter aqui busca, não salva o jogo
              void search();
            }
          }}
        />
        <button type="button" className="btn" style={{ minHeight: 44 }} aria-disabled={disabled || busy || undefined} onClick={() => void search()}>
          {busy ? 'Buscando…' : 'Buscar'}
        </button>
      </div>
      <p aria-live="polite" className="muted">
        {error || (hits && (hits.length === 0 ? 'Nada encontrado. Tente o nome com a cidade.' : 'Escolha o local:'))}
      </p>
      {hits && hits.length > 0 && (
        <ul className="stack-xs" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {hits.map((h) => (
            <li key={`${h.lat},${h.lon},${h.label}`}>
              <button type="button" className="btn" style={{ minHeight: 44, width: '100%', textAlign: 'left' }} onClick={() => pick(h)}>
                {h.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {chosen && (
        <iframe
          title={`Mapa: ${chosen.label}`}
          src={embedUrl(chosen.lat, chosen.lon)}
          loading="lazy"
          style={{ width: '100%', height: 220, border: '1px solid var(--on-surface)', borderRadius: 'var(--r-md)' }}
        />
      )}
    </div>
  );
}
