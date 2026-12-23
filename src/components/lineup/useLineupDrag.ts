'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { edgeStep, parseDrop, passed, type DragSource, type DropTarget } from '@/lib/drag';

type Gesture = {
  id: string;
  from: number | null;
  pid: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  /** toque = ainda não andou 8px; cancelado = Esc, com o dedo ainda na tela. */
  phase: 'toque' | 'arraste' | 'cancelado';
  listeners: AbortController;
  frame: number;
};

/**
 * Arrastar jogadores com mouse, toque ou caneta (D-03, Pointer Events). Só o gesto: quem salva é o onDrop.
 * Os ouvintes ficam no document, e não na origem, para o arraste terminar mesmo se a origem sair da tela.
 */
export function useLineupDrag({
  disabled,
  onStart,
  onDrop,
}: {
  disabled: boolean;
  onStart: () => void;
  /** `bench` só vem no sorteio, ao soltar no banco de um dos times (1 = A, 2 = B). */
  onDrop: (id: string, slot: number | null, bench?: 1 | 2) => void;
}) {
  const [drag, setDrag] = useState<{ id: string; from: number | null } | null>(null);
  const [over, setOver] = useState<DropTarget | null>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  // Engole o clique que o navegador dispara depois de um arraste.
  const swallow = useRef(false);

  // O gesto atravessa vários renders: chama sempre a versão mais recente.
  const latest = useRef({ onStart, onDrop });
  useEffect(() => {
    latest.current = { onStart, onDrop };
  });

  function place() {
    const g = gesture.current;
    if (g && ghostRef.current) {
      ghostRef.current.style.transform = `translate(${g.x}px, ${g.y - 24}px) translate(-50%, -100%)`;
    }
  }
  // O fantasma só existe depois do início: posiciona antes da primeira pintura.
  useLayoutEffect(place, [drag]);

  // Com a captura o alvo do evento é sempre a origem: procura pelo ponto.
  function hit(g: Gesture) {
    const el = document.elementFromPoint(g.x, g.y)?.closest<HTMLElement>('[data-drop]');
    return parseDrop(el?.dataset.drop, g.from);
  }

  function track(g: Gesture) {
    place();
    setOver(hit(g));
  }

  function start(g: Gesture) {
    g.phase = 'arraste';
    document.documentElement.classList.add('dragging');
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape' || g.phase !== 'arraste') return;
        e.stopPropagation();
        g.phase = 'cancelado';
        stop(g);
      },
      { capture: true, signal: g.listeners.signal },
    );
    latest.current.onStart();
    setDrag({ id: g.id, from: g.from });
    scroll(g);
  }

  /** Um quadro do arraste: rola perto das bordas e confere o alvo de novo, porque a página anda sob o dedo parado. */
  function scroll(g: Gesture) {
    const bar = document.querySelector<HTMLElement>('.bottomnav')?.offsetHeight ?? 0;
    const step = edgeStep(g.y, window.innerHeight, bar);
    if (step !== 0) window.scrollBy(0, step);
    track(g);
    g.frame = requestAnimationFrame(() => scroll(g));
  }

  /** Tira tudo que o arraste ativo pôs na tela. */
  function stop(g: Gesture) {
    cancelAnimationFrame(g.frame);
    document.documentElement.classList.remove('dragging');
    swallow.current = true;
    setDrag(null);
    setOver(null);
  }

  /** O ponteiro soltou (ou se perdeu). Pode ser chamada duas vezes: lostpointercapture vem logo depois de pointerup. */
  function release(g: Gesture, drop: boolean) {
    if (gesture.current !== g) return;
    const target = drop && g.phase === 'arraste' ? hit(g) : null;
    gesture.current = null;
    g.listeners.abort();
    if (g.phase === 'toque') return; // o clique normal seleciona
    if (g.phase === 'arraste') stop(g);
    // O clique vem antes deste timer; se não vier (origem desabilitada), o próximo toque não pode ser engolido.
    setTimeout(() => {
      swallow.current = false;
    }, 0);
    if (target === 'bancoA' || target === 'bancoB') latest.current.onDrop(g.id, null, target === 'bancoA' ? 1 : 2);
    else if (target !== null) latest.current.onDrop(g.id, target === 'banco' ? null : target);
  }

  function down(e: React.PointerEvent<HTMLElement>, id: string, from: number | null) {
    swallow.current = false;
    if (disabled || gesture.current || !e.isPrimary || e.button !== 0) return;
    const source = e.currentTarget;
    const { pointerId: pid, clientX: x, clientY: y } = e;
    source.setPointerCapture(pid);
    const listeners = new AbortController();
    const g: Gesture = { id, from, pid, x0: x, y0: y, x, y, phase: 'toque', listeners, frame: 0 };
    gesture.current = g;

    function on(type: 'pointermove' | 'pointerup' | 'pointercancel' | 'lostpointercapture', run: (ev: PointerEvent) => void) {
      document.addEventListener(
        type,
        (ev) => {
          if (ev.pointerId !== pid) return;
          // O navegador pode trocar a captura implícita do toque pela nossa: só conta quando a perdemos de fato.
          if (type === 'lostpointercapture' && source.hasPointerCapture(pid)) return;
          if (type === 'pointermove' || type === 'pointerup') {
            g.x = ev.clientX;
            g.y = ev.clientY;
          }
          run(ev);
        },
        { signal: listeners.signal },
      );
    }
    on('pointermove', (ev) => {
      // Nada apertado: o pointerup se perdeu (ex.: menu aberto por Ctrl+clique no Mac). O gesto acaba sem soltar ninguém.
      if (ev.buttons === 0) return release(g, false);
      if (g.phase === 'toque' && passed(g.x - g.x0, g.y - g.y0)) start(g);
      if (g.phase === 'arraste') track(g);
    });
    on('pointerup', () => release(g, true));
    on('pointercancel', () => release(g, false));
    on('lostpointercapture', () => release(g, false));
  }

  // Saiu da página no meio do gesto: nada pode ficar preso.
  useEffect(
    () => () => {
      const g = gesture.current;
      if (!g) return;
      gesture.current = null;
      g.listeners.abort();
      cancelAnimationFrame(g.frame);
      document.documentElement.classList.remove('dragging');
    },
    [],
  );

  const sourceProps: DragSource = (id, from) => ({ onPointerDown: (e) => down(e, id, from) });

  return {
    drag,
    over,
    ghostRef,
    sourceProps,
    /** Vai na section que contém as origens. */
    boardProps: {
      onClickCapture: (e: React.MouseEvent) => {
        if (!swallow.current) return;
        swallow.current = false;
        e.preventDefault();
        e.stopPropagation();
      },
      // O arraste nativo de imagem mandaria pointercancel e mataria o gesto.
      onDragStart: (e: React.DragEvent) => e.preventDefault(),
    },
  };
}
