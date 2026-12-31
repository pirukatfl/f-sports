/** A maquete da página inicial (FS-18): quadra de futsal e bonecos de blocos, arte própria. Cor chapada por face,
 *  sem sombra projetada (DESIGN.md). Só desenha quando alguma coisa muda. Carregado por import() só em `/`. */
import {
  BoxGeometry, CircleGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, SphereGeometry, Vector3, WebGLRenderer,
  type BufferGeometry, type Material,
} from 'three';
import { PARTIDA_ART } from '../crown-art';
import { MVP, PLAYERS, STEPS, pose, type Shirt, type Teams } from './story';

const SHIRTS: Record<Shirt, string> = { home: '#dc2626', away: '#1d6ef2', rest: '#e2e8f0', host: '#00a46c' };
const SKINS = ['#f1c7a3', '#c98d63', '#8d5a3b', '#e0ac82', '#6b4330'];
const HAIRS = ['#1c1412', '#4a2c17', '#0f172a', '#b7791f'];
const COURT = '#17306b';
const LINE = '#dbeafe';
const INK = '#0f172a';
const CROWN_COLORS: Record<string, string> = { o: INK, g: '#f5b301', s: '#b7791f', j: '#dc2626' };
// Alvo e direção da câmera em cada passo: [x, z, meia-largura, meia-profundidade, giro, altura].
const VIEWS: [number, number, number, number, number, number][] = [
  [0, 0.3, 10, 5.6, 0.34, 0.72],
  [0, 0, 9.6, 5.6, -0.3, 0.8],
  [0, 1.2, 7, 5.6, 0, 0.9],
  [0, 0.3, 10, 5.6, 0.12, 1.02],
  [0, 0.4, 5.8, 4.6, -0.16, 0.5],
];

export type View = { width: number; height: number; /** Pixels à esquerda cobertos pelo texto. */ inset: number };

