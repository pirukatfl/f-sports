'use client';

import { ConfirmInline } from '@/components/ConfirmInline';
import { useToast } from '@/components/Toaster';
import { dayLabel } from '@/lib/mvp';
import { VIBES } from '@/lib/vibes';
import { deleteVibe } from './actions';

export type AdminVibe = { game_id: string; day: string; voter_id: string; voter: string; rated_id: string; rated: string; vibe: number };

/** Moderação da nota rápida: único lugar do app que diz quem deu cada uma. */
export function VibesSection({ teamId, vibes }: { teamId: string; vibes: AdminVibe[] }) {
  const toast = useToast();
  if (vibes.length === 0) return null;
  return (
    <section className="section roomy" aria-label="Notas rápidas">
      <div className="stack" style={{ maxWidth: 960, width: '100%' }}>
        <h2 className="headline-md">Notas rápidas</h2>
        <details className="fold">
          <summary>
            <span className="label">{`${vibes.length} ${vibes.length === 1 ? 'nota' : 'notas'} nos últimos jogos`}</span>
          </summary>
          <ul className="list">
            {vibes.map((v) => {
              const what = `${v.voter} em ${v.rated}`;
              return (
                <li key={`${v.game_id}:${v.voter_id}:${v.rated_id}`} className="entry">
                  <span style={{ overflowWrap: 'anywhere', minWidth: 0 }}>{`${dayLabel(v.day)}: ${v.voter} deu "${VIBES[v.vibe - 1]?.label}" para ${v.rated}`}</span>
                  <ConfirmInline
                    tall
                    trigger="Apagar nota"
                    triggerLabel={`Apagar a nota de ${what}`}
                    question={`Apagar a nota de ${what}?`}
                    confirmLabel="Apagar nota"
                    cancelLabel="Cancelar"
                    pendingLabel="Apagando…"
                    groupLabel={`Confirmar: apagar a nota de ${what}`}
                    onConfirm={async () => {
                      const r = await deleteVibe(teamId, v.game_id, v.voter_id, v.rated_id);
                      if (!r.ok) return r.msg;
                      toast.success(r.msg);
                    }}
                  />
                </li>
              );
            })}
          </ul>
        </details>
      </div>
    </section>
  );
}
