import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PsxMaterials } from './psx/materials';
import { canvasTexture, tex } from './psx/textures';
import type { Traits } from './traits';

/** Modelos low-poly montados em código. Todos olham para +z. */

export interface Part {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
}

export function box(w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
}
export function cyl(r: number, h: number, x = 0, y = 0, z = 0, sides = 5): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(r, r, h, sides).translate(x, y, z);
}
export function merge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(geos);
  if (!g) throw new Error('mergeGeometries falhou: atributos incompatíveis');
  return g;
}

// ---------- medieval ----------

export function knightParts(m: PsxMaterials, o: { tabard: string; trim: string }): Part[] {
  return [
    {
      geo: merge([
        box(0.7, 0.85, 0.42, 0, 1.2, 0), // tronco
        box(0.26, 0.75, 0.3, -0.18, 0.38, 0), // pernas
        box(0.26, 0.75, 0.3, 0.18, 0.38, 0),
        box(0.2, 0.62, 0.22, -0.46, 1.18, 0.05), // braços
        box(0.2, 0.62, 0.22, 0.46, 1.18, 0.05),
      ]),
      mat: m.lambert({ map: tex.tabard(o.tabard, o.trim) }),
    },
    {
      geo: merge([box(0.42, 0.44, 0.42, 0, 1.87, 0), box(0.52, 0.07, 0.52, 0, 1.72, 0), new THREE.ConeGeometry(0.24, 0.3, 4).translate(0, 2.2, 0)]),
      mat: m.lambert({ map: tex.metal() }),
    },
    {
      geo: merge([cyl(0.04, 2.9, 0.55, 1.55, 0.12, 4), new THREE.ConeGeometry(0.09, 0.35, 4).translate(0.55, 3.15, 0.12)]),
      mat: m.lambert({ map: tex.wood() }),
    },
    {
      geo: box(0.62, 0.78, 0.08, -0.47, 1.18, 0.3),
      mat: m.lambert({ map: tex.shield(o.tabard, o.trim) }),
    },
  ];
}

export function cavalryParts(m: PsxMaterials, o: { tabard: string; trim: string }): Part[] {
  return [
    {
      geo: merge([
        box(0.85, 0.85, 2.0, 0, 1.35, 0), // corpo do cavalo
        box(0.42, 0.9, 0.5, 0, 1.95, 0.95).rotateX(0), // pescoço
        box(0.36, 0.38, 0.8, 0, 2.35, 1.3), // cabeça
        box(0.2, 0.95, 0.22, -0.28, 0.47, 0.75), box(0.2, 0.95, 0.22, 0.28, 0.47, 0.75), // patas
        box(0.2, 0.95, 0.22, -0.28, 0.47, -0.75), box(0.2, 0.95, 0.22, 0.28, 0.47, -0.75),
        box(0.12, 0.7, 0.12, 0, 1.3, -1.1), // rabo
      ]),
      mat: m.lambert({ map: tex.horse() }),
    },
    {
      geo: merge([box(0.62, 0.8, 0.4, 0, 2.3, -0.1), box(0.95, 0.12, 1.1, 0, 1.82, -0.1)]), // cavaleiro + manta
      mat: m.lambert({ map: tex.tabard(o.tabard, o.trim) }),
    },
    { geo: merge([box(0.4, 0.42, 0.4, 0, 2.92, -0.1), new THREE.ConeGeometry(0.24, 0.3, 4).translate(0, 3.25, -0.1)]), mat: m.lambert({ map: tex.metal() }) },
    { geo: merge([cyl(0.05, 4.2, 0, 0, 0, 4).rotateX(Math.PI / 2 - 0.12).translate(0.45, 2.45, 1.3)]), mat: m.lambert({ map: tex.wood() }) },
  ];
}

