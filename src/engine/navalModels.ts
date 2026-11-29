import * as THREE from 'three';
import { box, cyl, merge } from './models';
import type { PsxMaterials } from './psx/materials';
import { islandTex } from './psx/islandTextures';
import { tex } from './psx/textures';

/** Modelos navais low-poly (galeão, bote a remo, bote inflável). Todos com a proa para +z. */

/**
 * Casco "loft": estações ao longo de z, cada uma com meia-boca por altura. `half(z, y)` = meia largura,
 * `top(z)` = altura da borda. Gera os dois costados (com UV em metros) e cores por faixa de altura.
 */
export function loftHull(o: {
  z0: number;
  z1: number;
  stations: number;
  rows: number;
  half: (z: number, y: number) => number;
  top: (z: number) => number;
  bottom?: (z: number) => number;
  color?: (y: number, z: number) => THREE.Color;
}): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const S = o.stations, R = o.rows;
  for (const sideSign of [1, -1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= S; i++) {
      const z = o.z0 + ((o.z1 - o.z0) * i) / S;
      const yb = o.bottom?.(z) ?? 0, yt = o.top(z);
      for (let j = 0; j <= R; j++) {
        const y = yb + ((yt - yb) * j) / R;
        pos.push(sideSign * o.half(z, y), y, z);
        uv.push(z / 2.2, y / 2.2);
        const c = o.color?.(y, z) ?? new THREE.Color(1, 1, 1);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < S; i++)
      for (let j = 0; j < R; j++) {
        const a = base + i * (R + 1) + j, b = a + 1, c = a + R + 1, d = c + 1;
        if (sideSign > 0) idx.push(a, c, b, b, c, d);
        else idx.push(a, b, c, b, d, c);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Vela quadrada enfunada (plano subdividido e curvado para a frente). */
function squareSail(w: number, h: number, belly: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, 4, 3);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (w / 2), y = p.getY(i) / (h / 2);
    p.setZ(i, belly * (1 - x * x * 0.8) * (1 - (y - 0.3) * (y - 0.3) * 0.5));
  }
  g.computeVertexNormals();
  return g;
}

/** Vela latina (triangular) do mastro da mezena. */
function lateenSail(w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const v = [0, h, 0.2, -w * 0.55, 0, 0.4, w * 0.5, h * 0.12, 0.4, 0, h * 0.45, 0.6];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 1, 0, 0, 1, 0.1, 0.5, 0.45], 2));
  g.setIndex([0, 1, 3, 1, 2, 3, 0, 3, 2]);
  g.computeVertexNormals();
  return g;
}

export interface GalleonModel {
  group: THREE.Group;
  /** Bocas dos canhões (local): [bombordo (+x), boreste (−x)], da proa para a popa. */
  muzzles: { port: THREE.Vector3[]; starboard: THREE.Vector3[] };
  sails: THREE.Mesh[];
  sailMat: THREE.MeshLambertMaterial;
  hullMats: THREE.MeshLambertMaterial[];
  /** Bandeira: malha com vértices que ondulam (base presa no mastro em x = 0). */
  flag?: { mesh: THREE.Mesh; rest: Float32Array; width: number };
  /** Lanternas da popa (local) e o material emissivo delas. */
  lanterns: THREE.Vector3[];
  lanternMat: THREE.MeshBasicMaterial;
  windowMat: THREE.MeshLambertMaterial;
  /** Pontos (local) onde o fogo pode pegar, do meio do navio para fora. */
  firePoints: THREE.Vector3[];
  /** Pontos de referência (local). */
  points: { deck: THREE.Vector3; magazine: THREE.Vector3; stern: THREE.Vector3; flag: THREE.Vector3; bow: THREE.Vector3; sail: THREE.Vector3 };
  /** Altura da linha d'água no modelo (o navio é baixado isso). */
  draft: number;
}

/** Meia boca do galeão (m) na posição z e altura y. */
export function galleonHalf(z: number, y: number): number {
  const B = 4.6;
  let k = 1;
  if (z > 7) k = Math.sqrt(Math.max(0, 1 - ((z - 7) / 10.8) ** 2)); // proa arredondada
  if (z < -12) k = 1 - ((-12 - z) / 5) * 0.18; // popa um pouco mais estreita
  const yy = Math.max(0, y);
  // Seção: fundo estreito, bojo, e borda caindo para dentro (tumblehome).
  const sec = yy < 2.4 ? 0.32 + 0.68 * Math.sqrt(yy / 2.4) : 1 - 0.1 * Math.min(1, (yy - 2.4) / 6);
  return Math.max(0.12, B * k * sec);
}

