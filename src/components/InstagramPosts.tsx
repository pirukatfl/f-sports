'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/Toaster';
import { KIND_TEXT, STATUS_TEXT, errorText, isOpen, type InstagramPost, type InstagramResult } from '@/lib/instagram';
import { dayText } from '@/lib/media';

type Props = {
  teamId: string;
  posts: InstagramPost[];
  /** Sem actions = só mostra (jogador comum). */
  advance?: (teamId: string, postId: string) => Promise<void>;
  retry?: (teamId: string, postId: string) => Promise<InstagramResult>;
};

const WAITS = [5, 10, 20, 60];

export function InstagramPosts({ teamId, posts, advance, retry }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const waiting = posts.filter((p) => isOpen(p.status)).map((p) => p.id).join(',');

  // Enquanto houver publicação aberta e a aba estiver à vista, dá um passo em 5, 10, 20 e depois a cada 60 s.
  useEffect(() => {
    if (!waiting || !advance) return;
    let step = 0;
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const tick = async () => {
      if (document.visibilityState === 'visible') {
        for (const id of waiting.split(',')) await advance(teamId, id).catch(() => {});
        if (!alive) return;
        router.refresh();
        step = Math.min(step + 1, WAITS.length - 1);
      }
      timer = setTimeout(tick, WAITS[step] * 1000);
    };
    timer = setTimeout(tick, WAITS[0] * 1000);
    return () => { alive = false; clearTimeout(timer); };
  }, [waiting, advance, teamId, router]);

  async function again(id: string) {
    if (!retry) return;
    setBusy(id);
    const result = await retry(teamId, id).catch(() => null);
    setBusy(null);
    if (!result?.ok) return toast.error(result?.msg ?? 'Não foi possível. Tente de novo.');
    toast.success(result.msg ?? 'Tentando de novo.');
    router.refresh();
  }

  if (!posts.length) return null;
  return (
    <div className="stack-xs">
      <h2 className="label accent">No Instagram</h2>
      <ul className="list">
        {posts.map((p) => (
          <li key={p.id}>
            <div className="item">
              <div className="stack-xs" style={{ minWidth: 0 }}>
                <span>{`${KIND_TEXT[p.kind]} · ${dayText(p.createdAt)} · ${STATUS_TEXT[p.status]}`}</span>
                {p.status === 'failed' && <span className="small muted">{errorText(p.error)}</span>}
                {p.caption && <span className="small muted" style={{ overflowWrap: 'anywhere' }}>{p.caption.slice(0, 120)}</span>}
              </div>
              {p.status === 'published' && p.permalink && (
                <a className="btn btn-sm" href={p.permalink} target="_blank" rel="noopener noreferrer">Ver post</a>
              )}
              {p.status === 'failed' && retry && (
                <button type="button" className="btn btn-sm" disabled={busy === p.id} onClick={() => again(p.id)}>Tentar de novo</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
