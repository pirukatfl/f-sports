/** Campinho e boneco em 3D (FS-19): a mesma maquete da página inicial (blocos, cor chapada, sem sombra projetada),
 *  agora nas quadras do app. A foto do perfil vira o rosto do boneco. Carregado por import() só onde há jogador. */
import {
  BoxGeometry, CircleGeometry, Group, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer,
  type BufferGeometry, type Material, type Texture,
} from 'three';
import { PARTIDA_ART } from '../crown-art';
import { COURT_COLORS, courtPrims, courtSize, worldOf } from './pitch-layout';
import { shapeOf } from '../courts';

const SKINS = ['#f1c7a3', '#c98d63', '#8d5a3b', '#e0ac82', '#6b4330'];
const HAIRS = ['#1c1412', '#4a2c17', '#0f172a', '#b7791f'];
const INK = '#0f172a';
/** Elevação da câmera do campinho (o campinho é sempre em pé, ataque para cima). */
const PITCH = 0.9;
const CROWN_COLORS: Record<string, string> = { o: INK, g: '#f5b301', s: '#b7791f', j: '#dc2626' };
export const SHIRT = { home: '#dc2626', away: '#1d6ef2', solo: '#dc2626', soloAlt: '#1d6ef2' } as const;

export type Figure3D = {
  /** Posição no campinho de CSS, em %. */
  x: number;
  y: number;
  side: 'home' | 'away' | 'solo';
  /** Endereço da foto de perfil; sem ele o boneco tem rosto desenhado. */
  photo: string | null;
  crown: boolean;
  /** Vaga vazia: só a marca no chão. */
  vacant: boolean;
  /** Dá o tom da pele e do cabelo (estável por pessoa). */
  seed: number;
};

/** Peças comuns: geometrias e materiais guardados para não repetir; `dispose` solta tudo. */
function kit() {
  const geometries = new Map<string, BufferGeometry>();
  const materials = new Map<string, Material>();
  const textures = new Map<string, Texture | null>();
  const loader = new TextureLoader();
  loader.setCrossOrigin('anonymous');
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
  const own = <T extends BufferGeometry>(g: T) => {
    geometries.set(`own${geometries.size}`, g);
    return g;
  };
  const add = (parent: Scene | Group, geometry: BufferGeometry, material: Material | Material[], x: number, y: number, z: number) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  /** Foto como textura; `null` se não carregar (sem CORS, sem rede): o boneco fica com o rosto desenhado. */
  const photo = (url: string) =>
    new Promise<Texture | null>((resolve) => {
      if (textures.has(url)) return resolve(textures.get(url)!);
      loader.load(
        url,
        (t) => {
          t.colorSpace = SRGBColorSpace;
          textures.set(url, t);
          resolve(t);
        },
        undefined,
        () => resolve(null),
      );
    });
  return {
    box, lambert, basic, own, add, photo,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t?.dispose());
    },
  };
}
type Kit = ReturnType<typeof kit>;

/** O boneco de blocos, com cabeça grande: a foto cobre a face da frente (+z). */
function figure(k: Kit, shirtColor: string, seed: number) {
  const group = new Group();
  const skin = k.lambert(SKINS[seed % SKINS.length]);
  const hair = k.lambert(HAIRS[seed % HAIRS.length]);
  const shirt = k.lambert(shirtColor);
  for (const x of [-0.19, 0.19]) {
    k.add(group, k.box(0.26, 0.55, 0.3), skin, x, 0.42, 0);
    k.add(group, k.box(0.3, 0.18, 0.42), k.lambert(INK), x, 0.09, 0.05);
  }
  k.add(group, k.box(0.74, 0.28, 0.44), k.lambert(INK), 0, 0.78, 0);
  k.add(group, k.box(0.8, 0.72, 0.46), shirt, 0, 1.28, 0);
  for (const x of [-0.52, 0.52]) {
    k.add(group, k.box(0.2, 0.3, 0.26), shirt, x, 1.49, 0);
    k.add(group, k.box(0.18, 0.4, 0.2), skin, x, 1.14, 0);
  }
  // Cabeça: 6 faces; a da frente (índice 4) recebe a foto.
  const head = k.add(group, k.box(0.92, 0.92, 0.8), [skin, skin, skin, skin, skin, skin], 0, 2.2, 0);
  k.add(group, k.box(0.98, 0.18, 0.86), hair, 0, 2.7, -0.02);
  k.add(group, k.box(0.98, 0.5, 0.14), hair, 0, 2.4, -0.4);
  const eyes = new Group();
  for (const x of [-0.2, 0.2]) k.add(eyes, k.box(0.11, 0.14, 0.02), k.basic(INK), x, 2.22, 0.41);
  k.add(eyes, k.box(0.3, 0.06, 0.02), k.basic(INK), 0, 1.98, 0.41);
  group.add(eyes);
  const setPhoto = async (url: string | null) => {
    const texture = url ? await k.photo(url) : null;
    const faces = head.material as Material[];
    faces[4] = texture ? new MeshBasicMaterial({ map: texture }) : skin;
    eyes.visible = !texture;
  };
  return { group, setPhoto };
}