/** Altura da borda do galeão ao longo do comprimento (castelos de proa e de popa mais altos). */
export function galleonTop(z: number): number {
  if (z < -8) return 9.4 + (-8 - z) * 0.08;
  if (z > 10) return 6.9 + (z - 10) * 0.12;
  return 5.4 + ((z - 1) / 9) ** 2 * 0.6;
}

/** Galeão pirata (≈ 36 m + gurupés): 2 fileiras de portinholas, 20 canhões, castelos, 3 mastros, Jolly Roger. */
export function galleon(m: PsxMaterials, o: { flag: boolean }): GalleonModel {
  const g = new THREE.Group();
  const draft = 2.2;
  const tar = new THREE.Color(0.28, 0.24, 0.2), wood = new THREE.Color(1, 1, 1), ochre = new THREE.Color(1.6, 1.25, 0.55), red = new THREE.Color(1.1, 0.45, 0.32);
  const hullGeo = loftHull({
    z0: -17,
    z1: 17.6,
    stations: 24,
    rows: 20,
    half: galleonHalf,
    top: galleonTop,
    bottom: (z) => (z > 14 ? (z - 14) * 0.9 : 0),
    color: (y) => (y < draft + 0.1 ? tar : y > 2.45 && y < 3.35 ? ochre : y > 4.35 && y < 4.85 ? ochre : y > 6 ? red : wood),
  });
  const hullMat = m.lambert({ map: islandTex.planks('#5b3d22'), side: THREE.DoubleSide });
  hullMat.vertexColors = true;
  g.add(new THREE.Mesh(hullGeo, hullMat));
  const deckMat = m.lambert({ map: islandTex.planks('#7a5a38', 49) });
  const darkMat = m.lambert({ color: '#2a1d12' });
  const metal = m.lambert({ color: '#232326' });
  const redMat = m.lambert({ color: '#7a1f17' });
  const gold = m.lambert({ color: '#b38b36' });
  // Conveses: principal, tolda (popa) e castelo de proa.
  const decks: THREE.BufferGeometry[] = [];
  for (let z = -8; z < 10; z += 2) decks.push(box(galleonHalf(z + 1, 5.2) * 2 - 0.3, 0.2, 2.02, 0, 5.2, z + 1));
  for (let z = -17; z < -8; z += 1.5) decks.push(box(galleonHalf(z + 0.75, 9) * 2 - 0.3, 0.2, 1.52, 0, 9.0, z + 0.75));
  for (let z = 10; z < 16; z += 1.5) decks.push(box(galleonHalf(z + 0.75, 6.8) * 2 - 0.3, 0.2, 1.52, 0, 6.7, z + 0.75));
  g.add(new THREE.Mesh(merge(decks), deckMat));
  // Anteparas (frentes dos castelos), com portas escuras.
  g.add(new THREE.Mesh(merge([box(galleonHalf(-8, 7) * 2 - 0.4, 3.8, 0.25, 0, 7.1, -8), box(galleonHalf(10, 6) * 2 - 0.4, 1.6, 0.25, 0, 6.0, 10)]), m.lambert({ map: islandTex.planks('#4e321b', 50) })));
  g.add(new THREE.Mesh(merge([box(1.1, 2, 0.1, -1.2, 6.3, -7.85), box(1.1, 2, 0.1, 1.2, 6.3, -7.85)]), darkMat));
  // Balaustrada da tolda e corrimão do convés.
  const rail: THREE.BufferGeometry[] = [];
  for (const sx of [1, -1]) {
    for (let z = -16.5; z < -8; z += 0.7) rail.push(box(0.08, 0.7, 0.08, sx * (galleonHalf(z, 9.6) - 0.1), 9.75, z));
    rail.push(box(0.12, 0.1, 8.8, sx * (galleonHalf(-12.5, 10) - 0.1), 10.1, -12.6));
  }
  g.add(new THREE.Mesh(merge(rail), gold));
  // Espelho de popa com janelas (acesas à noite) e galeria.
  const windowMat = m.lambert({ map: islandTex.stern() });
  const sternW = galleonHalf(-17, 6) * 2;
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(sternW, 6.6).rotateY(Math.PI).translate(0, 6.9, -17.05), windowMat));
  g.add(new THREE.Mesh(box(sternW + 0.4, 0.25, 0.9, 0, 5.4, -17.3), gold));
  // Lanternas de popa (três, a do meio maior).
  const lanternMat = m.basic({ color: '#ffd27a' });
  const lanterns = [new THREE.Vector3(-2.6, 11.0, -17.2), new THREE.Vector3(0, 11.4, -17.5), new THREE.Vector3(2.6, 11.0, -17.2)];
  const lgeo: THREE.BufferGeometry[] = [], lframe: THREE.BufferGeometry[] = [];
  lanterns.forEach((p, i) => {
    const s = i === 1 ? 1.3 : 1;
    lgeo.push(box(0.42 * s, 0.6 * s, 0.42 * s, p.x, p.y, p.z));
    lframe.push(box(0.55 * s, 0.1, 0.55 * s, p.x, p.y + 0.36 * s, p.z), new THREE.ConeGeometry(0.3 * s, 0.35 * s, 4).translate(p.x, p.y + 0.58 * s, p.z), box(0.06, 1.0, 0.06, p.x, p.y - 0.75, p.z + 0.15));
  });
  g.add(new THREE.Mesh(merge(lgeo), lanternMat));
  g.add(new THREE.Mesh(merge(lframe), metal));

  // Portinholas e canhões: fileira de baixo (6) e de cima (4) em cada costado.
  const ports: THREE.BufferGeometry[] = [], lids: THREE.BufferGeometry[] = [], guns: THREE.BufferGeometry[] = [];
  const muzzles = { port: [] as THREE.Vector3[], starboard: [] as THREE.Vector3[] };
  const slots: [number, number][] = [];
  for (let i = 0; i < 6; i++) slots.push([8 - i * 3.3, 2.9]);
  for (let i = 0; i < 4; i++) slots.push([6.4 - i * 4.4, 4.6]);
  slots.sort((a, b) => b[0] - a[0]);
  for (const sx of [1, -1]) {
    for (const [z, y] of slots) {
      const hx = galleonHalf(z, y);
      ports.push(box(0.12, 0.75, 0.85, sx * (hx + 0.03), y, z));
      lids.push(box(0.08, 0.8, 0.9, 0, 0, 0).rotateZ(sx * -0.9).translate(sx * (hx + 0.35), y + 0.7, z));
      const barrel = new THREE.CylinderGeometry(0.13, 0.18, 1.9, 6).rotateZ(Math.PI / 2).translate(sx * (hx + 0.35), y, z);
      guns.push(barrel, new THREE.CylinderGeometry(0.2, 0.2, 0.16, 6).rotateZ(Math.PI / 2).translate(sx * (hx + 1.25), y, z));
      (sx > 0 ? muzzles.port : muzzles.starboard).push(new THREE.Vector3(sx * (hx + 1.35), y, z));
    }
  }
  g.add(new THREE.Mesh(merge(ports), m.basic({ color: '#0d0a08' })));
  g.add(new THREE.Mesh(merge(lids), redMat));
  g.add(new THREE.Mesh(merge(guns), metal));

  // Gurupés, figura de proa e beque.
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 12, 6).rotateX(Math.PI / 2 - 0.42).translate(0, 9.2, 22.4), darkMat));
  g.add(new THREE.Mesh(merge([box(0.5, 1.4, 1.6, 0, 5.4, 18.2), new THREE.ConeGeometry(0.45, 1.2, 5).rotateX(Math.PI / 2).translate(0, 5.6, 19.4)]), gold));

  // Mastros, cestos de gávea, vergas e velas.
  const sailMat = m.lambert({ map: islandTex.sail(), side: THREE.DoubleSide });
  const sails: THREE.Mesh[] = [];
  const spars: THREE.BufferGeometry[] = [];
  const masts: { z: number; base: number; h: number; yards: [number, number][] }[] = [
    { z: 9.5, base: 5.2, h: 24, yards: [[0.32, 15], [0.62, 11]] },
    { z: -1, base: 5.2, h: 30, yards: [[0.3, 18], [0.6, 13.5]] },
  ];
  const tops: THREE.Vector3[] = [];
  for (const ms of masts) {
    spars.push(new THREE.CylinderGeometry(0.22, 0.38, ms.h, 6).translate(0, ms.base + ms.h / 2, ms.z));
    spars.push(box(2.4, 0.3, 2.4, 0, ms.base + ms.h * 0.55, ms.z)); // cesto da gávea
    tops.push(new THREE.Vector3(0, ms.base + ms.h, ms.z));
    ms.yards.forEach(([f, w], i) => {
      const y = ms.base + ms.h * (f + 0.3);
      spars.push(new THREE.CylinderGeometry(0.14, 0.14, w, 5).rotateZ(Math.PI / 2).translate(0, y, ms.z + 0.4));
      const sh = ms.h * 0.27 * (i === 0 ? 1.05 : 0.85);
      const sail = new THREE.Mesh(squareSail(w * 0.94, sh, 1.1).translate(0, y - sh / 2 - 0.15, ms.z + 0.5), sailMat);
      g.add(sail);
      sails.push(sail);
    });
  }
  // Mezena com vela latina.
  spars.push(new THREE.CylinderGeometry(0.18, 0.3, 17, 6).translate(0, 9 + 8.5, -12.5));
  spars.push(new THREE.CylinderGeometry(0.1, 0.1, 13, 5).rotateX(0.9).translate(0, 16, -12.2));
  tops.push(new THREE.Vector3(0, 26, -12.5));
  const lat = new THREE.Mesh(lateenSail(11, 10).rotateY(Math.PI / 2).translate(0.5, 10.5, -12.2), sailMat);
  g.add(lat);
  sails.push(lat);
  g.add(new THREE.Mesh(merge(spars), darkMat));

  // Cordame: enxárcias dos mastros até as bordas, estais entre mastros e até o gurupés.
  const lines: number[] = [];
  const L = (a: THREE.Vector3, b: THREE.Vector3) => lines.push(a.x, a.y, a.z, b.x, b.y, b.z);
  for (const ms of masts) {
    const top = new THREE.Vector3(0, ms.base + ms.h * 0.55, ms.z);
    for (const sx of [1, -1])
      for (let k = -2; k <= 2; k++) {
        const z = ms.z + k * 0.9;
        L(top, new THREE.Vector3(sx * (galleonHalf(z, galleonTop(z)) - 0.05), galleonTop(z), z));
      }
    const head = new THREE.Vector3(0, ms.base + ms.h, ms.z);
    for (const sx of [1, -1]) L(head, new THREE.Vector3(sx * 4.2, ms.base + ms.h * 0.55, ms.z - 1.4));
  }
  L(tops[0], new THREE.Vector3(0, 11.5, 27.5));
  L(new THREE.Vector3(0, 5.2 + 24 * 0.55, 9.5), new THREE.Vector3(0, 7.5, 18));
  L(tops[1], tops[0]);
  L(tops[1], tops[2]);
  L(tops[2], new THREE.Vector3(0, 10.6, -17));
  L(new THREE.Vector3(0, 5.2 + 30 * 0.55, -1), new THREE.Vector3(0, 5.2 + 24 * 0.55, 9.5));
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  g.add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#1a120a' })));

  // Bandeira pirata no topo do mastro grande (em cima de um pau curto).
  let flag: GalleonModel['flag'];
  const flagAt = new THREE.Vector3(0, 5.2 + 30 + 1.2, -1);
  if (o.flag) {
    g.add(new THREE.Mesh(cyl(0.06, 2.6, 0, 5.2 + 30 + 0.9, -1, 4), darkMat));
    const fw = 4.4, fh = 2.75;
    const fg = new THREE.PlaneGeometry(fw, fh, 10, 4).translate(fw / 2, 0, 0);
    const mesh = new THREE.Mesh(fg, m.lambert({ map: islandTex.jollyRoger(), side: THREE.DoubleSide }));
    // Tremula para trás (−z), atravessada no navio: gira para o pano ficar no plano x-y visto de lado.
    mesh.rotation.y = Math.PI / 2;
    mesh.position.copy(flagAt).add(new THREE.Vector3(0, 0.6, 0));
    g.add(mesh);
    flag = { mesh, rest: Float32Array.from((fg.attributes.position as THREE.BufferAttribute).array as Float32Array), width: fw };
  }

  // Pontos de fogo: convés, castelos, costados acima da água, mastros e velas.
  const firePoints: THREE.Vector3[] = [];
  const fpRaw: [number, THREE.Vector3][] = [];
  let sd = 1;
  const rnd = () => {
    const x = Math.sin(sd++ * 91.7) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let i = 0; i < 70; i++) {
    const z = -16 + rnd() * 31;
    const kind = rnd();
    let p: THREE.Vector3;
    if (kind < 0.45) p = new THREE.Vector3((rnd() - 0.5) * galleonHalf(z, 5) * 1.6, galleonTop(z) - (z < -8 ? 0.3 : z > 10 ? 0.15 : 0.1), z);
    else if (kind < 0.8) {
      const y = draft + 0.6 + rnd() * (galleonTop(z) - draft - 0.6);
      p = new THREE.Vector3((rnd() < 0.5 ? 1 : -1) * (galleonHalf(z, y) + 0.1), y, z);
    } else {
      const ms = [9.5, -1, -12.5][Math.floor(rnd() * 3)];
      p = new THREE.Vector3((rnd() - 0.5) * 6, 9 + rnd() * 12, ms + 0.6);
    }
    fpRaw.push([Math.hypot(p.z - 1, (p.y - 3) * 0.6) + rnd() * 6, p]);
  }
  fpRaw.sort((a, b) => a[0] - b[0]);
  for (const [, p] of fpRaw) firePoints.push(p);

  return {
    group: g,
    muzzles,
    sails,
    sailMat,
    hullMats: [hullMat, deckMat],
    flag,
    lanterns,
    lanternMat,
    windowMat,
    firePoints,
    points: {
      deck: new THREE.Vector3(0, 6.6, 2),
      magazine: new THREE.Vector3(0, 2.4, 1),
      stern: new THREE.Vector3(0, 8.5, -17.4),
      flag: flagAt.clone().add(new THREE.Vector3(0, 0.6, -2.2)),
      bow: new THREE.Vector3(0, 7, 17.5),
      sail: new THREE.Vector3(0, 5.2 + 30 * 0.6, -0.5),
    },
    draft,
  };
}