export function archerParts(m: PsxMaterials, o: { tabard: string; trim: string }): Part[] {
  return [
    {
      geo: merge([
        box(0.62, 0.85, 0.4, 0, 1.2, 0),
        box(0.24, 0.75, 0.28, -0.16, 0.38, 0), box(0.24, 0.75, 0.28, 0.16, 0.38, 0),
        box(0.2, 0.6, 0.2, -0.42, 1.25, 0.15), box(0.2, 0.6, 0.2, 0.42, 1.25, 0.15),
      ]),
      mat: m.lambert({ map: tex.tabard(o.tabard, o.trim) }),
    },
    { geo: merge([box(0.44, 0.46, 0.44, 0, 1.86, 0), new THREE.ConeGeometry(0.3, 0.45, 4).translate(0, 2.2, -0.05)]), mat: m.lambert({ map: tex.hood('#3b3524') }) },
    { geo: merge([box(0.06, 1.5, 0.08, -0.55, 1.45, 0.35), box(0.25, 0.55, 0.2, 0.15, 1.5, -0.3)]), mat: m.lambert({ map: tex.wood() }) },
  ];
}

/** Papéis de partes com traços por pessoa (índices em `parts`). */
export interface FaceRoles {
  skin: number;
  helmet?: number;
  hair?: number;
  beard?: number;
  mustache?: number;
  bandana?: number;
  patch?: number;
  earring?: number;
}

export interface UnitModel {
  parts: Part[];
  roles?: FaceRoles;
  /** Pontos locais para close-ups. */
  head: THREE.Vector3;
  weapon: THREE.Vector3;
}

/**
 * Soldado português do séc. XVI, caricato: gibão colorido, calções bufantes, couraça, morrião,
 * cabeçona com nariz grande, bigode/barba opcionais e arcabuz. `H` = escala da cabeça.
 */
export function conquistadorModel(m: PsxMaterials, o: { tabard: string; trim: string }, H = 1.35): UnitModel {
  const hy = 1.62 + 0.16 * H; // centro da cabeça (sobe com a cabeça maior)
  const white = () => m.lambert({ color: '#ffffff' });
  return {
    parts: [
      {
        geo: merge([
          box(0.62, 0.85, 0.4, 0, 1.2, 0),
          box(0.3, 0.4, 0.34, -0.16, 0.6, 0), box(0.3, 0.4, 0.34, 0.16, 0.6, 0), // calções bufantes
          box(0.18, 0.45, 0.2, -0.16, 0.2, 0), box(0.18, 0.45, 0.2, 0.16, 0.2, 0), // meias
          box(0.2, 0.62, 0.22, -0.44, 1.2, 0.08), box(0.2, 0.62, 0.22, 0.44, 1.2, 0.08),
        ]),
        mat: m.lambert({ map: tex.tabard(o.tabard, o.trim) }),
      },
      { geo: box(0.66, 0.55, 0.44, 0, 1.35, 0), mat: m.lambert({ map: tex.steel() }) }, // couraça
      {
        geo: merge([
          box(0.42 * H, 0.3 * H, 0.44 * H, 0, hy + 0.2 * H, 0), // morrião: copa
          box(0.74 * H, 0.06, 0.44 * H, 0, hy + 0.07 * H, 0), // aba
          box(0.06, 0.22 * H, 0.4 * H, 0, hy + 0.42 * H, 0), // crista
        ]),
        mat: m.lambert({ map: tex.steel() }),
      },
      { geo: merge([box(0.32 * H, 0.3 * H, 0.3 * H, 0, hy, 0.02), box(0.09 * H, 0.12 * H, 0.12 * H, 0, hy - 0.02 * H, 0.2 * H)]), mat: white() }, // cabeça + narigão
      { geo: merge([box(0.07, 0.1, 1.4, 0.3, 1.3, 0.55), box(0.1, 0.18, 0.4, 0.3, 1.25, -0.05)]), mat: m.lambert({ map: tex.wood() }) }, // arcabuz
      { geo: box(0.35 * H, 0.1 * H, 0.33 * H, 0, hy + 0.16 * H, 0), mat: white() }, // cabelo
      { geo: box(0.3 * H, 0.17 * H, 0.1 * H, 0, hy - 0.13 * H, 0.13 * H), mat: white() }, // barba
      { geo: box(0.3 * H, 0.05 * H, 0.06 * H, 0, hy - 0.07 * H, 0.2 * H), mat: white() }, // bigode
      // Olhos caricatos (brancos + pupilas), gola, espada e botas.
      { geo: merge([box(0.085 * H, 0.09 * H, 0.03, -0.075 * H, hy + 0.04 * H, 0.17 * H), box(0.085 * H, 0.09 * H, 0.03, 0.075 * H, hy + 0.04 * H, 0.17 * H)]), mat: m.basic({ color: '#f2efe6' }) },
      { geo: merge([box(0.042 * H, 0.05 * H, 0.03, -0.075 * H, hy + 0.03 * H, 0.182 * H), box(0.042 * H, 0.05 * H, 0.03, 0.075 * H, hy + 0.03 * H, 0.182 * H)]), mat: m.basic({ color: '#111111' }) },
      { geo: merge([box(0.5, 0.1, 0.42, 0, 1.66, 0), box(0.44, 0.06, 0.36, 0, 1.73, 0)]), mat: m.lambert({ color: '#e8e2d0' }) }, // gola
      { geo: merge([box(0.05, 0.05, 1.0, -0.36, 0.85, -0.25).rotateX(0), box(0.18, 0.04, 0.05, -0.36, 0.85, 0.27), box(0.06, 0.06, 0.16, -0.36, 0.85, 0.36)]), mat: m.lambert({ map: tex.steel() }) }, // espada
      { geo: merge([box(0.22, 0.2, 0.3, -0.16, 0.1, 0.03), box(0.22, 0.2, 0.3, 0.16, 0.1, 0.03)]), mat: m.lambert({ color: '#2a1c12' }) }, // botas
    ],
    roles: { skin: 3, helmet: 2, hair: 5, beard: 6, mustache: 7 },
    head: new THREE.Vector3(0, hy, 0.15),
    weapon: new THREE.Vector3(0.3, 1.3, 0.9),
  };
}

