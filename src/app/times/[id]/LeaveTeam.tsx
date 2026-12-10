'use client';

import { ConfirmInline } from '@/components/ConfirmInline';
import { leaveTeam } from '../actions';

export function LeaveTeam({ teamId, teamName }: { teamId: string; teamName: string }) {
  return (
    <ConfirmInline
      trigger="Sair do time"
      question={`Sair do ${teamName}? Você sai do elenco e, para voltar, precisa entrar de novo por um link de convite.`}
      confirmLabel="Sair do time"
      cancelLabel="Ficar no time"
      pendingLabel="Saindo…"
      groupLabel={`Confirmar saída do ${teamName}`}
      onConfirm={async () => {
        // Em caso de sucesso a action redireciona (o roteador navega); só volta aqui no erro.
        const res = await leaveTeam(teamId);
        return res?.error;
      }}
    />
  );
}
