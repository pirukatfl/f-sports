'use client';

import { createContext, useContext, useEffect, useState } from 'react';

type Stage = { active: boolean; set: (on: boolean) => void };
const StageContext = createContext<Stage>({ active: false, set: () => {} });

/** Liga o sorteio e a escalação do time: com um sorteio na tela, o campinho é o dele e o da escalação fica escondido. */
export function DrawStageProvider({ children }: { children: React.ReactNode }) {
  const [active, set] = useState(false);
  return <StageContext.Provider value={{ active, set }}>{children}</StageContext.Provider>;
}

/** O sorteio avisa se tem um sorteio na tela (salvo ou prévia). */
export function useDrawOnStage(on: boolean) {
  const { set } = useContext(StageContext);
  useEffect(() => {
    set(on);
    return () => set(false);
  }, [on, set]);
}

/** Esconde o que está dentro enquanto há um sorteio na tela. Só `hidden`: o estado da escalação não se perde. */
export function HideWhenDrawing({ children }: { children: React.ReactNode }) {
  const { active } = useContext(StageContext);
  return <div hidden={active}>{children}</div>;
}
