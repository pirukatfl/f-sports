'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/Toaster';
import {
  ACCEPT, CAPTION_MAX, MAX_BATCH, checkMedia, checkText, gameText, kindOf, mediaError, suggestedGame,
  type Ext, type Limits, type MediaGame, type UploadActions,
} from '@/lib/media';
import { preparePhoto, prepareVideo, putWithProgress } from '@/lib/media-file';

type Row = { key: number; file: File; state: 'fila' | 'enviando' | 'pronto' | 'falhou'; progress: number; msg?: string };

const STATE = { fila: 'Na fila', enviando: 'Enviando…', pronto: 'Pronto', falhou: 'Falhou' } as const;

/** Envio em lote, um arquivo por vez: um que falha não derruba os outros. */
export function MediaUpload({ teamId, games, limits, actions }: { teamId: string; games: MediaGame[]; limits: Limits; actions: UploadActions }) {
  const router = useRouter();
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [gameId, setGameId] = useState(() => suggestedGame(games, Date.now()) ?? '');
  const [caption, setCaption] = useState('');
  const next = useRef(0);

  // Sair no meio do envio perde os arquivos que faltam: o navegador pergunta antes.
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  const update = (key: number, patch: Partial<Row>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  async function send(row: Row): Promise<boolean> {
    const fail = (msg: string) => { update(row.key, { state: 'falhou', msg }); return false; };
    const { file } = row;
    const problem = checkMedia(file, limits);
    if (problem) return fail(checkText(problem, limits));
    update(row.key, { state: 'enviando', progress: 0, msg: undefined });
    const kind = kindOf(file.type)!;
    let ready;
    try {
      ready = kind === 'photo' ? await preparePhoto(file) : await prepareVideo(file);
    } catch {
      return fail('Não deu para ler esse arquivo neste aparelho.');
    }
    const late = checkMedia({ type: file.type, size: file.size, seconds: ready.seconds ?? undefined }, limits);
    if (late) return fail(checkText(late, limits));
    const ext: Ext = kind === 'photo' ? 'jpg' : file.type === 'video/quicktime' ? 'mov' : 'mp4';

    let id: string | null = null;
    try {
      const started = await actions.begin(teamId, {
        kind, ext, bytes: ready.main.size, width: ready.width, height: ready.height, seconds: ready.seconds,
        hasThumb: ready.thumb !== null, gameId: gameId || null, caption,
      });
      if (!started.ok) return fail(started.msg);
      id = started.id;
      if (started.thumb && ready.thumb) await putWithProgress(started.thumb, ready.thumb, () => {});
      await putWithProgress(started.main, ready.main, (progress) => update(row.key, { progress }));
      const done = await actions.finish(teamId, id);
      if (!done.ok) return fail(done.msg);
    } catch {
      if (id) await actions.cancel(teamId, id).catch(() => {});
      return fail(mediaError(undefined));
    }
    update(row.key, { state: 'pronto', progress: 1 });
    return true;
  }

  async function run(list: Row[]) {
    setBusy(true);
    let sent = 0;
    for (const row of list) if (await send(row)) sent++;
    setBusy(false);
    if (sent) {
      toast.success(sent === 1 ? '1 arquivo enviado.' : `${sent} arquivos enviados.`);
      setRows((l) => l.filter((r) => r.state !== 'pronto'));
      router.refresh();
    }
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    if (files.length > MAX_BATCH) toast.warning(`Envie até ${MAX_BATCH} por vez. Os primeiros ${MAX_BATCH} vão agora.`);
    const list: Row[] = files.slice(0, MAX_BATCH).map((file) => ({ key: ++next.current, file, state: 'fila', progress: 0 }));
    setRows(list);
    void run(list);
  }

  return (
    <div className="stack">
      {games.length > 0 && (
        <label className="field">
          <span>Jogo</span>
          <select className="input" value={gameId} disabled={busy} onChange={(e) => setGameId(e.target.value)}>
            <option value="">Sem jogo</option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>{gameText(g.startsAt)}</option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        <span>Legenda (opcional)</span>
        <input className="input" value={caption} maxLength={CAPTION_MAX} disabled={busy} onChange={(e) => setCaption(e.target.value)} />
      </label>
      <div className="row">
        <label className="btn btn-accent" style={{ minHeight: 44 }} aria-disabled={busy}>
          {busy ? 'Enviando…' : 'Enviar fotos e vídeos'}
          <input type="file" multiple accept={ACCEPT} className="sr-only" disabled={busy} onChange={onPick} />
        </label>
      </div>
      <p className="muted">
        Só o time vê. Envie fotos de quem concorda em aparecer. Vídeos de até {limits.videoSeconds} segundos e {limits.videoMb} MB, e
        eles podem guardar o local da gravação.
      </p>
      {rows.length > 0 && (
        <ul className="upload-list stack-xs" aria-live="polite">
          {rows.map((r) => (
            <li key={r.key} className="stack-xs">
              <span className="row between">
                <span style={{ overflowWrap: 'anywhere' }}>{r.file.name}</span>
                <span className="label">{STATE[r.state]}</span>
              </span>
              {r.state === 'enviando' && <progress value={r.progress} max={1} aria-label={`Envio de ${r.file.name}`} />}
              {r.state === 'falhou' && (
                <span className="row">
                  <span className="muted">{r.msg}</span>
                  <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} disabled={busy} onClick={() => run([r])}>
                    Tentar de novo
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