// ---------- botes ----------

export interface BoatModel {
  group: THREE.Group;
  /** Remos (cada um gira em volta do tolete): lado +1/−1 e posição do tolete (local). */
  oars: { pivot: THREE.Group; side: number }[];
  /** Lugares (local, altura do assento). */
  seats: THREE.Vector3[];
  /** Linha d'água no modelo. */
  draft: number;
  length: number;
  /** Hélice/motor (inflável). */
  motor?: THREE.Vector3;
}

/** Bote a remo de madeira (escaler) para até 10 remadores: 5 bancos, 5 remos por bordo. */
export function rowboat(m: PsxMaterials, seats: number, color = '#6b4a2a'): BoatModel {
  const g = new THREE.Group();
  const L = 7.4;
  const half = (z: number, y: number) => {
    const u = z / (L / 2);
    const k = u > 0 ? Math.sqrt(Math.max(0, 1 - u ** 2)) : 1 - 0.35 * u * u;
    return Math.max(0.04, 1.05 * k * (0.45 + 0.55 * Math.sqrt(Math.min(1, y / 0.75))));
  };
  const top = (z: number) => 0.85 + (z / (L / 2)) ** 2 * 0.3;
  const hull = loftHull({ z0: -L / 2, z1: L / 2, stations: 12, rows: 4, half, top, color: (y) => (y > 0.7 ? new THREE.Color(0.7, 0.7, 0.7) : new THREE.Color(1, 1, 1)) });
  const hm = m.lambert({ map: islandTex.planks(color, 51), side: THREE.DoubleSide });
  hm.vertexColors = true;
  g.add(new THREE.Mesh(hull, hm));
  const dark = m.lambert({ color: '#3a2716' });
  const parts: THREE.BufferGeometry[] = [box(1.0, 0.06, L * 0.8, 0, 0.12, -0.1)]; // fundo
  // Espelho de popa e borda (alcatrate).
  parts.push(box(half(-L / 2, 0.8) * 2, 0.75, 0.08, 0, 0.5, -L / 2 + 0.02));
  for (const sx of [1, -1]) for (let z = -L / 2 + 0.3; z < L / 2 - 0.4; z += 0.6) parts.push(box(0.08, 0.06, 0.62, sx * (half(z, top(z)) - 0.02), top(z), z));
  const benches = Math.ceil(seats / 2);
  const seatPts: THREE.Vector3[] = [];
  const oars: BoatModel['oars'] = [];
  const oarGeo = merge([box(0.06, 0.06, 3.3, 0, 0, 1.25), box(0.03, 0.22, 0.6, 0, 0, 2.7)]);
  const oarMat = m.lambert({ map: tex.wood() });
  for (let i = 0; i < benches; i++) {
    const z = 2.2 - i * 1.05;
    parts.push(box(half(z, 0.55) * 2 - 0.05, 0.07, 0.3, 0, 0.55, z));
    for (const sx of [1, -1]) {
      if (seatPts.length >= seats) break;
      seatPts.push(new THREE.Vector3(-sx * 0.38, 0.6, z));
      // Remo do remador sentado do lado oposto (cruza o bote, como num escaler).
      const pivot = new THREE.Group();
      pivot.position.set(sx * (half(z + 0.35, top(z)) + 0.02), top(z) + 0.05, z + 0.35);
      const oar = new THREE.Mesh(oarGeo, oarMat);
      oar.rotation.y = sx * Math.PI / 2;
      oar.position.x = -sx * 0.9;
      pivot.add(oar);
      g.add(pivot);
      oars.push({ pivot, side: sx });
    }
  }
  g.add(new THREE.Mesh(merge(parts), dark));
  return { group: g, oars, seats: seatPts, draft: 0.32, length: L };
}