/** Compatibilidade: só as partes. */
export function conquistadorParts(m: PsxMaterials, o: { tabard: string; trim: string }): Part[] {
  return conquistadorModel(m, o).parts;
}

export function arrowGeo(): THREE.BufferGeometry {
  return merge([box(0.05, 0.05, 1.1), box(0.14, 0.02, 0.2, 0, 0, -0.5)]);
}

export function bannerPart(m: PsxMaterials, o: { tabard: string; trim: string }): Part {
  return {
    geo: merge([cyl(0.05, 4.2, -0.6, 2.1, -0.1, 4), box(0.05, 0.9, 1.2, -0.6, 3.7, -0.75)]),
    mat: m.lambert({ map: tex.flag(o.tabard, o.trim), side: THREE.DoubleSide }),
  };
}

// ---------- moderno ----------

/** Pintura facial de camuflagem: faixas escuras sobre a cor da pele. */
function facePaintTex(skin: string) {
  return canvasTexture(8, (g) => {
    g.fillStyle = skin; g.fillRect(0, 0, 8, 8);
    g.fillStyle = '#1f2a14'; g.fillRect(0, 2, 8, 1); g.fillRect(0, 5, 8, 2);
    g.fillStyle = '#3d4a22'; g.fillRect(0, 3, 3, 1); g.fillRect(5, 4, 3, 1);
  });
}

/**
 * Soldado moderno caricato. `traits` controla altura, porte, cabeça, pele, cabelo,
 * capacete (ou chapéu de selva), pintura facial, barba e bigode.
 */
