'use client';

import { useState } from 'react';
import { MediaSheet } from '@/components/MediaSheet';
import { duration, groupMedia, type MediaActions, type MediaGame, type MediaItem } from '@/lib/media';

type Props = {
  teamId: string;
  items: MediaItem[];
  games: MediaGame[];
  /** Id de quem está olhando; `manage` = dono, administrador do time ou admin (quem manda de verdade é o banco). */
  me: string | null;
  manage: boolean;
  actions: MediaActions;
};

export function MediaGrid({ teamId, items, games, me, manage, actions }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const groups = groupMedia(items, games);
  const ordered = groups.flatMap((g) => g.items);
  const at = ordered.findIndex((i) => i.id === openId);

  return (
    <div className="stack">
      {groups.map((g) => (
        <section key={g.key} className="stack-xs">
          <h2 className="label accent">{g.title}</h2>
          <ul className="album">
            {g.items.map((item, i) => (
              <li key={item.id} style={{ '--i': i } as React.CSSProperties}>
                <button
                  type="button"
                  aria-label={`${item.kind === 'photo' ? 'Foto' : 'Vídeo'} de ${item.byName}${item.caption ? `: ${item.caption}` : ''}`}
                  onClick={() => setOpenId(item.id)}
                >
                  {item.thumb || item.url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- endereço assinado, muda a cada leitura
                    <img src={item.thumb ?? item.url ?? ''} alt="" loading="lazy" />
                  ) : (
                    <span className="label">Vídeo</span>
                  )}
                  {item.kind === 'video' && <span className="tag tag-dark">▶ {duration(item.seconds ?? 0)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {at >= 0 && (
        <MediaSheet
          key={ordered[at].id}
          teamId={teamId}
          item={ordered[at]}
          games={games}
          canEdit={manage || ordered[at].by === me}
          actions={actions}
          onPrev={at > 0 ? () => setOpenId(ordered[at - 1].id) : null}
          onNext={at < ordered.length - 1 ? () => setOpenId(ordered[at + 1].id) : null}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}
