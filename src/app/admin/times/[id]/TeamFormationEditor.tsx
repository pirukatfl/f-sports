'use client';

import { useState } from 'react';
import { Pitch } from '@/components/Pitch';
import { NO_DRAFT, TeamFormationForm, type FormationDraft, type FormationGame } from '@/components/TeamFormationForm';
import { teamPreviewLabel } from '@/lib/formation';
import type { Player, SportConfig } from '@/lib/types';
import { saveTeamFormation } from './actions';

/** Seção 01: o mesmo formulário do dono, sem cancelar (fica sempre aberto), com a prévia do campinho abaixo. */
export function TeamFormationEditor({
  teamId,
  config,
  sportFormation,
  players,
  game,
}: {
  teamId: string;
  /** Esporte já com a formação do time (teamConfig). */
  config: SportConfig;
  sportFormation: string;
  players: Player[];
  /** Jogo aberto ou começado: o formulário diz como as vagas dele mudam (D-04). */
  game?: FormationGame;
}) {
  const [draft, setDraft] = useState<FormationDraft>(NO_DRAFT);
  const [saved, setSaved] = useState('');
  const lines = draft.lines ?? config.lines;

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
        onSaved={(msg) => {
          setDraft(NO_DRAFT);
          setSaved(msg);
        }}
        submitClassName="btn btn-accent btn-block"
        game={game}
      />
      {/* Região sempre montada: um role="status" que já nasce com texto costuma não ser lido. */}
      <div role="status" aria-live="polite">{saved && <p className="alert ok">{saved}</p>}</div>
      <div className="stack-xs">
        <span className="label muted">Prévia</span>
        {/* Formação inválida: fica o último desenho válido, apagado. */}
        <div style={draft.valid ? undefined : { opacity: 0.5 }}>
          <Pitch
            lines={lines}
            goalkeeper={config.goalkeeper}
            shape={config.shape}
            suggest={{}}
            players={players}
            label={teamPreviewLabel(lines, config.goalkeeper, 'admin')}
          />
        </div>
      </div>
    </>
  );
}