export function modernSoldier(m: PsxMaterials, camo: string, traits?: Traits): { group: THREE.Group; muzzle: THREE.Vector3; head: THREE.Vector3; weapon: THREE.Vector3 } {
  const tr: Traits = traits ?? { height: 1, build: 1, head: 1, skin: '#b08566', hair: '#1c140d', beard: false, mustache: false, facePaint: false, helmet: true, patch: false, earring: false };
  const H = tr.head;
  const hy = 1.64 + 0.18 * H;
  const camoMat = m.lambert({ map: tex.camo(camo) });
  const dark = m.lambert({ map: tex.dark() });
  const hairMat = m.lambert({ color: tr.hair });
  const skinMat = tr.facePaint ? m.lambert({ map: facePaintTex(tr.skin) }) : m.lambert({ color: tr.skin });
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(merge([box(0.26, 0.8, 0.3, -0.17, 0.4, 0), box(0.26, 0.8, 0.3, 0.17, 0.4, 0), box(0.66, 0.8, 0.4, 0, 1.2, 0)]), camoMat),
    new THREE.Mesh(box(0.72, 0.5, 0.46, 0, 1.3, 0), m.lambert({ color: '#3a3d27' })), // colete
    new THREE.Mesh(merge([box(0.36 * H, 0.38 * H, 0.36 * H, 0, hy, 0), box(0.1 * H, 0.12 * H, 0.1 * H, 0, hy - 0.03 * H, 0.21 * H)]), skinMat), // cabeça + nariz
    new THREE.Mesh(merge([box(0.18, 0.18, 0.62, -0.26, 1.36, 0.24), box(0.18, 0.18, 0.62, 0.26, 1.36, 0.24)]), camoMat), // braços
    new THREE.Mesh(merge([box(0.08, 0.13, 0.95, 0.12, 1.42, 0.5), box(0.06, 0.2, 0.08, 0.12, 1.3, 0.35)]), dark), // fuzil
  );
  if (tr.helmet) g.add(new THREE.Mesh(box(0.48 * H, 0.22 * H, 0.5 * H, 0, hy + 0.22 * H, 0), m.lambert({ map: tex.camo('#565a35', 21) })));
  else {
    // Chapéu de selva (bonné/boonie) de aba larga.
    g.add(new THREE.Mesh(merge([box(0.8 * H, 0.04, 0.8 * H, 0, hy + 0.15 * H, 0), box(0.42 * H, 0.16 * H, 0.42 * H, 0, hy + 0.24 * H, 0)]), camoMat));
    g.add(new THREE.Mesh(box(0.38 * H, 0.06 * H, 0.38 * H, 0, hy + 0.17 * H, -0.02), hairMat));
  }
  if (tr.beard) g.add(new THREE.Mesh(box(0.34 * H, 0.16 * H, 0.1 * H, 0, hy - 0.15 * H, 0.15 * H), hairMat));
  if (tr.mustache) g.add(new THREE.Mesh(box(0.3 * H, 0.05 * H, 0.06 * H, 0, hy - 0.08 * H, 0.2 * H), hairMat));
  g.scale.set(tr.build, tr.height, tr.build);
  return { group: g, muzzle: new THREE.Vector3(0.12, 1.42, 1.0), head: new THREE.Vector3(0, hy, 0.2), weapon: new THREE.Vector3(0.12, 1.42, 0.6) };
}

export function jeep(m: PsxMaterials, color: string): { group: THREE.Group; headlights: THREE.Vector3[]; lamps: THREE.Mesh } {
  const body = m.lambert({ map: tex.camo(color, 31) });
  const dark = m.lambert({ map: tex.dark() });
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(merge([box(2.3, 0.85, 4.3, 0, 1.0, 0), box(2.2, 0.35, 1.5, 0, 1.6, 1.35)]), body),
    new THREE.Mesh(box(2.2, 0.75, 0.07, 0, 2.0, 0.55), m.basic({ color: '#6f8790' })), // para-brisa
    new THREE.Mesh(merge([box(1.4, 0.5, 0.06, 0, 1.15, 2.17), box(0.12, 1.4, 0.12, 0, 2.0, -0.7), box(0.1, 0.1, 1.5, 0, 2.7, -0.1)]), dark), // grade + metralhadora
  );
  const wheel = new THREE.CylinderGeometry(0.55, 0.55, 0.4, 8).rotateZ(Math.PI / 2);
  for (const [x, z] of [[-1.2, -1.45], [1.2, -1.45], [-1.2, 1.45], [1.2, 1.45]]) g.add(new THREE.Mesh(wheel.clone().translate(x, 0.55, z), dark));
  g.add(new THREE.Mesh(wheel.clone().rotateX(Math.PI / 2).translate(0, 1.2, -2.3), dark)); // estepe
  const lamps = new THREE.Mesh(merge([box(0.3, 0.22, 0.06, -0.75, 1.3, 2.18), box(0.3, 0.22, 0.06, 0.75, 1.3, 2.18)]), m.basic({ color: '#4a4a3a' }));
  g.add(lamps);
  return { group: g, headlights: [new THREE.Vector3(-0.75, 1.3, 2.2), new THREE.Vector3(0.75, 1.3, 2.2)], lamps };
}

