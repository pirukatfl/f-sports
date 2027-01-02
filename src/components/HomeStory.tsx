'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { FIRST_TEAMS, STEPS, progressAt, sortTeams, type Teams } from '@/lib/scene/story';

/** Palco da página inicial (FS-18). Os textos chegam prontos do servidor (`children`, um `[data-step]` por passo);
 *  aqui só se carrega a maquete 3D depois da página e se liga a rolagem, o tamanho da tela e o "Sortear de novo".
 *  Sem WebGL, com economia de dados ou se o carregamento falhar, fica a imagem parada. */
export function HomeStory({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const host = root.current;
    const el = canvas.current;
    if (!host || !el) return;
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const stage = el.parentElement!;
    const steps = [...host.querySelectorAll<HTMLElement>('[data-step]')];
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const wide = matchMedia('(min-width: 1024px)');
    const fine = matchMedia('(hover: hover) and (pointer: fine)');
    const stop = new AbortController();
    let court: Awaited<ReturnType<typeof load>> | null = null;
    let teams: Teams = FIRST_TEAMS;
    let previous: Teams = teams;
    let shown = 0;
    let goal = 0;
    let shuffled = 0; // instante do último sorteio
    let touched = performance.now();
    let look: [number, number] = [0, 0];
    let frame = 0;
    let visible = true;
    let last = 0;

    async function load() {
      const { createCourt } = await import('@/lib/scene/court3d');
      return createCourt(el!, FIRST_TEAMS);
    }

    function read() {
      const box = stage.getBoundingClientRect();
      // Linha de leitura: no computador, o meio da tela; no celular, o meio do que sobra abaixo da cena.
      const line = wide.matches ? innerHeight / 2 : box.bottom + (innerHeight - box.bottom) / 2;
      const centers = steps.map((s) => {
        const r = s.getBoundingClientRect();
        return r.top + r.height / 2;
      });
      // O primeiro texto conta de onde está ao abrir: no topo da página o passo é sempre 0.
      goal = scrollY < 8 ? 0 : Math.min(STEPS - 1, progressAt(centers, line));
    }

    function tick(now: number) {
      frame = 0;
      if (!court || !visible || document.hidden) return;
      const delta = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      const target = still.matches ? Math.round(goal) : goal;
      shown = still.matches ? target : shown + (target - shown) * (1 - Math.exp(-delta * 9));
      if (Math.abs(target - shown) < 0.002) shown = target;
      const shuffle = still.matches || !shuffled ? 1 : Math.min(1, (now - shuffled) / 700);
      const alive = !still.matches && now - touched < 5000;
      court.draw(shown, { previous, shuffle, time: still.matches ? 0 : now / 1000, look });
      // Continua só enquanto há o que mover.
      if (shown !== target || shuffle < 1 || alive) frame = requestAnimationFrame(tick);
      else last = 0;
    }
    function wake() {
      touched = performance.now();
      if (!frame) frame = requestAnimationFrame(tick);
    }

    function measure() {
      if (!court) return;
      const { width, height } = stage.getBoundingClientRect();
      if (!width || !height) return;
      const column = steps[0]?.firstElementChild?.getBoundingClientRect().right ?? 0;
      court.resize({ width, height, inset: wide.matches ? Math.max(0, column - stage.getBoundingClientRect().left) : 0 });
      read();
      court.draw(still.matches ? Math.round(goal) : shown, { previous, time: 0, look });
      wake();
    }

    const start = () =>
      load()
        .then((c) => {
          if (stop.signal.aborted) return c.dispose();
          court = c;
          read();
          shown = goal;
          measure();
          host.dataset.live = '';
        })
        .catch(() => {}); // sem WebGL: a imagem fica
    // Depois da página pronta, para não disputar com o texto e os botões.
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 200));
    idle(start);

    const signal = stop.signal;
    addEventListener('scroll', () => { read(); wake(); }, { passive: true, signal });
    document.addEventListener('visibilitychange', wake, { signal });
    still.addEventListener('change', wake, { signal });
    stage.addEventListener('pointermove', (e) => {
      if (!fine.matches || still.matches) return;
      look = [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1];
      wake();
    }, { signal });
    el.addEventListener('webglcontextlost', () => { delete host.dataset.live; }, { signal });
    host.addEventListener('click', (e) => {
      if (!court || !(e.target as Element).closest('[data-sortear]')) return;
      previous = teams;
      teams = sortTeams(teams);
      court.setTeams(teams);
      shuffled = performance.now();
      const status = host.querySelector('[data-sorteio-status]');
      if (status) status.textContent = 'Times sorteados de novo.';
      wake();
    }, { signal });
    const sizes = new ResizeObserver(measure);
    sizes.observe(stage);
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); });
    seen.observe(host);

    return () => {
      stop.abort();
      sizes.disconnect();
      seen.disconnect();
      cancelAnimationFrame(frame);
      court?.dispose();
      delete host.dataset.live;
    };
  }, []);

  return (
    <div className="story" ref={root}>
      <div className="stage" role="img" aria-label="Maquete 3D de uma quadra de futsal com os jogadores da pelada">
        <picture>
          <source media="(min-width: 1024px)" srcSet="/inicio/quadra-larga.webp" />
          <img src="/inicio/quadra-estreita.webp" alt="" fetchPriority="high" />
        </picture>
        <canvas ref={canvas} aria-hidden="true" />
      </div>
      <div className="steps">{children}</div>
    </div>
  );
}