function crownMesh(k: Kit) {
  const crown = new Group();
  PARTIDA_ART.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (CROWN_COLORS[cell]) k.add(crown, k.box(0.1, 0.1, 0.16), k.basic(CROWN_COLORS[cell]), (x - 7.5) * 0.1, (4.5 - y) * 0.1, 0);
    });
  });
  return crown;
}

function lights(scene: Scene) {
  scene.add(new HemisphereLight('#ffffff', '#8fa3c8', 2.1));
  const sun = new DirectionalLight('#ffffff', 1.3);
  sun.position.set(6, 12, 8);
  scene.add(sun);
}

function renderer(canvas: HTMLCanvasElement) {
  const r = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  return r;
}

/** Quadra com os jogadores. `redraw` só quando algo muda: não há laço de animação. */
export function createPitch(canvas: HTMLCanvasElement, opts: { shape: string; two: boolean; figures: Figure3D[]; /** Banco de reservas: só o piso, na medida dada (x = linhas, z = colunas), sem traços de quadra. */ plain?: { length: number; width: number } }) {
  const gl = renderer(canvas);
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 1, 300);
  lights(scene);
  const k = kit();
  const shape = shapeOf(opts.shape);
  const size = opts.plain ?? courtSize(shape);
  const colors = COURT_COLORS[shape];
  const hl = size.length / 2;
  const hw = size.width / 2;
  const lineMat = k.basic(colors.line);
  const flatPlane = (w: number, d: number, x: number, z: number, y = 0.011) => {
    const g = k.own(new PlaneGeometry(w, d));
    g.rotateX(-Math.PI / 2);
    k.add(scene, g, lineMat, x, y, z);
  };

  k.add(scene, k.box(size.length + 1, 0.7, size.width + 1), k.lambert(colors.floor), 0, -0.35, 0);
  k.add(scene, k.box(size.length + 1.6, 0.5, size.width + 1.6), k.lambert(INK), 0, -0.9, 0);
  for (const p of opts.plain ? [] : courtPrims(shape, opts.two)) {
    if (p.k === 'rect') flatPlane(p.w, p.d, p.x, p.z);
    else if (p.k === 'ring') {
      const g = k.own(new RingGeometry(p.r - 0.06, p.r + 0.06, 48, 1, p.start, p.len));
      g.rotateX(-Math.PI / 2);
      k.add(scene, g, lineMat, p.x, 0.012, p.z);
    } else {
      k.add(scene, k.box(0.12, 1.6, size.width), k.lambert('#ffffff'), p.x, 0.8, 0);
    }
  }

  // Bonecos encolhem quando as vagas ficam apertadas (muitas colunas, dois times no mesmo campo): nunca um por cima do outro.
  const at = opts.figures.map((f) => worldOf(f.x, f.y, size));
  const xs = [...new Set(at.map(([x]) => Math.round(x * 100)))].sort((a, b) => a - b).map((n) => n / 100);
  let gapX = Infinity;
  for (let i = 1; i < xs.length; i++) gapX = Math.min(gapX, xs[i] - xs[i - 1]);
  let gapZ = Infinity;
  for (const x of xs) {
    const zs = at.filter(([ax]) => Math.abs(ax - x) < 0.02).map(([, z]) => z).sort((a, b) => a - b);
    for (let i = 1; i < zs.length; i++) gapZ = Math.min(gapZ, zs[i] - zs[i - 1]);
  }
  const scale = Math.max(0.5, Math.min(1, (gapX * Math.tan(PITCH)) / 2.9, gapZ * 0.72));
  const circle = k.own(new CircleGeometry(0.62, 20));
  circle.rotateX(-Math.PI / 2);
  const turning: Group[] = [];
  const feet: Vector3[] = [];
  const chests: Vector3[] = [];
  opts.figures.forEach((f, i) => {
    const [x, z] = at[i];
    if (f.vacant) {
      k.add(scene, circle, k.basic(colors.line), x, 0.02, z).scale.setScalar(0.7);
      feet.push(new Vector3(x, 0, z));
      chests.push(new Vector3(x, 0.4, z));
      return;
    }
    const shirt = f.side === 'away' ? SHIRT.away : shape === 'volei' || shape === 'basquete' ? SHIRT.soloAlt : SHIRT.home;
    const fig = figure(k, f.side === 'solo' ? shirt : f.side === 'home' ? SHIRT.home : SHIRT.away, f.seed + i);
    fig.group.position.set(x, 0, z);
    fig.group.scale.setScalar(scale);
    turning.push(fig.group);
    scene.add(fig.group);
    k.add(fig.group, circle, k.basic('#e2e8f0'), 0, 0.02, 0).scale.setScalar(0.9);
    void fig.setPhoto(f.photo).then(() => redraw());
    if (f.crown) {
      const c = crownMesh(k);
      c.position.set(x, 3.55 * scale, z);
      c.scale.setScalar(scale);
      scene.add(c);
    }
    feet.push(new Vector3(x, 0, z));
    chests.push(new Vector3(x, 1.5 * scale, z));
  });

  let width = 1;
  let height = 1;
  const target = new Vector3(0, 0.6, 0);
  const corner = new Vector3();

  function frame() {
    // Em tela de retrato o campo entra "em pé", como no campinho de CSS: o ataque sobe.
    const portrait = true; // o campinho do app é sempre em pé (o ataque sobe), em qualquer tela
    const yaw = portrait ? -Math.PI / 2 : 0;
    const pitch = PITCH;
    // Os bonecos encaram a câmera: é a cara (a foto) que a pessoa quer ver.
    for (const g of turning) g.rotation.y = portrait ? -Math.PI / 2 : 0.12;
    const dir = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    let distance = 40;
    for (let n = 0; n < 5; n++) {
      camera.position.copy(dir).multiplyScalar(distance).add(target);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      let worst = 0;
      for (const x of [-hl - 0.8, hl + 0.8]) {
        for (const z of [-hw - 0.8, hw + 0.8]) {
          for (const y of [-1.1, 3.6]) {
            corner.set(x, y, z).project(camera);
            worst = Math.max(worst, Math.abs(corner.x) / 0.97, Math.abs(corner.y) / 0.97);
          }
        }
      }
      distance *= worst;
    }
  }

  /** Onde cada boneco está na tela (px, a partir do canto da tela): para pôr o nome embaixo dele. */
  function labels() {
    camera.updateMatrixWorld();
    return feet.map((p) => {
      corner.copy(p).project(camera);
      return { left: ((corner.x + 1) / 2) * width, top: ((1 - corner.y) / 2) * height };
    });
  }
  /** Onde ficam os botões das vagas (campinho editável): no peito de cada boneco, na tela. */
  function anchors() {
    camera.updateMatrixWorld();
    return chests.map((p, i) => {
      corner.copy(p).project(camera);
      const top = ((1 - corner.y) / 2) * height;
      corner.copy(feet[i]).project(camera);
      return { left: ((corner.x + 1) / 2) * width, top, foot: ((1 - corner.y) / 2) * height - top };
    });
  }
  let onDraw: (() => void) | null = null;
  function redraw() {
    frame();
    gl.render(scene, camera);
    onDraw?.();
  }

  return {
    resize(w: number, h: number) {
      width = w;
      height = h;
      gl.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      redraw();
    },
    labels,
    anchors,
    onDraw(fn: () => void) { onDraw = fn; },
    dispose() {
      k.dispose();
      gl.dispose();
    },
  };
}

/** Um boneco só, de frente, para a prévia da foto do perfil: mostra como o rosto fica na cabeça dele. */
export function createPreview(canvas: HTMLCanvasElement) {
  const gl = renderer(canvas);
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 1, 100);
  lights(scene);
  const k = kit();
  const fig = figure(k, SHIRT.home, 0);
  scene.add(fig.group);
  camera.position.set(0, 1.9, 8.2);
  camera.lookAt(0, 1.55, 0);
  const draw = () => gl.render(scene, camera);
  return {
    resize(w: number, h: number) {
      gl.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      draw();
    },
    async setPhoto(url: string | null) {
      await fig.setPhoto(url);
      draw();
    },
    dispose() {
      k.dispose();
      gl.dispose();
    },
  };
}
