'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { Player } from '@/lib/types';
import { MAX_PER_TEAM, MAX_TEAMS, MIN_TEAMS, QUICK_SPORTS, SAVE_KEY, parseNames, parseSaved, quickDraw, quickIssue, quickLines, quickShareText, type QuickPlayer, type QuickResult, type QuickSport } from '@/lib/quick-draw';
import { shapeOf } from '@/lib/courts';
import { firstName } from '@/lib/lineup';
import { Pitch3D, benchSpot } from '@/components/Pitch3D';
import { Avatar } from './Avatar';
import { Pitch } from './Pitch';
import { ShareButton } from './ShareButton';

type Drawn = QuickResult & { sport: QuickSport; perTeam: number; id: number };

/** Jogadores de um time nas vagas do campinho: o goleiro (primeiro da lista) na vaga 1, depois a linha, em ordem. */
function onPitch(team: readonly QuickPlayer[], at: string): Player[] {
  return team.map((p, i) => ({
    user_id: `${at}-${i}`, name: p.name, avatar_url: null, position: null, number: null, slot: i + 1, role: 'member', overall: null,
  }));
}

/** Banco de reservas (o mesmo visual do resto do app, na cor da quadra do esporte). `tag` = de qual time, quando há mais de um. */
function Bench({ sport, people }: { sport: QuickSport; people: { name: string; tag?: number }[] }) {
  if (people.length === 0) return null;
  return (
    <div className="stack-xs">
      <span className="label muted num">{`Banco de reservas · ${people.length}`}</span>
      <Pitch3D shape={sport.shape} two={false} bench spots={people.map((p, i) => benchSpot({ id: `${i}${p.name}`, name: p.name, photo: null, side: p.tag === 2 ? 'away' : p.tag === 1 ? 'home' : 'solo' }))}>
      <div className={`bench ${shapeOf(sport.shape)}`} role="list" aria-label="Banco de reservas">
        {people.map((p, i) => (
          <div key={i} role="listitem" className="spot" aria-label={p.tag ? `${p.name}, banco do Time ${p.tag}` : p.name}>
            <span className="dot face">
              <Avatar src={null} name={p.name} className="" />
            </span>
            <span className="name">{firstName(p.name)}</span>
            {p.tag && <span className="tag tag-soft">{p.tag}</span>}
          </div>
        ))}
      </div>
      </Pitch3D>
    </div>
  );
}

const EXAMPLE = '1. Ana\n2. Beto\n3. Carla*\n4. Davi\n5. Edu (g)\n6. Fabi\n7. Gui\n8. Hugo\n9. Iara\n10. João';