/** Blindado 6×6 (inspirado nos blindados de transporte do Exército). Olha para +z. */
export function apc(m: PsxMaterials, color: string, flagBR: boolean): { group: THREE.Group; headlights: THREE.Vector3[]; lamps: THREE.Mesh; turret: THREE.Group; muzzle: THREE.Vector3 } {
  const body = m.lambert({ map: tex.camo(color, 41) });
  const dark = m.lambert({ map: tex.dark() });
  const g = new THREE.Group();
  // Casco com frente inclinada.
  const hull = new THREE.BoxGeometry(2.8, 1.5, 6.4, 1, 1, 1).translate(0, 1.55, 0);
  const pos = hull.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) if (pos.getZ(i) > 3 && pos.getY(i) > 2) pos.setZ(i, 2.0);
  hull.computeVertexNormals();
  g.add(new THREE.Mesh(merge([hull, box(2.9, 0.35, 6.0, 0, 0.95, 0)]), body));
  const wheel = new THREE.CylinderGeometry(0.62, 0.62, 0.45, 8).rotateZ(Math.PI / 2);
  for (const z of [-2.1, 0, 2.1]) for (const x of [-1.45, 1.45]) g.add(new THREE.Mesh(wheel.clone().translate(x, 0.62, z), dark));
  // Torre.
  const turret = new THREE.Group();
  turret.position.set(0, 2.3, -0.4);
  turret.add(new THREE.Mesh(merge([box(1.4, 0.55, 1.6, 0, 0.27, 0)]), body), new THREE.Mesh(merge([box(0.14, 0.14, 2.0, 0.25, 0.35, 1.6)]), dark));
  g.add(turret);
  if (flagBR) {
    const flagMat = m.lambert({ map: tex.flagBR() });
    g.add(new THREE.Mesh(merge([box(0.02, 0.6, 0.9, 1.42, 1.7, -1.6), box(0.02, 0.6, 0.9, -1.42, 1.7, -1.6)]), flagMat));
  }
  const lamps = new THREE.Mesh(merge([box(0.3, 0.2, 0.06, -1.0, 1.4, 3.22), box(0.3, 0.2, 0.06, 1.0, 1.4, 3.22)]), m.basic({ color: '#4a4a3a' }));
  g.add(lamps);
  return { group: g, headlights: [new THREE.Vector3(-1.0, 1.4, 3.3), new THREE.Vector3(1.0, 1.4, 3.3)], lamps, turret, muzzle: new THREE.Vector3(0.25, 0.35, 2.7) };
}

export function rockParts(m: PsxMaterials): Part[] {
  return [
    {
      geo: merge([
        new THREE.DodecahedronGeometry(1.2, 0).toNonIndexed().translate(0, 0.5, 0),
      ]).toNonIndexed(),
      mat: m.lambert({ map: tex.stone() }),
    },
  ];
}

// ---------- cidade colonial ----------

/** Telhado de duas águas (prisma triangular) ao longo de z. */
function gable(w: number, h: number, d: number, y: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 - 0.4, 0);
  shape.lineTo(w / 2 + 0.4, 0);
  shape.lineTo(0, h);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: d + 0.8, bevelEnabled: false });
  g.translate(0, y, -d / 2 - 0.4);
  // UV simples em metros, para a telha repetir.
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.5);
  return g;
}

/** Casarão: caixa com fachada (frente em +z local) e telhado. */
export function house(m: PsxMaterials, o: { w: number; h: number; d: number; frame: string; seed: number }): THREE.Group {
  const g = new THREE.Group();
  const floors = o.h > 7 ? 2 : 1;
  const facade = tex.facade(o.frame, '#d8d2c2', floors, Math.max(2, Math.round(o.w / 2.6)), o.seed);
  facade.wrapS = facade.wrapT = THREE.ClampToEdgeWrapping;
  const walls = new THREE.Mesh(box(o.w, o.h, o.d, 0, o.h / 2, 0), m.lambert({ map: facade }));
  const roofTex = tex.roof();
  g.add(walls, new THREE.Mesh(gable(o.w, 2.4, o.d, o.h).rotateY(Math.PI / 2).rotateY(-Math.PI / 2), m.lambert({ map: roofTex })));
  return g;
}