export function createCourt(canvas: HTMLCanvasElement, teams: Teams) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 1, 200);
  scene.add(new HemisphereLight('#ffffff', '#8fa3c8', 2.1));
  const sun = new DirectionalLight('#ffffff', 1.3);
  sun.position.set(6, 12, 8);
  scene.add(sun);

  const geometries = new Map<string, BufferGeometry>();
  const materials = new Map<string, Material>();
  const box = (w: number, h: number, d: number) => {
    const key = `b${w},${h},${d}`;
    if (!geometries.has(key)) geometries.set(key, new BoxGeometry(w, h, d));
    return geometries.get(key)!;
  };
  const lambert = (color: string) => {
    if (!materials.has(color)) materials.set(color, new MeshLambertMaterial({ color }));
    return materials.get(color)!;
  };
  const basic = (color: string) => {
    const key = `flat${color}`;
    if (!materials.has(key)) materials.set(key, new MeshBasicMaterial({ color }));
    return materials.get(key)!;
  };
  const add = (parent: Scene | Group, geometry: BufferGeometry, material: Material, x: number, y: number, z: number) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const flat = (w: number, d: number, color: string, x: number, z: number, y = 0.011) => {
    const g = new PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    geometries.set(`p${geometries.size}`, g);
    add(scene, g, basic(color), x, y, z);
  };
  const ring = (inner: number, outer: number, color: string, x: number, z: number, start = 0, length = Math.PI * 2) => {
    const g = new RingGeometry(inner, outer, 48, 1, start, length);
    g.rotateX(-Math.PI / 2);
    geometries.set(`r${geometries.size}`, g);
    add(scene, g, basic(color), x, 0.012, z);
  };

  // Laje da quadra, linhas do futsal, gols e banco.
  add(scene, box(21.2, 0.7, 11.2), lambert(COURT), 0, -0.35, 0);
  add(scene, box(21.6, 0.5, 11.6), lambert(INK), 0, -0.9, 0);
  for (const z of [-5, 5]) flat(20.1, 0.12, LINE, 0, z);
  for (const x of [-10, 0, 10]) flat(0.12, 10, LINE, x, 0);
  ring(1.5, 1.62, LINE, 0, 0);
  ring(3, 3.12, LINE, -10, 0, -Math.PI / 2, Math.PI);
  ring(3, 3.12, LINE, 10, 0, Math.PI / 2, Math.PI);
  for (const x of [-10.2, 10.2]) {
    for (const z of [-1.5, 1.5]) add(scene, box(0.18, 1.7, 0.18), lambert('#ffffff'), x, 0.85, z);
    add(scene, box(0.18, 0.18, 3.18), lambert('#ffffff'), x, 1.7, 0);
  }
  add(scene, box(5, 0.25, 0.8), lambert('#c68642'), 0, -0.1, 6.3);

  const circle = new CircleGeometry(0.62, 20);
  circle.rotateX(-Math.PI / 2);
  geometries.set('foot', circle);

  const players = Array.from({ length: PLAYERS }, (_, i) => {
    const group = new Group();
    const body = new Group();
    const shirt = new MeshLambertMaterial({ color: SHIRTS.rest });
    materials.set(`shirt${i}`, shirt);
    const skin = lambert(SKINS[i % SKINS.length]);
    for (const x of [-0.19, 0.19]) {
      add(body, box(0.26, 0.55, 0.3), skin, x, 0.42, 0);
      add(body, box(0.3, 0.18, 0.42), lambert(INK), x, 0.09, 0.05);
    }
    add(body, box(0.74, 0.28, 0.44), lambert(INK), 0, 0.78, 0);
    add(body, box(0.8, 0.72, 0.46), shirt, 0, 1.28, 0);
    for (const x of [-0.52, 0.52]) {
      add(body, box(0.2, 0.3, 0.26), shirt, x, 1.49, 0);
      add(body, box(0.18, 0.4, 0.2), skin, x, 1.14, 0);
    }
    add(body, box(0.66, 0.6, 0.6), skin, 0, 1.96, 0);
    add(body, box(0.72, 0.2, 0.68), lambert(HAIRS[i % HAIRS.length]), 0, 2.32, -0.02);
    add(body, box(0.72, 0.34, 0.14), lambert(HAIRS[i % HAIRS.length]), 0, 2.05, -0.32);
    for (const x of [-0.15, 0.15]) add(body, box(0.09, 0.11, 0.02), basic(INK), x, 1.98, 0.31);
    group.add(body);
    add(group, circle, basic('#e2e8f0'), 0, 0.02, 0).scale.setScalar(0.9);
    const mark = add(group, box(0.42, 0.42, 0.42), basic('#34d399'), 0, 3.1, 0);
    const pedestal = add(group, box(1.4, 1, 1.4), lambert('#f5b301'), 0, -0.5, 0);
    scene.add(group);
    return { group, body, shirt, mark, pedestal };
  });

  const ball = add(scene, new SphereGeometry(0.34, 14, 10), lambert('#ffffff'), 0, 0.34, 0);
  geometries.set('ball', ball.geometry);
  for (const [x, y, z] of [[0, 0.3, 0], [0.26, -0.05, 0.16], [-0.2, 0.04, 0.24], [0.04, 0.02, -0.31]]) {
    add(ball as unknown as Group, box(0.16, 0.16, 0.16), basic(INK), x, y, z);
  }

  // A coroa do MVP é a mesma pixel art do app, um bloco por célula.
  const crown = new Group();
  PARTIDA_ART.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (CROWN_COLORS[cell]) add(crown, box(0.085, 0.085, 0.14), basic(CROWN_COLORS[cell]), (x - 7.5) * 0.085, (4.5 - y) * 0.085, 0);
    });
  });
  scene.add(crown);

  let view: View = { width: 1, height: 1, inset: 0 };
  let current = teams;
  const target = new Vector3();
  const corner = new Vector3();
  const color = new Color();
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;

  /** Distância que faz o alvo caber na área livre, para qualquer formato de tela. */
  function frame(v: number[], sway: number, lift: number) {
    const [cx, cz, halfWidth, hd, yaw0, pitch0] = v;
    // Com o texto ao lado, a quadra não pode passar por baixo dele: nada de aproximar demais.
    const hw = view.inset > 0 ? Math.max(halfWidth, 9.4) : halfWidth;
    const narrow = view.width / view.height < 1.35;
    // Em tela estreita a quadra gira para entrar em diagonal e ficar maior.
    const yaw = yaw0 + (narrow ? 0.5 : 0) + sway;
    const pitch = pitch0 + (narrow ? 0.1 : 0) + lift;
    const dir = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    target.set(cx, 0.6, cz);
    const limit = ((view.width - view.inset) / view.width) * 0.96;
    let distance = 30;
    for (let n = 0; n < 4; n++) {
      camera.position.copy(dir).multiplyScalar(distance).add(target);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      let worst = 0;
      for (const x of [-hw, hw]) {
        for (const z of [-hd, hd]) {
          for (const y of [-0.6, 2.4]) {
            corner.set(cx + x, y, cz + z).project(camera);
            // O deslocamento da janela já vai na projeção: desconta para medir em volta do centro da área livre.
            worst = Math.max(worst, Math.abs(corner.x - view.inset / view.width) / limit, Math.abs(corner.y) / 0.94);
          }
        }
      }
      distance *= worst;
    }
  }

  return {
    resize(next: View) {
      view = next;
      renderer.setSize(next.width, next.height, false);
      camera.aspect = next.width / next.height;
      if (next.inset > 0) camera.setViewOffset(next.width, next.height, -next.inset / 2, 0, next.width, next.height);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    },
    setTeams(next: Teams) {
      current = next;
    },
    /** Desenha o instante `progress` (0..4). `shuffle` 0..1 mistura o sorteio anterior com o novo; `time` move o que
     *  fica vivo; `look` é o ponteiro (-1..1), só no computador. */
    draw(progress: number, { previous, shuffle = 1, time = 0, look = [0, 0] }: { previous?: Teams; shuffle?: number; time?: number; look?: [number, number] }) {
      const from = Math.min(STEPS - 1, Math.floor(progress));
      const to = Math.min(STEPS - 1, from + 1);
      const t = progress - from;
      const ease = t * t * (3 - 2 * t);
      players.forEach((p, i) => {
        const at = (step: number) => {
          const next = pose(step, i, current);
          if (step !== 3 || shuffle >= 1 || !previous) return next;
          const old = pose(step, i, previous);
          return { ...next, x: mix(old.x, next.x, shuffle), z: mix(old.z, next.z, shuffle), y: Math.sin(shuffle * Math.PI) * (old.x === next.x ? 0 : 1.6) };
        };
        const a = at(from);
        const b = at(to);
        const x = mix(a.x, b.x, ease);
        const z = mix(a.z, b.z, ease);
        const moving = Math.hypot(b.x - a.x, b.z - a.z) > 0.1 && t > 0.02 && t < 0.98;
        const y = mix(a.y, b.y, ease);
        p.group.position.set(x, y, z);
        const turn = Math.atan2(Math.sin(b.face - a.face), Math.cos(b.face - a.face));
        p.group.rotation.y = moving ? Math.atan2(b.x - a.x, b.z - a.z) : a.face + turn * ease;
        // Passinho enquanto anda; respiração quando parado.
        p.body.position.y = moving ? Math.abs(Math.sin(progress * 24 + i)) * 0.22 : Math.sin(time * 2.4 + i * 1.7) * 0.03;
        p.shirt.color.set(SHIRTS[a.shirt]).lerp(color.set(SHIRTS[b.shirt]), ease);
        const mark = ease < 0.5 ? a.mark : b.mark;
        p.mark.visible = mark !== 'none';
        p.mark.material = basic(mark === 'wait' ? '#f59e0b' : '#10b981');
        p.mark.rotation.y = time * 1.6 + i;
        p.mark.scale.setScalar(Math.abs(ease - 0.5) * 2);
        p.pedestal.visible = i === MVP && progress > 3 && y > 0.02; // no sorteio eles só pulam
        p.pedestal.scale.y = Math.max(y, 0.02);
        p.pedestal.position.y = -y / 2;
      });
      // A bola: no meio na capa, no pé de quem organiza no link, fora de cena na lista.
      const BALL: [number, number, number][] = [[0, 0, 1], [0.7, 0.7, 1], [0, 4, 0], [0, 0, 1], [1.5, 2.4, 1]];
      const [ax, az, as] = BALL[from];
      const [bx, bz, bs] = BALL[to];
      ball.position.set(mix(ax, bx, ease), 0.34 + Math.abs(Math.sin(time * 3)) * 0.12, mix(az, bz, ease));
      ball.scale.setScalar(Math.max(0.001, mix(as, bs, ease)));
      ball.rotation.y = progress * 3;
      const king = players[MVP].group.position;
      const won = Math.max(0, progress - 3);
      crown.visible = won > 0.05;
      crown.position.set(king.x, king.y + 3.05 + (1 - won) * 2.5 + Math.sin(time * 2) * 0.06, king.z);
      crown.rotation.y = Math.sin(time * 1.2) * 0.35;

      const v = VIEWS[from].map((n, k) => mix(n, VIEWS[to][k], ease));
      frame(v, look[0] * 0.09, look[1] * 0.05);
      renderer.render(scene, camera);
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
    },
  };
}