/** Sorteio público: esporte, jogadores por time, quantidade de times e lista colada (goleiro com * ou (g)). */
export function QuickDraw({ signedIn }: { signedIn: boolean }) {
  const [sportKey, setSportKey] = useState(QUICK_SPORTS[0].key);
  const sport = QUICK_SPORTS.find((s) => s.key === sportKey) ?? QUICK_SPORTS[0];
  const [perTeam, setPerTeam] = useState(String(sport.perTeam));
  const [teams, setTeams] = useState('2');
  const [reserves, setReserves] = useState('0');
  const [text, setText] = useState('');
  const [result, setResult] = useState<Drawn | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [loaded, setLoaded] = useState(false);
  const resultRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  // A última lista volta depois da montagem: ler antes quebraria a hidratação. Armazenamento bloqueado = segue sem guardar.
  useEffect(() => {
    try {
      const saved = parseSaved(localStorage.getItem(SAVE_KEY));
      if (saved) {
        setSportKey(saved.sport);
        setPerTeam(saved.perTeam);
        setTeams(saved.teams);
        setReserves(saved.reserves);
        setText(saved.text);
      }
    } catch {}
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      if (text) localStorage.setItem(SAVE_KEY, JSON.stringify({ sport: sportKey, perTeam, teams, reserves, text }));
      else localStorage.removeItem(SAVE_KEY);
    } catch {}
  }, [loaded, sportKey, perTeam, teams, reserves, text]);

  // Sorteio novo leva ao resultado (D-02): o foco vai para o título e a tela rola até ele.
  useEffect(() => {
    if (!result?.id) return;
    titleRef.current?.focus({ preventScroll: true });
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    resultRef.current?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }, [result?.id]);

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
    const res = Number(reserves);
    const issue = !Number.isInteger(per) || per < 1 || per > MAX_PER_TEAM ? `Jogadores por time: de 1 a ${MAX_PER_TEAM}.` : quickIssue(players, n, res);
    setError(issue);
    setResult(issue ? null : { ...quickDraw(players, n, per, sport.goalkeeper, res, Math.random), sport, perTeam: per, id: (result?.id ?? 0) + 1 });
  }

  const gk = result?.sport.goalkeeper ?? false;
  const lines = result ? quickLines(result.perTeam, gk, result.sport.lines) : [];
  const pitchIsPair = result?.teams.length === 2;

  return (
    <>
      <section className="section stack">
        <h1 className="headline">Sorteio de times</h1>
        <p className="muted">Cole a lista, escolha o esporte e sorteie. Não precisa de conta e nada sai do seu celular.</p>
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
          <span>Quantos ficam de reserva</span>
          <input className="input" type="number" inputMode="numeric" min={0} value={reserves} onChange={(e) => setReserves(e.target.value)} />
        </label>
        <label className="field">
          <span>Lista de nomes (linha, vírgula ou numeração)</span>
          <textarea className="input" rows={10} value={text} placeholder={EXAMPLE} onChange={(e) => { setText(e.target.value); setResult(null); }} />
        </label>
        <div className="row between">
          <p className="label muted num">
            {players.length} {players.length === 1 ? 'nome' : 'nomes'}
            {sport.goalkeeper && ` · ${keepers} ${keepers === 1 ? 'goleiro' : 'goleiros'}`}
          </p>
          {text && (
            <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} onClick={() => { setText(''); setResult(null); setError(null); }}>
              Limpar lista
            </button>
          )}
        </div>
        <p className="muted">
          {sport.goalkeeper
            ? `${sport.keeperLabel}: marque com * (Carla*) ou escreva GK, gol ou goleiro junto do nome (Carla GK, Carla (goleiro)). Cada time recebe um; os que sobram jogam na linha.`
            : 'Numeração (1. 2. 3.) e marcadores colados do WhatsApp são removidos sozinhos.'}
        </p>
        {error && <p role="alert" className="accent">{error}</p>}
        <button type="button" className="btn btn-accent btn-block" onClick={run}>
          {result ? 'Sortear de novo' : 'Sortear'}
        </button>
      </section>

      {result && (
        <section ref={resultRef} className="section strong tinted" aria-live="polite" style={{ scrollMarginTop: 64 }}>
          <h2 ref={titleRef} tabIndex={-1} className="label">Resultado</h2>
          {pitchIsPair && (
            <Pitch
              key={result.id}
              enter
              lines={lines}
              goalkeeper={gk}
              shape={result.sport.shape}
              suggest={{}}
              players={onPitch(result.teams[0], 't1')}
              teams={{ away: onPitch(result.teams[1], 't2') }}
              label={`Sorteio no campinho de ${result.sport.label}: Time 1 à esquerda, Time 2 à direita`}
            />
          )}
          {pitchIsPair && <Bench sport={result.sport} people={result.benches.flatMap((b, i) => b.map((p) => ({ name: p.name, tag: i + 1 })))} />}
          {result.teams.map((t, i) => (
            <div key={i} className="card strong">
              <div className="row between">
                <span className="label-lg">Time {i + 1}</span>
                <span className="tag tag-soft num">{t.length + result.benches[i].length}</span>
              </div>
              {!pitchIsPair && (
                <Pitch
                  key={`${result.id}-${i}`}
                  enter
                  lines={lines}
                  goalkeeper={gk}
                  shape={result.sport.shape}
                  suggest={{}}
                  players={onPitch(t, `t${i + 1}`)}
                  teams={{ away: null }}
                  label={`Time ${i + 1} no campinho de ${result.sport.label}`}
                />
              )}
              {!pitchIsPair && <Bench sport={result.sport} people={result.benches[i]} />}
              <ul className="stack-xs" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {[...t, ...result.benches[i]].map((p, j) => (
                  <li key={j} className="row" style={{ flexWrap: 'nowrap' }}>
                    <span className="grow" style={{ overflowWrap: 'anywhere' }}>{p.name}</span>
                    {p.keeper && <span className="tag tag-dark">{result.sport.keeperLabel}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <ShareButton label="Compartilhar" text={quickShareText(result, result.sport.label)} />
          <Link className="btn btn-block" style={{ minHeight: 44 }} href={signedIn ? '/times' : '/login?modo=cadastro'}>
            Criar um time para a próxima
          </Link>
        </section>
      )}
    </>
  );
}