/** Igreja barroca com duas torres. Frente em +z local. */
export function church(m: PsxMaterials): THREE.Group {
  const g = new THREE.Group();
  const front = m.lambert({ map: tex.church() });
  const plain = m.lambert({ map: tex.facade('#8d8466', '#e3dccb', 2, 2, 31) });
  const stone = m.lambert({ map: tex.stone(9) });
  const roof = m.lambert({ map: tex.roof(25) });
  g.add(new THREE.Mesh(box(12, 14, 22, 0, 7, -11), plain));
  g.add(new THREE.Mesh(box(12.2, 14.2, 0.4, 0, 7.1, 0.1), front)); // fachada
  g.add(new THREE.Mesh(merge([new THREE.ConeGeometry(4.2, 3, 3).rotateY(Math.PI / 2).translate(0, 15.5, 0.1)]), front)); // frontão
  g.add(new THREE.Mesh(gable(12, 4, 22, 14).translate(0, 0, -11), roof));
  for (const x of [-7.6, 7.6]) {
    g.add(new THREE.Mesh(box(4, 20, 4, x, 10, -1), plain));
    g.add(new THREE.Mesh(box(4.4, 0.6, 4.4, x, 20.3, -1), stone));
    g.add(new THREE.Mesh(new THREE.ConeGeometry(2.2, 3.5, 4).rotateY(Math.PI / 4).translate(x, 22.3, -1), stone)); // coruchéu
    g.add(new THREE.Mesh(merge([box(0.15, 1.4, 0.15, x, 24.6, -1), box(0.8, 0.15, 0.15, x, 24.9, -1)]), stone)); // cruz
  }
  return g;
}

/** Poste colonial com lanterna. */
export function lampPost(m: PsxMaterials): { group: THREE.Group; lantern: THREE.Vector3 } {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge([cyl(0.09, 3.6, 0, 1.8, 0, 5), box(0.9, 0.08, 0.08, 0.4, 3.5, 0)]), m.lambert({ color: '#1c1c1c' })));
  g.add(new THREE.Mesh(box(0.35, 0.5, 0.35, 0.8, 3.15, 0), m.basic({ color: '#ffc861', fog: false })));
  return { group: g, lantern: new THREE.Vector3(0.8, 3.1, 0) };
}

/** Civil: tronco (cor por instância), pernas, cabeça. */
export function civilianParts(m: PsxMaterials): Part[] {
  return [
    { geo: box(0.55, 0.75, 0.32, 0, 1.15, 0), mat: m.lambert({ color: '#ffffff' }) }, // camisa (setColorAt)
    {
      geo: merge([box(0.22, 0.8, 0.26, -0.14, 0.4, 0), box(0.22, 0.8, 0.26, 0.14, 0.4, 0), box(0.16, 0.6, 0.18, -0.37, 1.2, 0), box(0.16, 0.6, 0.18, 0.37, 1.2, 0)]),
      mat: m.lambert({ color: '#2b3442' }),
    },
    { geo: box(0.34, 0.36, 0.34, 0, 1.72, 0), mat: m.lambert({ map: tex.skin() }) },
  ];
}

// ---------- natureza ----------

/** Árvore amazônica: tronco alto e fino com copa larga em camadas. */
export function jungleTreeParts(m: PsxMaterials): Part[] {
  const canopy = (r: number, y: number, x = 0, z = 0) => new THREE.IcosahedronGeometry(r, 0).scale(1, 0.45, 1).translate(x, y, z).toNonIndexed();
  return [
    { geo: merge([new THREE.CylinderGeometry(0.3, 0.55, 12, 5).translate(0, 6, 0).toNonIndexed(), new THREE.CylinderGeometry(0.15, 0.2, 4, 4).rotateZ(0.7).translate(1.3, 9, 0).toNonIndexed()]), mat: m.lambert({ map: tex.bark() }) },
    { geo: merge([canopy(4.2, 12), canopy(3, 13.4, 1.5, 1), canopy(2.6, 11.2, -2, -1.2)]), mat: m.lambert({ map: tex.foliage() }) },
  ];
}

/** Palmeira (açaí/buriti): tronco fino e folhas em leque. */
export function palmParts(m: PsxMaterials): Part[] {
  const leaves: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    leaves.push(box(0.9, 0.06, 4, 0, 0, 2).rotateX(0.45).rotateY(a).translate(0, 8.6, 0).toNonIndexed());
  }
  return [
    { geo: new THREE.CylinderGeometry(0.16, 0.22, 8.8, 5).translate(0, 4.4, 0).toNonIndexed(), mat: m.lambert({ map: tex.bark() }) },
    { geo: merge(leaves), mat: m.lambert({ map: tex.foliage(), side: THREE.DoubleSide }) },
  ];
}

