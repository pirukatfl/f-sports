'use client';

import { useState } from 'react';
import { Pitch } from '@/components/Pitch';
import { TeamFormationForm, type FormationDraft } from '@/components/TeamFormationForm';
import { teamPreviewLabel } from '@/lib/formation';
import type { Player, SportConfig } from '@/lib/types';
import { saveTeamFormation } from './actions';

/** Seção 01: o mesmo formulário do dono, sem cancelar (fica sempre aberto), com a prévia do campinho abaixo. */
export function TeamFormationEditor({
  teamId,
  config,
  sportFormation,
  players,
}: {
  teamId: string;
  /** Esporte já com a formação do time (teamConfig). */
  config: SportConfig;
  sportFormation: string;
  players: Player[];
}) {
  const [draft, setDraft] = useState<FormationDraft>({ lines: config.lines, valid: true });
  const [saved, setSaved] = useState('');

  return (
    <>
      <TeamFormationForm
        current={config.formation}
        sportFormation={sportFormation}
        goalkeeper={config.goalkeeper}
        starters={config.starters}
        players={players}
        save={(form) => saveTeamFormation(teamId, form)}
        onDraft={(next) => {
          setDraft(next);
          setSaved('');
        }}
        onSaved={setSaved}
        submitClassName="btn btn-accent btn-block"
      />
      {/* Região sempre montada: um role="status" que já nasce com texto costuma não ser lido. */}
      <div role="status" aria-live="polite">{saved && <p className="alert ok">{saved}</p>}</div>
      <div className="stack-xs">
        <span className="label muted">Prévia</span>
        {/* Formação inválida: fica o último desenho válido, apagado. */}
        <div style={draft.valid ? undefined : { opacity: 0.5 }}>
          <Pitch
            lines={draft.lines}
            goalkeeper={config.goalkeeper}
            shape={config.shape}
            suggest={{}}
            players={players}
            label={teamPreviewLabel(draft.lines, config.goalkeeper, 'admin')}
          />
        </div>
      </div>
    </>
  );
}