/** Bote inflável tático preto com motor de popa (até 6–8 operadores). */
export function inflatable(m: PsxMaterials, seats: number): BoatModel {
  const g = new THREE.Group();
  const L = 5.6, W = 1.05;
  // Caminho em U: popa esquerda → proa (afinando e subindo) → popa direita.
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-W, 0.34, -L / 2 + 0.2),
    new THREE.Vector3(-W, 0.34, 0.4),
    new THREE.Vector3(-W * 0.75, 0.42, 1.9),
    new THREE.Vector3(0, 0.55, L / 2),
    new THREE.Vector3(W * 0.75, 0.42, 1.9),
    new THREE.Vector3(W, 0.34, 0.4),
    new THREE.Vector3(W, 0.34, -L / 2 + 0.2),
  ]);
  const rubber = m.lambert({ map: islandTex.rubber() });
  g.add(new THREE.Mesh(new THREE.TubeGeometry(path, 24, 0.27, 6, false), rubber));
  // Pontas dos tubos (cones na popa).
  for (const sx of [1, -1]) g.add(new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.5, 6).rotateX(-Math.PI / 2).translate(sx * W, 0.34, -L / 2 - 0.05), rubber));
  const dark = m.lambert({ color: '#2b2d31' });
  const black = m.lambert({ color: '#121315' });
  g.add(new THREE.Mesh(merge([box(W * 2 - 0.2, 0.08, L - 0.8, 0, 0.12, -0.15), box(W * 2 - 0.1, 0.6, 0.08, 0, 0.35, -L / 2 + 0.25)]), dark));
  // Console no meio e alças.
  g.add(new THREE.Mesh(merge([box(0.5, 0.7, 0.45, 0, 0.5, -0.6), box(0.55, 0.06, 0.5, 0, 0.88, -0.6)]), black));
  // Motor de popa: capô, coluna e hélice.
  const motor = new THREE.Vector3(0, -0.3, -L / 2 - 0.35);
  g.add(new THREE.Mesh(merge([box(0.45, 0.6, 0.55, 0, 0.85, -L / 2 - 0.3), box(0.14, 0.9, 0.16, 0, 0.2, -L / 2 - 0.35), box(0.3, 0.06, 0.12, 0, -0.3, -L / 2 - 0.35)]), black));
  const seatPts: THREE.Vector3[] = [];
  for (let i = 0; i < seats; i++) {
    const row = Math.floor(i / 2), sx = i % 2 ? 1 : -1;
    seatPts.push(new THREE.Vector3(sx * W, 0.62, 1.3 - row * 1.2));
  }
  return { group: g, oars: [], seats: seatPts, draft: 0.15, length: L, motor };
}
