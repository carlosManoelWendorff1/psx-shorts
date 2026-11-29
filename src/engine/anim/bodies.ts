import * as THREE from 'three';
import { box, merge } from '../models';
import type { PsxMaterials } from '../psx/materials';
import { canvasTexture, tex } from '../psx/textures';
import type { Traits } from '../traits';
import { B, DIM } from './skeleton';

/**
 * Corpos low-poly divididos por osso. Cada parte é desenhada no espaço do seu osso:
 * braço/antebraço/coxa/canela pendem para -y a partir da junta; a mão tem a palma na origem;
 * a arma tem o punho na origem e o cano em +z.
 */
export type Role = 'skin' | 'hair' | 'beard' | 'mustache' | 'helmet';

export interface BodyPart {
  bone: number;
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  /** Traço por pessoa (cor/visibilidade por instância no Army). */
  role?: Role;
}

export interface Body {
  parts: BodyPart[];
  /** Centro do rosto, no espaço da cabeça. */
  face: THREE.Vector3;
  /** Ponta do cano, no espaço da arma. */
  muzzle: THREE.Vector3;
}

function facePaintTex(skin: string) {
  return canvasTexture(8, (g) => {
    g.fillStyle = skin; g.fillRect(0, 0, 8, 8);
    g.fillStyle = '#1f2a14'; g.fillRect(0, 2, 8, 1); g.fillRect(0, 5, 8, 2);
    g.fillStyle = '#3d4a22'; g.fillRect(0, 3, 3, 1); g.fillRect(5, 4, 3, 1);
  });
}

/** Olhos caricatos (brancos + pupilas) na cabeça. */
function eyeParts(m: PsxMaterials, H: number, y: number, z: number, spread = 0.085, size = 0.085): BodyPart[] {
  const s = size * H;
  return [
    { bone: B.head, geo: merge([box(s, s * 1.1, 0.03, -spread * H, y, z), box(s, s * 1.1, 0.03, spread * H, y, z)]), mat: m.basic({ color: '#f2efe6' }) },
    { bone: B.head, geo: merge([box(s * 0.5, s * 0.6, 0.03, -spread * H, y - s * 0.1, z + 0.012), box(s * 0.5, s * 0.6, 0.03, spread * H, y - s * 0.1, z + 0.012)]), mat: m.basic({ color: '#111111' }) },
  ];
}

/** Mão: palma + polegar + dedos dobrados (parece segurar algo). */
function handGeo(side: 1 | -1): THREE.BufferGeometry {
  return merge([
    box(0.11, 0.12, 0.12, 0, 0.01, 0),
    box(0.1, 0.06, 0.07, 0, -0.07, 0.03), // dedos
    box(0.04, 0.07, 0.05, -0.06 * side, 0.0, 0.05), // polegar
  ]);
}

/** Membros comuns: braços (manga + mão) e pernas (coxa, canela, calçado). */
function limbs(sleeve: THREE.Material, skin: THREE.Material, thighMat: THREE.Material, shinMat: THREE.Material, foot: THREE.Material, skinRole: boolean, o: { thighW?: number; extra?: BodyPart[] } = {}): BodyPart[] {
  const role = skinRole ? ('skin' as const) : undefined;
  const tw = o.thighW ?? 0.26;
  return [
    { bone: B.uArmL, geo: box(0.17, DIM.upper + 0.06, 0.19, 0, -DIM.upper / 2 + 0.02, 0), mat: sleeve },
    { bone: B.uArmR, geo: box(0.17, DIM.upper + 0.06, 0.19, 0, -DIM.upper / 2 + 0.02, 0), mat: sleeve },
    { bone: B.fArmL, geo: box(0.15, DIM.fore - 0.04, 0.17, 0, -(DIM.fore - 0.04) / 2 + 0.01, 0), mat: sleeve },
    { bone: B.fArmR, geo: box(0.15, DIM.fore - 0.04, 0.17, 0, -(DIM.fore - 0.04) / 2 + 0.01, 0), mat: sleeve },
    { bone: B.handL, geo: handGeo(-1), mat: skin, role },
    { bone: B.handR, geo: handGeo(1), mat: skin, role },
    { bone: B.thighL, geo: box(tw, DIM.thigh + 0.06, 0.3, 0, -DIM.thigh / 2 + 0.01, 0), mat: thighMat },
    { bone: B.thighR, geo: box(tw, DIM.thigh + 0.06, 0.3, 0, -DIM.thigh / 2 + 0.01, 0), mat: thighMat },
    { bone: B.shinL, geo: box(0.23, 0.28, 0.26, 0, -0.13, 0), mat: shinMat },
    { bone: B.shinR, geo: box(0.23, 0.28, 0.26, 0, -0.13, 0), mat: shinMat },
    { bone: B.shinL, geo: merge([box(0.27, 0.17, 0.34, 0, -DIM.shin + 0.1, 0.04), box(0.27, 0.05, 0.38, 0, -DIM.shin + 0.025, 0.05)]), mat: foot },
    { bone: B.shinR, geo: merge([box(0.27, 0.17, 0.34, 0, -DIM.shin + 0.1, 0.04), box(0.27, 0.05, 0.38, 0, -DIM.shin + 0.025, 0.05)]), mat: foot },
    ...(o.extra ?? []),
  ];
}

