'use client';

import { useEffect, useId, useRef, useState, useTransition, type Ref } from 'react';
import {
  checkGame,
  dayOptions,
  gameDay,
  gameError,
  gameSpots,
  hourGroups,
  lineShift,
  nextOnWeekday,
  nextWhen,
  parsePin,
  placesTotal,
  reserveOptions,
  reservesNote,
  shiftText,
  toLocal,
  weekdayOf,
  WEEKDAYS,
  type GameField,
  type GameForm as GameValues,
  type GameResult,
  type GameSummary,
  type Presence,
} from '@/lib/game';
import { PlaceMap } from './PlaceMap';

const OTHER = 'outra';
/** Uma lista e, em "Outra …", o campo nativo logo abaixo: id do campo aberto, para levar o foco a ele. */
const other = (field: GameField) => `${field}-outra`;

/**
 * Abre o próximo jogo ou edita o atual, quase tudo por escolha. Para abrir, começa com o último jogo do time, para a
 * pelada de toda semana; para editar, com os valores de agora.
 * Quem usa dá uma `key` com o id do jogo: só outro jogo recomeça o formulário, nunca uma atualização da página.
 * Envio manual (onSubmit + transição), sem `<form action>`: o React resetaria os campos após o envio.
 */
export function GameForm({
  last,
  editing,
  places,
  sport,
  now,
  save,
  onStart,
  onSaved,
  onFail,
  heading: Heading,
  titleRef,
  note,
  submitClassName,
}: {
  /** Último jogo do time, de onde vêm os valores iniciais; na edição, o próprio jogo. */
  last: GameSummary | null;
  /** Só na edição: quem respondeu, para dizer quem muda de situação, e a saída sem salvar. */
  editing?: { list: Presence[]; names: ReadonlyMap<string, string>; onCancel: () => void };
  places: string[];
  sport: { starters: number; goalkeeper: boolean; formation: string };
  /** Data local do servidor (localValue): "Hoje" e os 14 dias são os de São Paulo. */
  now: string;
  save: (form: GameValues) => Promise<GameResult>;
  onStart: () => void;
  /** Chamadas na transição da página revalidada. `saved` = o que foi para o banco. */
  onSaved: (saved: { local: string; reserves: number }) => void;
  onFail: (msg: string) => void;
  heading: 'h2' | 'h3';
  titleRef: Ref<HTMLHeadingElement>;
  note?: React.ReactNode;
  submitClassName: string;
}) {
  const id = useId();
  const current = editing && last ? toLocal(last.starts_at) : null;
  const [form, setForm] = useState<GameValues>(() => {
    if (!last) return { day: '', time: '', place: '', reserves: '4', weekly: false, pin: null };
    const when = current ? { day: current.slice(0, 10), time: current.slice(11) } : nextWhen(toLocal(last.starts_at), now);
    return { ...when, place: last.place, reserves: String(last.reserves), weekly: last.weekly ?? false, pin: parsePin({ lat: last.lat, lng: last.lng }) };
  });
  const [typing, setTyping] = useState<ReadonlySet<GameField>>(new Set());
  const [issue, setIssue] = useState<{ field: GameField; msg: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const days = dayOptions(now);
  const hours = hourGroups();
  // Um valor fora da lista (dia distante, 20:15) abre o campo: sem isto o navegador mostraria a primeira opção.
  const otherDay = typing.has('dia') || (form.day !== '' && !days.some((d) => d.value === form.day));
  const otherTime = typing.has('hora') || (form.time !== '' && !hours.some((g) => g.values.includes(form.time)));
  const otherPlace = places.length === 0 || typing.has('local') || !places.includes(form.place);

  // Campo que recebe o foco depois da próxima atualização: o de "Outra …" só existe depois dela.
  const focusField = useRef<string | null>(null);
  useEffect(() => {
    if (focusField.current === null) return;
    document.getElementById(`${id}-${focusField.current}`)?.focus();
    focusField.current = null;
  });

  function set(field: GameField, change: Partial<GameValues>) {
    if (isPending) return;
    setForm((f) => ({ ...f, ...change }));
    if (issue?.field === field || (issue?.field === 'hora' && field === 'dia')) setIssue(null);
  }

  /** Escolha na lista; "Outra …" abre o campo. */
  function choose(field: 'dia' | 'hora' | 'local', value: string, change: (v: string) => Partial<GameValues>) {
    if (isPending) return;
    const next = new Set(typing);
    if (value === OTHER) {
      next.add(field);
      focusField.current = other(field);
    } else next.delete(field);
    setTyping(next);
    // O dia e a hora escolhidos continuam no campo, como ponto de partida; o local é para digitar outro.
    if (value !== OTHER) set(field, change(value));
    else if (field === 'local') set(field, change(''));
  }

  function refuse(field: GameField, msg: string) {
    const open = { dia: otherDay, hora: otherTime, local: otherPlace, reservas: false }[field];
    setIssue({ field, msg });
    focusField.current = open ? other(field) : field;
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    onStart();
    setIssue(null);
    const checked = checkGame(form, now, current);
    if ('msg' in checked) return refuse(checked.field, checked.msg);
    startTransition(async () => {
      let r: GameResult;
      try {
        r = await save(form);
      } catch {
        r = { ok: false, msg: gameError(undefined, 'dono', 'jogo') }; // rede ou 5xx: texto genérico
      }
      // Na mesma transição da página revalidada: o formulário dá lugar ao jogo já com o aviso.
      startTransition(() => {
        if (r.ok) onSaved(checked.value);
        else if (r.field) refuse(r.field, r.msg);
        else onFail(r.msg);
      });
    });
  }

  function cancel() {
    if (!isPending) editing?.onCancel();
  }

  const weekly = form.weekly ?? false;

  /** Dia da semana do jogo que repete: a data é a próxima nele. */
  function chooseWeekday(value: string) {
    set('dia', { day: value === '' ? '' : nextOnWeekday(Number(value), form.time, now) });
  }

  /** No jogo que repete, mudar a hora também acerta a data: hoje só vale se a hora ainda não passou. */
  function atTime(time: string) {
    return weekly && form.day ? { time, day: nextOnWeekday(weekdayOf(form.day), time, now) } : { time };
  }

  const moved = current !== null && form.day !== '' && form.time !== '' && `${form.day}T${form.time}` !== current;
  const spots = gameSpots(sport.starters, sport.goalkeeper, Number(form.reserves));
  const shift = editing && shiftText(lineShift(editing.list, spots.line), editing.names);

  /** Atributos comuns de um campo: ligação com o erro, marca visual e estado de envio. */
  const field = (name: GameField, key: string = name) => {
    const wrong = issue?.field === name;
    return {
      id: `${id}-${key}`,
      className: 'input',
      'aria-invalid': wrong || undefined,
      'aria-describedby': wrong ? `${id}-erro` : undefined,
      style: { minHeight: 44, ...(wrong ? { borderColor: 'var(--error)' } : {}) },
    };
  };

  return (
    <section className="section strong">
      <form
        noValidate
        className="stack"
        style={{ maxWidth: 640, width: '100%' }}
        onSubmit={submit}
        onKeyDown={(e) => {
          // Na lista, Esc fecha as opções: não pode descartar a edição junto.
          if (e.key === 'Escape' && !(e.target instanceof HTMLSelectElement)) cancel();
        }}
      >
        <div className="stack-xs">
          <Heading className="label accent" tabIndex={-1} ref={titleRef}>{editing ? 'Editar jogo' : 'Abrir jogo'}</Heading>
          {note}
        </div>

        <label className="check" style={{ minHeight: 44 }}>
          <input
            type="checkbox"
            checked={weekly}
            aria-disabled={isPending || undefined}
            onChange={(e) => !isPending && setForm((f) => ({ ...f, weekly: e.target.checked }))}
          />
          <span>Repetir toda semana</span>
        </label>

        {weekly ? (
          <>
            <label className="field">
              <span>Dia da semana</span>
              <select
                {...field('dia')}
                value={form.day ? weekdayOf(form.day) : ''}
                aria-disabled={isPending || undefined}
                onChange={(e) => chooseWeekday(e.target.value)}
              >
                {!form.day && <option value="">Escolha o dia</option>}
                {WEEKDAYS.map((name, i) => <option key={name} value={i}>{name}</option>)}
              </select>
            </label>
            <p className="muted num" aria-live="polite">
              {form.day && `Próximo jogo: ${gameDay(`${form.day}T00:00`)}. `}
              Passado o jogo, o da semana seguinte abre sozinho com a lista vazia.
            </p>
          </>
        ) : (
        <label className="field">
          <span>Dia</span>
          <select
            {...field('dia')}
            value={otherDay ? OTHER : form.day}
            aria-disabled={isPending || undefined}
            onChange={(e) => choose('dia', e.target.value, (day) => ({ day }))}
          >
            {form.day === '' && !otherDay && <option value="">Escolha o dia</option>}
            {days.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            <option value={OTHER}>Outra data</option>
          </select>
        </label>
        )}
        {!weekly && otherDay && (
          <label className="field">
            <span>Escolha a data</span>
            <input
              {...field('dia', other('dia'))}
              type="date"
              value={form.day}
              min={now.slice(0, 10)}
              readOnly={isPending}
              onChange={(e) => set('dia', { day: e.target.value })}
            />
          </label>
        )}

        <label className="field">
          <span>Hora</span>
          <select
            {...field('hora')}
            value={otherTime ? OTHER : form.time}
            aria-disabled={isPending || undefined}
            onChange={(e) => choose('hora', e.target.value, atTime)}
          >
            {form.time === '' && !otherTime && <option value="">Escolha a hora</option>}
            {hours.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.values.map((v) => <option key={v} value={v}>{v}</option>)}
              </optgroup>
            ))}
            <option value={OTHER}>Outra hora</option>
          </select>
        </label>
        {otherTime && (
          <label className="field">
            <span>Escolha a hora</span>
            <input
              {...field('hora', other('hora'))}
              type="time"
              value={form.time}
              readOnly={isPending}
              onChange={(e) => set('hora', atTime(e.target.value))}
            />
          </label>
        )}

        {places.length > 0 && (
          <label className="field">
            <span>Local</span>
            <select
              {...field('local')}
              value={otherPlace ? OTHER : form.place}
              aria-disabled={isPending || undefined}
              onChange={(e) => choose('local', e.target.value, (place) => ({ place }))}
            >
              {places.map((p) => <option key={p} value={p}>{p}</option>)}
              <option value={OTHER}>Outro local (digitar)</option>
            </select>
          </label>
        )}
        {otherPlace && (
          <label className="field">
            <span>{places.length > 0 ? 'Digite o local' : 'Local'}</span>
            <input
              {...field('local', other('local'))}
              type="text"
              autoComplete="off"
              maxLength={60}
              placeholder="Ex.: Quadra do Zé"
              value={form.place}
              readOnly={isPending}
              onChange={(e) => set('local', { place: e.target.value })}
            />
          </label>
        )}

        <PlaceMap
          pin={form.pin ?? null}
          place={form.place}
          disabled={isPending}
          onPin={(pin) => set('local', { pin })}
          onPlace={(place) => {
            setTyping((t) => new Set(t).add('local'));
            set('local', { place });
          }}
        />

        <label className="field">
          <span>Reservas</span>
          <select
            {...field('reservas')}
            value={form.reserves}
            aria-disabled={isPending || undefined}
            onChange={(e) => set('reservas', { reserves: e.target.value })}
          >
            {reserveOptions(sport.starters, sport.goalkeeper).map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </label>

        <div className="stack-xs">
          <p className="num" style={{ fontWeight: 500 }} aria-live="polite">
            {placesTotal(sport.starters, sport.goalkeeper, Number(form.reserves))}
          </p>
          <p className="muted">{reservesNote(sport.formation)}</p>
          {/* Sempre montadas na edição: uma região que já nasce com texto costuma não ser lida. */}
          {editing && (
            <>
              <p className="num" aria-live="polite">{shift}</p>
              <p className="muted" aria-live="polite">
                {moved && 'Quem já confirmou continua na lista. Avise o time da mudança.'}
              </p>
            </>
          )}
        </div>

        {issue && <p className="alert" role="alert" id={`${id}-erro`}>{issue.msg}</p>}
        {/* Só aria-disabled: `disabled` tiraria o foco do botão durante o envio. */}
        {editing ? (
          <div className="row">
            <button type="submit" className="btn btn-dark" style={{ minHeight: 44 }} aria-disabled={isPending || undefined}>
              {isPending ? 'Salvando…' : weekly ? 'Salvar recorrência' : 'Salvar jogo'}
            </button>
            <button type="button" className="btn" style={{ minHeight: 44 }} aria-disabled={isPending || undefined} onClick={cancel}>
              Descartar mudanças
            </button>
          </div>
        ) : (
          <button type="submit" className={submitClassName} aria-disabled={isPending || undefined}>
            {weekly ? (isPending ? 'Salvando…' : 'Salvar recorrência') : isPending ? 'Abrindo…' : 'Abrir jogo'}
          </button>
        )}
      </form>
    </section>
  );
}
