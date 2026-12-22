'use client';

import { useState } from 'react';
import { MAX_PER_TEAM, MAX_TEAMS, MIN_TEAMS, QUICK_SPORTS, parseNames, quickDraw, quickIssue, quickShareText, type QuickResult } from '@/lib/quick-draw';

const EXAMPLE = '1. Ana\n2. Beto\n3. Carla*\n4. Davi\n5. Edu (g)\n6. Fabi\n7. Gui\n8. Hugo\n9. Iara\n10. João';

/** Sorteio público: esporte, jogadores por time, quantidade de times e lista colada (goleiro com * ou (g)). */
export function QuickDraw() {
  const [sportKey, setSportKey] = useState(QUICK_SPORTS[0].key);
  const sport = QUICK_SPORTS.find((s) => s.key === sportKey) ?? QUICK_SPORTS[0];
  const [perTeam, setPerTeam] = useState(String(sport.perTeam));
  const [teams, setTeams] = useState('2');
  const [text, setText] = useState('');
  const [result, setResult] = useState<QuickResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const players = parseNames(text);
  const keepers = sport.goalkeeper ? players.filter((p) => p.keeper).length : 0;

  function pickSport(key: string) {
    const s = QUICK_SPORTS.find((x) => x.key === key) ?? QUICK_SPORTS[0];
    setSportKey(s.key);
    setPerTeam(String(s.perTeam));
    setResult(null);
  }

  function run() {
    const n = Number(teams);
    const per = Number(perTeam);
    const issue = !Number.isInteger(per) || per < 1 || per > MAX_PER_TEAM ? `Jogadores por time: de 1 a ${MAX_PER_TEAM}.` : quickIssue(players, n);
    setError(issue);
    setCopied(false);
    setResult(issue ? null : quickDraw(players, n, per, sport.goalkeeper, Math.random));
  }

  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(quickShareText(result, sport.label));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <section className="section stack">
        <h1 className="headline">Sorteio de times</h1>
        <p className="muted">Cole a lista, escolha o esporte e sorteie. Não precisa de conta e nada fica salvo.</p>
        <label className="field">
          <span>Esporte</span>
          <select className="input" value={sportKey} onChange={(e) => pickSport(e.target.value)}>
            {QUICK_SPORTS.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        </label>
        <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
          <label className="field">
            <span>Jogadores por time</span>
            <input className="input" type="number" inputMode="numeric" min={1} max={MAX_PER_TEAM} value={perTeam} onChange={(e) => setPerTeam(e.target.value)} />
          </label>
          <label className="field">
            <span>Quantos times</span>
            <input className="input" type="number" inputMode="numeric" min={MIN_TEAMS} max={MAX_TEAMS} value={teams} onChange={(e) => setTeams(e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span>Lista de nomes (um por linha)</span>
          <textarea className="input" rows={10} value={text} placeholder={EXAMPLE} onChange={(e) => { setText(e.target.value); setResult(null); }} />
        </label>
        <p className="label muted num">
          {players.length} {players.length === 1 ? 'nome' : 'nomes'}
          {sport.goalkeeper && ` · ${keepers} ${keepers === 1 ? 'goleiro' : 'goleiros'}`}
        </p>
        <p className="muted">
          {sport.goalkeeper
            ? `${sport.keeperLabel}: coloque * no começo ou no fim do nome (Carla*), ou (g) depois dele. Cada time recebe um; os que sobram jogam na linha.`
            : 'Numeração (1. 2. 3.) e marcadores colados do WhatsApp são removidos sozinhos.'}
        </p>
        {error && <p role="alert" className="accent">{error}</p>}
        <button type="button" className="btn btn-accent btn-block" onClick={run}>
          {result ? 'Sortear de novo' : 'Sortear'}
        </button>
      </section>

      {result && (
        <section className="section strong tinted" aria-live="polite">
          <div className="row between">
            <span className="label">Resultado</span>
            <button type="button" className="btn btn-sm" onClick={copy}>{copied ? 'Copiado' : 'Copiar lista'}</button>
          </div>
          {result.teams.map((t, i) => (
            <div key={i} className="card strong">
              <div className="row between">
                <span className="label-lg">Time {i + 1}</span>
                <span className="tag tag-soft num">{t.length}</span>
              </div>
              <ul className="stack-xs" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {t.map((p, j) => (
                  <li key={j} className="row" style={{ flexWrap: 'nowrap' }}>
                    <span className="grow" style={{ overflowWrap: 'anywhere' }}>{p.name}</span>
                    {p.keeper && <span className="tag tag-dark">{sport.keeperLabel}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {result.bench.length > 0 && (
            <div className="card">
              <span className="label-lg">Reservas</span>
              <ul className="stack-xs" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {result.bench.map((p, j) => (
                  <li key={j} style={{ overflowWrap: 'anywhere' }}>{p.name}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </>
  );
}