/** Soldado moderno (selva), com os traços de uma pessoa. */
export function soldierBody(m: PsxMaterials, camo: string, tr: Traits): Body {
  const H = tr.head;
  const camoMat = m.lambert({ map: tex.camo(camo) });
  const dark = m.lambert({ map: tex.dark() });
  const strap = m.lambert({ color: '#2a2a1e' });
  const vest = m.lambert({ color: '#3a3d27' });
  const skin = m.lambert({ color: tr.skin });
  const hairMat = m.lambert({ color: tr.hair });
  const hy = 0.2 * H, faceZ = 0.18 * H;
  const parts: BodyPart[] = [
    ...limbs(camoMat, skin, camoMat, camoMat, dark, false, {
      extra: [
        { bone: B.thighL, geo: box(0.28, 0.1, 0.07, 0, -DIM.thigh + 0.02, 0.15), mat: strap }, // joelheira
        { bone: B.thighR, geo: box(0.28, 0.1, 0.07, 0, -DIM.thigh + 0.02, 0.15), mat: strap },
      ],
    }),
    { bone: B.pelvis, geo: box(0.6, 0.26, 0.36, 0, -0.04, 0), mat: camoMat },
    { bone: B.torso, geo: box(0.64, 0.8, 0.38, 0, 0.42, 0), mat: camoMat },
    { bone: B.torso, geo: box(0.7, 0.48, 0.44, 0, 0.54, 0), mat: vest },
    { bone: B.torso, geo: merge([box(0.68, 0.08, 0.42, 0, 0.08, 0), box(0.14, 0.14, 0.1, -0.2, 0.12, 0.23), box(0.14, 0.14, 0.1, 0.2, 0.12, 0.23), box(0.12, 0.16, 0.1, 0.08, 0.52, 0.24), box(0.12, 0.16, 0.1, -0.08, 0.52, 0.24)]), mat: strap }, // cinto + bolsas
    { bone: B.torso, geo: merge([box(0.5, 0.55, 0.26, 0, 0.52, -0.33), box(0.52, 0.12, 0.28, 0, 0.84, -0.33)]), mat: camoMat }, // mochila
    { bone: B.torso, geo: box(0.06, 0.62, 0.03).rotateZ(-0.6).translate(0.02, 0.55, -0.475), mat: strap }, // bandoleira nas costas
    // Cabeça
    { bone: B.head, geo: merge([box(0.36 * H, 0.4 * H, 0.36 * H, 0, hy, 0), box(0.06 * H, 0.1 * H, 0.06 * H, -0.19 * H, hy, 0), box(0.06 * H, 0.1 * H, 0.06 * H, 0.19 * H, hy, 0)]), mat: tr.facePaint ? m.lambert({ map: facePaintTex(tr.skin) }) : skin },
    { bone: B.head, geo: box(0.1 * H, 0.13 * H, 0.1 * H, 0, hy - 0.04 * H, faceZ + 0.03 * H), mat: skin }, // nariz
    { bone: B.head, geo: box(0.14 * H, 0.03 * H, 0.03, 0, hy - 0.12 * H, faceZ + 0.005), mat: m.basic({ color: '#3a1e14' }) }, // boca
    { bone: B.head, geo: box(0.2, 0.12, 0.2, 0, -0.02, 0), mat: skin }, // pescoço
    ...eyeParts(m, H, hy + 0.05 * H, faceZ + 0.005),
  ];
  if (tr.helmet) parts.push({ bone: B.head, geo: merge([box(0.48 * H, 0.22 * H, 0.5 * H, 0, hy + 0.24 * H, 0), box(0.5 * H, 0.04, 0.54 * H, 0, hy + 0.14 * H, 0)]), mat: m.lambert({ map: tex.camo('#565a35', 21) }) });
  else {
    parts.push({ bone: B.head, geo: merge([box(0.82 * H, 0.04, 0.82 * H, 0, hy + 0.17 * H, 0), box(0.42 * H, 0.16 * H, 0.42 * H, 0, hy + 0.27 * H, 0)]), mat: camoMat }); // chapéu de selva
    parts.push({ bone: B.head, geo: box(0.38 * H, 0.06 * H, 0.38 * H, 0, hy + 0.19 * H, -0.02), mat: hairMat });
  }
  if (tr.beard) parts.push({ bone: B.head, geo: box(0.36 * H, 0.16 * H, 0.1 * H, 0, hy - 0.16 * H, faceZ - 0.02), mat: hairMat });
  if (tr.mustache) parts.push({ bone: B.head, geo: box(0.3 * H, 0.05 * H, 0.06 * H, 0, hy - 0.08 * H, faceZ + 0.02), mat: hairMat });
  // Fuzil: punho na origem, cano em +z.
  parts.push({
    bone: B.weapon,
    geo: merge([
      box(0.08, 0.12, 0.42, 0, 0.08, 0.02), // caixa da culatra
      box(0.085, 0.1, 0.32, 0, 0.07, 0.38), // guarda-mão
      box(0.045, 0.045, 0.16, 0, 0.08, 0.6), // cano
      box(0.07, 0.12, 0.3, 0, 0.04, -0.32), // coronha
      box(0.06, 0.15, 0.07, 0, -0.05, -0.03), // punho
      box(0.06, 0.18, 0.09, 0, -0.07, 0.13), // carregador
      box(0.04, 0.06, 0.12, 0, 0.17, 0.0), // alça de mira
    ]),
    mat: dark,
  });
  parts.push({ bone: B.bino, geo: merge([box(0.09, 0.09, 0.16, -0.06, 0, 0), box(0.09, 0.09, 0.16, 0.06, 0, 0), box(0.05, 0.04, 0.06, 0, 0, 0)]), mat: dark });
  parts.push({ bone: B.shovel, geo: merge([box(0.045, 0.045, 0.85, 0, 0, 0.42), box(0.16, 0.045, 0.045, 0, 0, 0), box(0.22, 0.03, 0.26, 0, 0, 0.95)]), mat: dark });
  return { parts, face: new THREE.Vector3(0, hy, faceZ), muzzle: new THREE.Vector3(0, 0.08, 0.68) };
}

