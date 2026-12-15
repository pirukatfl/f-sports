'use client';

import { ConfirmInline } from '@/components/ConfirmInline';
import { deleteTeamQuestion, deleteTeamText } from '@/lib/admin-text';
import { deleteTeam } from './actions';

/**
 * Cartão "Apagar time" [P D-06], o último da aba Time. O que se perde e o que fica está sempre na tela, antes de
 * qualquer toque; a única saída é ConfirmInline, com o foco em "Manter time". Dando certo, a action redireciona para
 * /admin/times e este componente nem volta; só volta no erro, e o texto fica no cartão.
 */
export function DeleteTeam({ teamId, teamName, players }: { teamId: string; teamName: string; players: number }) {
  return (
    <section className="card strong" style={{ gap: 'var(--gm)' }}>
      <h2 className="label muted">Apagar time</h2>
      <p>{deleteTeamText(players)}</p>
      <ConfirmInline
        tall
        trigger="Apagar time"
        question={deleteTeamQuestion(teamName)}
        confirmLabel="Apagar time"
        cancelLabel="Manter time"
        pendingLabel="Apagando…"
        groupLabel={`Confirmar a exclusão do ${teamName}`}
        onConfirm={async () => {
          const r = await deleteTeam(teamId);
          return r?.msg;
        }}
      />
    </section>
  );
}