/** Samambaia: folhas em leque rente ao chão. */
export function fernParts(m: PsxMaterials): Part[] {
  const leaves: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) leaves.push(box(0.35, 0.03, 1.5, 0, 0, 0.75).rotateX(-0.5).rotateY((i / 6) * Math.PI * 2).translate(0, 0.25, 0).toNonIndexed());
  return [{ geo: merge(leaves), mat: m.lambert({ map: tex.foliage(), side: THREE.DoubleSide }) }];
}

/** Cipó pendurado da copa até perto do chão. */
export function lianaParts(m: PsxMaterials): Part[] {
  return [
    {
      geo: merge([
        new THREE.CylinderGeometry(0.05, 0.05, 6, 3).translate(0, 9, 0).toNonIndexed(),
        new THREE.CylinderGeometry(0.05, 0.05, 5, 3).rotateZ(0.25).translate(0.6, 3.6, 0).toNonIndexed(),
      ]),
      mat: m.lambert({ color: '#2c3a1c' }),
    },
  ];
}

/** Mato baixo / samambaias. */
export function bushParts(m: PsxMaterials): Part[] {
  return [{ geo: merge([new THREE.IcosahedronGeometry(1.2, 0).scale(1.3, 0.7, 1.3).translate(0, 0.5, 0).toNonIndexed(), new THREE.IcosahedronGeometry(0.8, 0).translate(0.9, 0.7, 0.3).toNonIndexed()]), mat: m.lambert({ map: tex.foliage() }) }];
}

/** Caravela portuguesa: casco com castelos de proa e popa, três mastros e velas com a cruz da Ordem de Cristo. Proa em +z. */
export function caravel(m: PsxMaterials): THREE.Group {
  const g = new THREE.Group();
  const wood = m.lambert({ map: tex.wood(), side: THREE.DoubleSide });
  const dark = m.lambert({ color: '#2a1d12' });
  // Casco: perfil lateral extrudado na largura, com proa afinada.
  const side = new THREE.Shape();
  side.moveTo(-9, 2.8); side.lineTo(-8.5, 0); side.lineTo(6, 0); side.lineTo(10, 3.2); side.lineTo(7.5, 3.2); side.lineTo(7, 2.4); side.lineTo(-6, 2.4); side.lineTo(-6.5, 4); side.lineTo(-9.4, 4.2); side.closePath();
  const hull = new THREE.ExtrudeGeometry(side, { depth: 4.2, bevelEnabled: false }).translate(0, 0, -2.1).rotateY(-Math.PI / 2);
  const pos = hull.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i), y = pos.getY(i);
    const taper = z > 5 ? 1 - (z - 5) / 6 : 1; // proa afunila
    pos.setX(i, pos.getX(i) * Math.max(0.15, taper) * (y < 0.5 ? 0.6 : 1));
  }
  hull.computeVertexNormals();
  g.add(new THREE.Mesh(hull, wood));
  g.add(new THREE.Mesh(box(3.6, 0.15, 13, 0, 2.4, 0), dark)); // convés
  const sailTex = tex.sailCross();
  const sail = m.lambert({ map: sailTex, side: THREE.DoubleSide });
  const masts: [number, number, number][] = [[3.5, 11, 3.2], [-1, 13, 4], [-6, 9, 2.6]];
  for (const [z, h, w] of masts) {
    g.add(new THREE.Mesh(cyl(0.15, h, 0, 2.4 + h / 2, z, 5), dark));
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(w * 1.6, h * 0.45).translate(0, 2.4 + h * 0.6, z + 0.25), sail));
  }
  return g;
}

export function treeParts(m: PsxMaterials): Part[] {
  return [
    { geo: new THREE.CylinderGeometry(0.22, 0.35, 2.4, 5).translate(0, 1.2, 0), mat: m.lambert({ map: tex.bark() }) },
    {
      geo: merge([new THREE.ConeGeometry(2.1, 4.2, 6).translate(0, 3.8, 0), new THREE.ConeGeometry(1.5, 3.2, 6).translate(0, 5.8, 0)]),
      mat: m.lambert({ map: tex.foliage() }),
    },
  ];
}