/**
 * Português do séc. XVI, caricato: gibão colorido, calções bufantes, couraça, morrião, narigão,
 * bigode/barba opcionais e arcabuz com vareta. Partes com `role` recebem os traços por pessoa.
 */
export function conquistadorBody(m: PsxMaterials, o: { tabard: string; trim: string }, H = 1.35): Body {
  const tabard = m.lambert({ map: tex.tabard(o.tabard, o.trim) });
  const steel = m.lambert({ map: tex.steel() });
  const white = () => m.lambert({ color: '#ffffff' });
  const skin = white();
  const wood = m.lambert({ map: tex.wood() });
  const leather = m.lambert({ color: '#4a2e18' });
  const hy = 0.17 * H, faceZ = 0.15 * H;
  const parts: BodyPart[] = [
    ...limbs(tabard, skin, tabard, m.lambert({ color: '#cfc4a8' }), m.lambert({ color: '#2a1c12' }), true, { thighW: 0.31 }),
    { bone: B.pelvis, geo: box(0.6, 0.28, 0.4, 0, -0.04, 0), mat: tabard },
    { bone: B.pelvis, geo: merge([box(0.05, 0.05, 1.0).rotateX(-0.45).translate(-0.36, -0.17, -0.2), box(0.18, 0.04, 0.05, -0.36, 0.05, 0.27), box(0.06, 0.06, 0.16, -0.36, 0.1, 0.36)]), mat: steel }, // espada
    { bone: B.torso, geo: box(0.62, 0.82, 0.4, 0, 0.42, 0), mat: tabard },
    { bone: B.torso, geo: box(0.66, 0.52, 0.44, 0, 0.52, 0), mat: steel }, // couraça
    { bone: B.torso, geo: merge([box(0.5, 0.1, 0.42, 0, 0.84, 0), box(0.44, 0.06, 0.36, 0, 0.91, 0)]), mat: m.lambert({ color: '#e8e2d0' }) }, // gola
    // Bandoleira com frascos de pólvora (os "doze apóstolos").
    { bone: B.torso, geo: merge([box(0.07, 0.95, 0.03).rotateZ(0.62).translate(0, 0.5, 0.235), box(0.07, 0.95, 0.03).rotateZ(0.62).translate(0, 0.5, -0.235), box(0.06, 0.1, 0.06, 0.1, 0.33, 0.26), box(0.06, 0.1, 0.06, 0.2, 0.2, 0.26), box(0.06, 0.1, 0.06, -0.02, 0.47, 0.26)]), mat: leather },
    // Cabeça
    { bone: B.head, geo: merge([box(0.34 * H, 0.32 * H, 0.32 * H, 0, hy, 0.01), box(0.09 * H, 0.12 * H, 0.12 * H, 0, hy - 0.02 * H, faceZ + 0.04 * H), box(0.2, 0.12, 0.2, 0, -0.01, 0)]), mat: skin, role: 'skin' }, // cabeça + narigão + pescoço
    { bone: B.head, geo: merge([box(0.42 * H, 0.3 * H, 0.44 * H, 0, hy + 0.22 * H, 0), box(0.76 * H, 0.06, 0.46 * H, 0, hy + 0.09 * H, 0), box(0.06, 0.22 * H, 0.4 * H, 0, hy + 0.44 * H, 0)]), mat: steel, role: 'helmet' }, // morrião
    { bone: B.head, geo: box(0.37 * H, 0.1 * H, 0.35 * H, 0, hy + 0.17 * H, -0.01), mat: white(), role: 'hair' },
    { bone: B.head, geo: box(0.32 * H, 0.17 * H, 0.1 * H, 0, hy - 0.14 * H, faceZ - 0.02 * H), mat: white(), role: 'beard' },
    { bone: B.head, geo: box(0.32 * H, 0.05 * H, 0.06 * H, 0, hy - 0.075 * H, faceZ + 0.04 * H), mat: white(), role: 'mustache' },
    ...eyeParts(m, H, hy + 0.04 * H, faceZ + 0.01, 0.08, 0.085),
    // Arcabuz: punho (mão direita) na origem; coronha atrás, cano de aço em cima, vareta embaixo.
    { bone: B.weapon, geo: merge([box(0.08, 0.16, 0.42, 0, -0.02, -0.3), box(0.08, 0.09, 0.8, 0, 0.03, 0.42), box(0.06, 0.12, 0.1, 0, -0.04, 0.0)]), mat: wood },
    { bone: B.weapon, geo: merge([box(0.05, 0.05, 1.0, 0, 0.085, 0.48), box(0.03, 0.09, 0.07, 0.05, 0.1, -0.03)]), mat: steel }, // cano + serpentina
    { bone: B.ramrod, geo: box(0.022, 0.022, 0.9, 0, 0, 0), mat: wood },
  ];
  return { parts, face: new THREE.Vector3(0, hy, faceZ), muzzle: new THREE.Vector3(0, 0.085, 0.98) };
}
