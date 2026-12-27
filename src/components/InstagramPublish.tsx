'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/Toaster';
import {
  CAPTION_LIMIT, POST_MAX_ITEMS, captionError, fitPlan, type Fit, type InstagramResult, type Publishable,
} from '@/lib/instagram';
import { duration, type MediaItem } from '@/lib/media';
import { putWithProgress } from '@/lib/media-file';

type Props = {
  teamId: string;
  username: string;
  items: MediaItem[];
  fitted: string[];
  suggestion: string;
  actions: {
    startFit: (mediaId: string) => Promise<{ ok: true; source: string; upload: string } | { ok: false; msg: string }>;
    finishFit: (mediaId: string) => Promise<InstagramResult>;
    publish: (teamId: string, media: string[], caption: string, consent: boolean) => Promise<InstagramResult>;
  };
};

/** Foto inteira numa tela branca na proporção do feed, sem cortar ninguém. */
async function padded(source: string, fit: Fit): Promise<Blob> {
  const res = await fetch(source);
  if (!res.ok) throw new Error('fetch');
  const url = URL.createObjectURL(await res.blob());
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = fit.width;
    canvas.height = fit.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, fit.width, fit.height);
    ctx.drawImage(img, fit.x, fit.y);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', 0.9));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Escolher do álbum, escrever a legenda, conferir e confirmar (D-06). A ordem do toque é a ordem do carrossel. */
export function InstagramPublish({ teamId, username, items, fitted, suggestion, actions }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [caption, setCaption] = useState(suggestion);
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);

  const byId = new Map(items.map((i) => [i.id, i]));
  const chosen = picked.flatMap((id) => byId.get(id) ?? []);
  const asPublishable = (i: MediaItem): Publishable => ({ id: i.id, kind: i.kind, width: i.width, height: i.height, hasFit: fitted.includes(i.id) });
  const plan = fitPlan(chosen.map(asPublishable));
  const bars = plan.some((p) => { const i = byId.get(p.id)!; return p.fit.width !== i.width || p.fit.height !== i.height; });
  const problem = captionError(caption);
  const shortVideo = chosen.some((i) => i.kind === 'video' && (i.seconds ?? 0) < 3);

  function toggle(id: string) {
    if (picked.includes(id)) return setPicked(picked.filter((p) => p !== id));
    if (picked.length >= POST_MAX_ITEMS) return toast.warning(`Até ${POST_MAX_ITEMS} itens por publicação.`);
    setPicked([...picked, id]);
  }

  async function send() {
    setSending(true);
    try {
      for (const { id, fit } of plan) {
        const started = await actions.startFit(id);
        if (!started.ok) return toast.error(started.msg);
        await putWithProgress(started.upload, await padded(started.source, fit), () => {});
        const done = await actions.finishFit(id);
        if (!done.ok) return toast.error(done.msg);
      }
      const result = await actions.publish(teamId, picked, caption, consent);
      if (!result.ok) return toast.error(result.msg);
      toast.success(result.msg ?? 'Enviado.');
      setPicked([]);
      setConsent(false);
      setOpen(false);
      router.refresh();
    } catch {
      toast.error('Não foi possível preparar as fotos. Tente de novo.');
    } finally {
      setSending(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn btn-block" style={{ minHeight: 44 }} disabled={!items.length} onClick={() => setOpen(true)}>
        Publicar no Instagram
      </button>
    );
  }

  return (
    <div className="card">
      <h2 className="label-lg">Publicar em @{username}</h2>
      <p className="small muted">Toque na ordem em que devem aparecer. Um vídeo sozinho sai como Reels.</p>
      <ul className="album">
        {items.map((item) => {
          const at = picked.indexOf(item.id);
          return (
            <li key={item.id}>
              <button type="button" aria-pressed={at >= 0} disabled={sending} onClick={() => toggle(item.id)}
                aria-label={`${item.kind === 'photo' ? 'Foto' : 'Vídeo'} de ${item.byName}${item.caption ? `: ${item.caption}` : ''}`}>
                {item.thumb || item.url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- endereço assinado, muda a cada leitura
                  <img src={item.thumb ?? item.url ?? ''} alt="" loading="lazy" />
                ) : (
                  <span className="label">Vídeo</span>
                )}
                {at >= 0 && <span className="tag tag-dark">{at + 1}</span>}
                {at < 0 && item.kind === 'video' && <span className="tag tag-soft">{duration(item.seconds ?? 0)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {/* A classe .field também é o layout do campinho, que vira linha a partir de 640px. */}
      <label className="field" style={{ flexDirection: 'column', gap: 'var(--gx)' }}>
        <span>Legenda</span>
        <textarea className="input" rows={4} value={caption} maxLength={CAPTION_LIMIT} disabled={sending} onChange={(e) => setCaption(e.target.value)} />
      </label>
      {problem && <p className="alert warn">{problem}</p>}
      {shortVideo && <p className="alert warn">Vídeo precisa ter 3 segundos ou mais.</p>}
      {bars && <p className="small muted">As fotos fora do formato do Instagram ganham faixas brancas para caber inteiras.</p>}
      <label className="row" style={{ flexWrap: 'nowrap', minHeight: 44 }}>
        <input type="checkbox" checked={consent} disabled={sending} onChange={(e) => setConsent(e.target.checked)} />
        <span>Vai ficar público. Todos que aparecem concordam.</span>
      </label>
      <div className="row">
        <button type="button" className="btn btn-accent" disabled={sending || !chosen.length || !consent || !!problem || shortVideo} onClick={send}>
          {sending ? 'Enviando…' : `Publicar em @${username}`}
        </button>
        <button type="button" className="btn" disabled={sending} onClick={() => setOpen(false)}>Cancelar</button>
      </div>
    </div>
  );
}
