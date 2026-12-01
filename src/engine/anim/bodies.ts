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
export type Role = 'skin' | 'hair' | 'beard' | 'mustache' | 'helmet' | 'bandana' | 'patch' | 'earring' | 'shirt';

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
  /** Ponta do cano do objeto de mão (pistola), no espaço do objeto. */
  propMuzzle?: THREE.Vector3;
}

function facePaintTex(skin: string) {
  return canvasTexture(8, (g) => {
    g.fillStyle = skin; g.fillRect(0, 0, 8, 8);
    g.fillStyle = '#1f2a14'; g.fillRect(0, 2, 8, 1); g.fillRect(0, 5, 8, 2);
    g.fillStyle = '#3d4a22'; g.fillRect(0, 3, 3, 1); g.fillRect(5, 4, 3, 1);
  });
}

/** Tarja de identificação: letras claras sobre fundo escuro (desenhadas altas: a tarja é ~3:1). */
function textPatch(text: string) {
  return canvasTexture(64, (g) => {
    g.fillStyle = '#111214'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#d8d8d0';
    g.font = 'bold 22px monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.save(); g.translate(32, 33); g.scale(0.95, 2.5); g.fillText(text, 0, 0); g.restore();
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

export type Kit = 'selva' | 'tatico';

/**
 * Soldado moderno com os traços de uma pessoa.
 * `selva`: camuflado, chapéu ou capacete, mochila. `tatico`: farda preta, colete de placas, luvas,
 * capacete com visão noturna e fuzil com supressor e luneta (operações especiais, sem insígnias).
 */
export function soldierBody(m: PsxMaterials, camo: string, tr: Traits, kit: Kit = 'selva', patch?: string): Body {
  const H = tr.head;
  const tatico = kit === 'tatico';
  const camoMat = tatico ? m.lambert({ map: tex.hood('#202126') }) : m.lambert({ map: tex.camo(camo) });
  const dark = m.lambert({ map: tex.dark() });
  const strap = m.lambert({ color: tatico ? '#121214' : '#2a2a1e' });
  const vest = m.lambert({ color: tatico ? '#16171a' : '#3a3d27' });
  const skin = m.lambert({ color: tr.skin });
  const hands = tatico ? m.lambert({ color: '#1a1a1c' }) : skin;
  const hairMat = m.lambert({ color: tr.hair });
  const hy = 0.2 * H, faceZ = 0.18 * H;
  const parts: BodyPart[] = [
    ...limbs(camoMat, hands, camoMat, camoMat, dark, false, {
      extra: [
        { bone: B.thighL, geo: box(0.28, 0.1, 0.07, 0, -DIM.thigh + 0.02, 0.15), mat: strap }, // joelheira
        { bone: B.thighR, geo: box(0.28, 0.1, 0.07, 0, -DIM.thigh + 0.02, 0.15), mat: strap },
      ],
    }),
    { bone: B.pelvis, geo: box(0.6, 0.26, 0.36, 0, -0.04, 0), mat: camoMat },
    { bone: B.torso, geo: box(0.64, 0.8, 0.38, 0, 0.42, 0), mat: camoMat },
    { bone: B.torso, geo: box(0.7, 0.48, 0.44, 0, 0.54, 0), mat: vest },
    { bone: B.torso, geo: merge([box(0.68, 0.08, 0.42, 0, 0.08, 0), box(0.14, 0.14, 0.1, -0.2, 0.12, 0.23), box(0.14, 0.14, 0.1, 0.2, 0.12, 0.23), box(0.12, 0.16, 0.1, 0.08, 0.52, 0.24), box(0.12, 0.16, 0.1, -0.08, 0.52, 0.24)]), mat: strap }, // cinto + bolsas
    tatico
      ? { bone: B.torso, geo: merge([box(0.36, 0.42, 0.14, 0, 0.56, -0.29), box(0.04, 0.3, 0.04, 0.12, 0.86, -0.27)]), mat: vest } // bolsa de hidratação + antena do rádio
      : { bone: B.torso, geo: merge([box(0.5, 0.55, 0.26, 0, 0.52, -0.33), box(0.52, 0.12, 0.28, 0, 0.84, -0.33)]), mat: camoMat }, // mochila
    { bone: B.torso, geo: box(0.06, 0.62, 0.03).rotateZ(-0.6).translate(0.02, 0.55, -0.475), mat: strap }, // bandoleira nas costas
    // Cabeça
    { bone: B.head, geo: merge([box(0.36 * H, 0.4 * H, 0.36 * H, 0, hy, 0), box(0.06 * H, 0.1 * H, 0.06 * H, -0.19 * H, hy, 0), box(0.06 * H, 0.1 * H, 0.06 * H, 0.19 * H, hy, 0)]), mat: tr.facePaint ? m.lambert({ map: facePaintTex(tr.skin) }) : skin },
    { bone: B.head, geo: box(0.1 * H, 0.13 * H, 0.1 * H, 0, hy - 0.04 * H, faceZ + 0.03 * H), mat: skin }, // nariz
    { bone: B.head, geo: box(0.14 * H, 0.03 * H, 0.03, 0, hy - 0.12 * H, faceZ + 0.005), mat: m.basic({ color: '#3a1e14' }) }, // boca
    { bone: B.head, geo: box(0.2, 0.12, 0.2, 0, -0.02, 0), mat: skin }, // pescoço
    ...eyeParts(m, H, hy + 0.05 * H, faceZ + 0.005),
  ];
  if (tatico) {
    // Colete de placas: placa frontal com porta-carregadores e rádio no ombro.
    parts.push({ bone: B.torso, geo: merge([box(0.66, 0.5, 0.08, 0, 0.56, 0.24), box(0.15, 0.2, 0.1, -0.18, 0.4, 0.3), box(0.15, 0.2, 0.1, 0, 0.4, 0.3), box(0.15, 0.2, 0.1, 0.18, 0.4, 0.3), box(0.1, 0.18, 0.08, 0.27, 0.74, 0.26)]), mat: vest });
    if (patch) {
      // Identificação em texto (sem brasão): faixa nas costas e tarja no peito.
      const label = m.basic({ map: textPatch(patch) });
      parts.push({ bone: B.torso, geo: box(0.5, 0.17, 0.02).rotateY(Math.PI).translate(0, 0.86, -0.38), mat: label });
      parts.push({ bone: B.torso, geo: box(0.28, 0.1, 0.02, -0.13, 0.75, 0.29), mat: label });
    }
    // Capacete balístico de corte alto + suporte e binocular de visão noturna levantado.
    parts.push({ bone: B.head, geo: merge([box(0.46 * H, 0.2 * H, 0.48 * H, 0, hy + 0.25 * H, -0.01), box(0.48 * H, 0.06 * H, 0.38 * H, 0, hy + 0.16 * H, -0.04), box(0.08 * H, 0.1 * H, 0.2 * H, -0.24 * H, hy + 0.2 * H, 0), box(0.08 * H, 0.1 * H, 0.2 * H, 0.24 * H, hy + 0.2 * H, 0)]), mat: m.lambert({ color: '#1d1e21' }) });
    parts.push({ bone: B.head, geo: merge([box(0.12 * H, 0.08 * H, 0.06 * H, 0, hy + 0.3 * H, 0.25 * H), box(0.07 * H, 0.07 * H, 0.14 * H, -0.05 * H, hy + 0.37 * H, 0.27 * H), box(0.07 * H, 0.07 * H, 0.14 * H, 0.05 * H, hy + 0.37 * H, 0.27 * H)]), mat: dark });
    parts.push({ bone: B.head, geo: box(0.38 * H, 0.05 * H, 0.38 * H, 0, hy + 0.16 * H, -0.04), mat: hairMat });
  } else if (tr.helmet) parts.push({ bone: B.head, geo: merge([box(0.48 * H, 0.22 * H, 0.5 * H, 0, hy + 0.24 * H, 0), box(0.5 * H, 0.04, 0.54 * H, 0, hy + 0.14 * H, 0)]), mat: m.lambert({ map: tex.camo('#565a35', 21) }) });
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
      ...(tatico
        ? [
            box(0.075, 0.075, 0.3, 0, 0.08, 0.82), // supressor
            box(0.065, 0.065, 0.26, 0, 0.21, 0.12), // luneta
            box(0.09, 0.09, 0.05, 0, 0.21, 0.26), // objetiva
            box(0.05, 0.05, 0.08, 0.06, 0.1, 0.42), // lanterna
          ]
        : []),
    ]),
    mat: dark,
  });
  parts.push({ bone: B.bino, geo: merge([box(0.09, 0.09, 0.16, -0.06, 0, 0), box(0.09, 0.09, 0.16, 0.06, 0, 0), box(0.05, 0.04, 0.06, 0, 0, 0)]), mat: dark });
  if (tatico) {
    // No lugar da pá: a carga explosiva (bloco com fita e luz vermelha).
    parts.push({ bone: B.shovel, geo: merge([box(0.34, 0.22, 0.12, 0, 0, 0), box(0.36, 0.04, 0.13, 0, 0.04, 0), box(0.06, 0.05, 0.04, 0.1, 0.06, 0.07)]), mat: m.lambert({ color: '#4a4f2c' }) });
    parts.push({ bone: B.shovel, geo: box(0.035, 0.035, 0.03, 0.1, 0.06, 0.1), mat: m.basic({ color: '#ff2a1a' }) });
  } else parts.push({ bone: B.shovel, geo: merge([box(0.045, 0.045, 0.85, 0, 0, 0.42), box(0.16, 0.045, 0.045, 0, 0, 0), box(0.22, 0.03, 0.26, 0, 0, 0.95)]), mat: dark });
  // Pistola com supressor: punho na origem, cano em +z.
  parts.push({ bone: B.prop, geo: merge([box(0.05, 0.07, 0.22, 0, 0.06, 0.07), box(0.045, 0.13, 0.065, 0, -0.02, -0.01), box(0.04, 0.04, 0.17, 0, 0.065, 0.26)]), mat: dark });
  return { parts, face: new THREE.Vector3(0, hy, faceZ), muzzle: new THREE.Vector3(0, 0.08, tatico ? 0.97 : 0.68), propMuzzle: new THREE.Vector3(0, 0.065, 0.35) };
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

/**
 * Pirata do Caribe (séc. XVIII), caricato: camisa clara aberta no peito, colete, faixa na cintura,
 * calça e botas altas; tricórnio (`helmet`) ou bandana; barba, bigode, tapa-olho e brinco por pessoa.
 * Mosquete de pederneira com vareta; pistola na faixa e sabre na cintura.
 */
export function pirateBody(m: PsxMaterials, o: { tabard: string; trim: string }, H = 1.45): Body {
  const white = () => m.lambert({ color: '#ffffff' });
  const skin = white();
  const shirt = m.lambert({ map: tex.hood('#d9cfb4') });
  const vest = m.lambert({ map: tex.hood(o.tabard) });
  const sash = m.lambert({ color: o.trim });
  const pants = m.lambert({ map: tex.hood('#5a4632') });
  const boot = m.lambert({ color: '#1e140c' });
  const black = m.lambert({ color: '#141210' });
  const wood = m.lambert({ map: tex.wood() });
  const steel = m.lambert({ map: tex.steel() });
  const gold = m.basic({ color: '#e0b23a' });
  const hy = 0.17 * H, faceZ = 0.15 * H;
  // Tricórnio: copa + aba em triângulo com as pontas viradas para cima.
  const brim = (a: number) => box(0.62 * H, 0.1 * H, 0.05, 0, 0, 0).rotateX(-0.35).translate(0, hy + 0.2 * H, 0.2 * H).rotateY(a);
  const parts: BodyPart[] = [
    ...limbs(shirt, skin, pants, boot, boot, true, {
      thighW: 0.28,
      extra: [
        { bone: B.shinL, geo: box(0.29, 0.1, 0.3, 0, -0.02, 0.01), mat: boot }, // cano da bota dobrado
        { bone: B.shinR, geo: box(0.29, 0.1, 0.3, 0, -0.02, 0.01), mat: boot },
      ],
    }),
    { bone: B.pelvis, geo: box(0.58, 0.28, 0.38, 0, -0.04, 0), mat: pants },
    { bone: B.torso, geo: box(0.6, 0.8, 0.36, 0, 0.42, 0), mat: shirt },
    { bone: B.torso, geo: merge([box(0.22, 0.62, 0.4, -0.21, 0.48, 0), box(0.22, 0.62, 0.4, 0.21, 0.48, 0), box(0.64, 0.62, 0.06, 0, 0.48, -0.19)]), mat: vest }, // colete aberto na frente
    { bone: B.torso, geo: box(0.2, 0.26, 0.04, 0, 0.7, 0.18), mat: skin, role: 'skin' }, // peito à mostra
    { bone: B.torso, geo: merge([box(0.66, 0.14, 0.42, 0, 0.1, 0), box(0.1, 0.3, 0.05, 0.22, -0.06, 0.21)]), mat: sash }, // faixa + ponta caída
    { bone: B.torso, geo: merge([box(0.06, 0.08, 0.26, -0.16, 0.12, 0.25).rotateX(0.3), box(0.07, 0.14, 0.07, -0.16, 0.06, 0.16)]), mat: wood }, // pistola na faixa
    // Sabre na cintura (bainha + guarda dourada).
    { bone: B.pelvis, geo: box(0.05, 0.06, 0.95).rotateX(-0.5).translate(-0.36, -0.2, -0.18), mat: black },
    { bone: B.pelvis, geo: merge([box(0.16, 0.12, 0.05, -0.36, 0.04, 0.24), box(0.05, 0.05, 0.14, -0.36, 0.08, 0.32)]), mat: gold },
    // Cabeça
    { bone: B.head, geo: merge([box(0.34 * H, 0.32 * H, 0.32 * H, 0, hy, 0.01), box(0.09 * H, 0.12 * H, 0.1 * H, 0, hy - 0.02 * H, faceZ + 0.04 * H), box(0.2, 0.12, 0.2, 0, -0.01, 0)]), mat: skin, role: 'skin' },
    { bone: B.head, geo: merge([box(0.36 * H, 0.12 * H, 0.35 * H, 0, hy + 0.16 * H, -0.01), box(0.3 * H, 0.22 * H, 0.08 * H, 0, hy + 0.02 * H, -0.17 * H), box(0.08 * H, 0.18 * H, 0.08 * H, 0, hy - 0.08 * H, -0.2 * H)]), mat: white(), role: 'hair' }, // cabelo + rabo
    { bone: B.head, geo: merge([box(0.37 * H, 0.1 * H, 0.36 * H, 0, hy + 0.2 * H, -0.01), box(0.07 * H, 0.14 * H, 0.04 * H, 0.06 * H, hy + 0.08 * H, -0.2 * H)]), mat: m.lambert({ map: tex.hood('#8e1c1c') }), role: 'bandana' },
    { bone: B.head, geo: merge([box(0.4 * H, 0.16 * H, 0.38 * H, 0, hy + 0.27 * H, -0.01), brim(0), brim((2 * Math.PI) / 3), brim((-2 * Math.PI) / 3)]), mat: black, role: 'helmet' }, // tricórnio
    { bone: B.head, geo: box(0.34 * H, 0.2 * H, 0.1 * H, 0, hy - 0.15 * H, faceZ - 0.02 * H), mat: white(), role: 'beard' },
    { bone: B.head, geo: box(0.32 * H, 0.05 * H, 0.06 * H, 0, hy - 0.075 * H, faceZ + 0.04 * H), mat: white(), role: 'mustache' },
    ...eyeParts(m, H, hy + 0.04 * H, faceZ + 0.01, 0.08, 0.085),
    { bone: B.head, geo: merge([box(0.13 * H, 0.12 * H, 0.04, 0.08 * H, hy + 0.035 * H, faceZ + 0.03), box(0.36 * H, 0.025 * H, 0.33 * H, 0, hy + 0.08 * H, 0.0).rotateZ(-0.25)]), mat: black, role: 'patch' }, // tapa-olho + tira
    { bone: B.head, geo: box(0.03, 0.07 * H, 0.06 * H, -0.18 * H, hy - 0.05 * H, 0.02), mat: gold, role: 'earring' },
    // Mosquete de pederneira: coronha e coronha-fuste de madeira, cano longo de aço, cão, vareta embaixo.
    { bone: B.weapon, geo: merge([box(0.08, 0.15, 0.4, 0, -0.03, -0.3), box(0.07, 0.08, 0.95, 0, 0.03, 0.48), box(0.06, 0.12, 0.1, 0, -0.04, 0.0)]), mat: wood },
    { bone: B.weapon, geo: merge([box(0.045, 0.045, 1.1, 0, 0.08, 0.55), box(0.03, 0.08, 0.07, 0.05, 0.1, -0.02), box(0.05, 0.03, 0.06, 0, 0.11, 1.08)]), mat: steel },
    { bone: B.ramrod, geo: box(0.022, 0.022, 0.9, 0, 0, 0), mat: wood },
    // Sabre na mão (objeto de mão): punho na origem, lâmina curva em +z.
    { bone: B.prop, geo: merge([box(0.05, 0.05, 0.14, 0, 0, -0.03), box(0.04, 0.03, 0.42, 0, 0.01, 0.27), box(0.04, 0.03, 0.36, 0, 0.04, 0.63).rotateX(-0.08)]), mat: steel },
    { bone: B.prop, geo: merge([box(0.15, 0.1, 0.03, 0, 0, 0.05)]), mat: gold },
  ];
  return { parts, face: new THREE.Vector3(0, hy, faceZ), muzzle: new THREE.Vector3(0, 0.08, 1.1) };
}

/**
 * Civil caricato, desarmado: camiseta de manga curta (cor por pessoa, role `shirt`), bermuda ou calça jeans, tênis,
 * cabeção com olhos, narigão; boné (`helmet`), cabelo, barba e bigode por pessoa. Sem arma: os ossos de arma ficam vazios.
 */
export function civilianBody(m: PsxMaterials, H = 1.5): Body {
  const white = () => m.lambert({ color: '#ffffff' });
  const skin = white();
  const shirt = white();
  const jeans = m.lambert({ map: tex.hood('#3d5578') });
  const shoe = m.lambert({ color: '#e8e4da' });
  const sole = m.lambert({ color: '#2a2a2a' });
  const hy = 0.17 * H, faceZ = 0.15 * H;
  const parts: BodyPart[] = [
    // Braços: manga curta (camiseta) e antebraço de fora.
    { bone: B.uArmL, geo: box(0.19, DIM.upper * 0.6, 0.21, 0, -DIM.upper * 0.3 + 0.02, 0), mat: shirt, role: 'shirt' },
    { bone: B.uArmR, geo: box(0.19, DIM.upper * 0.6, 0.21, 0, -DIM.upper * 0.3 + 0.02, 0), mat: shirt, role: 'shirt' },
    { bone: B.uArmL, geo: box(0.14, DIM.upper * 0.5, 0.15, 0, -DIM.upper * 0.72, 0), mat: skin, role: 'skin' },
    { bone: B.uArmR, geo: box(0.14, DIM.upper * 0.5, 0.15, 0, -DIM.upper * 0.72, 0), mat: skin, role: 'skin' },
    { bone: B.fArmL, geo: box(0.13, DIM.fore - 0.04, 0.14, 0, -(DIM.fore - 0.04) / 2 + 0.01, 0), mat: skin, role: 'skin' },
    { bone: B.fArmR, geo: box(0.13, DIM.fore - 0.04, 0.14, 0, -(DIM.fore - 0.04) / 2 + 0.01, 0), mat: skin, role: 'skin' },
    { bone: B.handL, geo: handGeo(-1), mat: skin, role: 'skin' },
    { bone: B.handR, geo: handGeo(1), mat: skin, role: 'skin' },
    { bone: B.thighL, geo: box(0.26, DIM.thigh + 0.06, 0.3, 0, -DIM.thigh / 2 + 0.01, 0), mat: jeans },
    { bone: B.thighR, geo: box(0.26, DIM.thigh + 0.06, 0.3, 0, -DIM.thigh / 2 + 0.01, 0), mat: jeans },
    { bone: B.shinL, geo: box(0.22, DIM.shin - 0.1, 0.24, 0, -(DIM.shin - 0.1) / 2, 0), mat: jeans },
    { bone: B.shinR, geo: box(0.22, DIM.shin - 0.1, 0.24, 0, -(DIM.shin - 0.1) / 2, 0), mat: jeans },
    { bone: B.shinL, geo: merge([box(0.26, 0.14, 0.36, 0, -DIM.shin + 0.09, 0.05)]), mat: shoe },
    { bone: B.shinR, geo: merge([box(0.26, 0.14, 0.36, 0, -DIM.shin + 0.09, 0.05)]), mat: shoe },
    { bone: B.shinL, geo: box(0.27, 0.04, 0.38, 0, -DIM.shin + 0.02, 0.05), mat: sole },
    { bone: B.shinR, geo: box(0.27, 0.04, 0.38, 0, -DIM.shin + 0.02, 0.05), mat: sole },
    { bone: B.pelvis, geo: box(0.58, 0.28, 0.36, 0, -0.04, 0), mat: jeans },
    { bone: B.torso, geo: box(0.62, 0.82, 0.38, 0, 0.42, 0), mat: shirt, role: 'shirt' },
    { bone: B.torso, geo: box(0.64, 0.06, 0.4, 0, 0.04, 0), mat: m.lambert({ color: '#3a2a1c' }) }, // cinto
    // Cabeça
    { bone: B.head, geo: merge([box(0.34 * H, 0.32 * H, 0.32 * H, 0, hy, 0.01), box(0.09 * H, 0.12 * H, 0.1 * H, 0, hy - 0.02 * H, faceZ + 0.04 * H), box(0.2, 0.12, 0.2, 0, -0.01, 0), box(0.05 * H, 0.09 * H, 0.06 * H, -0.18 * H, hy, 0), box(0.05 * H, 0.09 * H, 0.06 * H, 0.18 * H, hy, 0)]), mat: skin, role: 'skin' },
    { bone: B.head, geo: box(0.14 * H, 0.03 * H, 0.03, 0, hy - 0.1 * H, faceZ + 0.012), mat: m.basic({ color: '#3a1e14' }) }, // boca
    { bone: B.head, geo: box(0.36 * H, 0.1 * H, 0.35 * H, 0, hy + 0.17 * H, -0.01), mat: white(), role: 'hair' },
    // Boné: copa + aba para a frente.
    { bone: B.head, geo: merge([box(0.37 * H, 0.13 * H, 0.36 * H, 0, hy + 0.21 * H, -0.01), box(0.3 * H, 0.03 * H, 0.2 * H, 0, hy + 0.15 * H, 0.24 * H)]), mat: white(), role: 'helmet' },
    { bone: B.head, geo: box(0.34 * H, 0.18 * H, 0.1 * H, 0, hy - 0.15 * H, faceZ - 0.02 * H), mat: white(), role: 'beard' },
    { bone: B.head, geo: box(0.3 * H, 0.05 * H, 0.06 * H, 0, hy - 0.07 * H, faceZ + 0.04 * H), mat: white(), role: 'mustache' },
    ...eyeParts(m, H, hy + 0.05 * H, faceZ + 0.01, 0.08, 0.09),
  ];
  return { parts, face: new THREE.Vector3(0, hy, faceZ), muzzle: new THREE.Vector3(0, 0, 0.3) };
}

/** Tarja de censura "de TV": mosaico de quadrados cor de pele, mais claros e mais escuros. */
function censorTex(skin: string) {
  return canvasTexture(8, (g, rng) => {
    const c = new THREE.Color(skin);
    for (let y = 0; y < 8; y += 2)
      for (let x = 0; x < 8; x += 2) {
        const k = (x + y) % 4 === 0 ? 0.45 + rng.next() * 0.2 : 1.05 + rng.next() * 0.35;
        g.fillStyle = `rgb(${Math.min(255, c.r * 255 * k)},${Math.min(255, c.g * 255 * k)},${Math.min(255, c.b * 255 * k)})`;
        g.fillRect(x, y, 2, 2);
      }
  });
}

export type FighterKit = 'civil' | 'pelado' | 'boxe';

/**
 * Lutador desarmado (comédia), com os traços da pessoa. Sem arma: os ossos de arma ficam vazios.
 * - `civil`: camiseta (`shirt`), jeans, tênis, boné se `helmet`.
 * - `pelado`: só cueca, com a tarja de censura pixelada na frente (piada; nada aparece).
 * - `boxe`: calção com faixa, luvas grandes, sapatilha; peito de fora.
 */
export function fighterBody(m: PsxMaterials, tr: Traits, kit: FighterKit, shirt = '#2e5f9e'): Body {
  const H = tr.head;
  const skin = m.lambert({ color: tr.skin });
  const hairMat = m.lambert({ color: tr.hair });
  const top = kit === 'civil' ? m.lambert({ color: shirt }) : skin;
  const legs = kit === 'civil' ? m.lambert({ map: tex.hood('#3d5578') }) : skin;
  const shorts = kit === 'boxe' ? m.lambert({ color: shirt }) : kit === 'pelado' ? m.lambert({ color: '#f0ede4' }) : legs;
  const shoe = kit === 'pelado' ? skin : m.lambert({ color: kit === 'boxe' ? '#e8e4da' : '#e8e4da' });
  const hy = 0.17 * H, faceZ = 0.15 * H;
  const glove = m.lambert({ color: shirt === '#2e5f9e' ? '#c22a22' : '#c22a22' });
  const hand = (side: 1 | -1) => (kit === 'boxe' ? merge([box(0.2, 0.2, 0.24, 0, 0, 0.03), box(0.08, 0.12, 0.1, -0.1 * side, 0.02, 0.06)]) : handGeo(side));
  const parts: BodyPart[] = [
    { bone: B.uArmL, geo: box(kit === 'civil' ? 0.19 : 0.16, DIM.upper * (kit === 'civil' ? 0.6 : 1) + 0.02, 0.19, 0, -DIM.upper * (kit === 'civil' ? 0.3 : 0.5) + 0.02, 0), mat: top },
    { bone: B.uArmR, geo: box(kit === 'civil' ? 0.19 : 0.16, DIM.upper * (kit === 'civil' ? 0.6 : 1) + 0.02, 0.19, 0, -DIM.upper * (kit === 'civil' ? 0.3 : 0.5) + 0.02, 0), mat: top },
    { bone: B.fArmL, geo: box(0.14, DIM.fore - 0.04, 0.15, 0, -(DIM.fore - 0.04) / 2 + 0.01, 0), mat: skin },
    { bone: B.fArmR, geo: box(0.14, DIM.fore - 0.04, 0.15, 0, -(DIM.fore - 0.04) / 2 + 0.01, 0), mat: skin },
    { bone: B.handL, geo: hand(-1), mat: kit === 'boxe' ? glove : skin },
    { bone: B.handR, geo: hand(1), mat: kit === 'boxe' ? glove : skin },
    { bone: B.thighL, geo: box(0.25, DIM.thigh + 0.06, 0.29, 0, -DIM.thigh / 2 + 0.01, 0), mat: legs },
    { bone: B.thighR, geo: box(0.25, DIM.thigh + 0.06, 0.29, 0, -DIM.thigh / 2 + 0.01, 0), mat: legs },
    { bone: B.shinL, geo: box(0.21, DIM.shin - 0.1, 0.23, 0, -(DIM.shin - 0.1) / 2, 0), mat: legs },
    { bone: B.shinR, geo: box(0.21, DIM.shin - 0.1, 0.23, 0, -(DIM.shin - 0.1) / 2, 0), mat: legs },
    { bone: B.shinL, geo: box(0.25, 0.13, 0.34, 0, -DIM.shin + 0.08, 0.05), mat: shoe },
    { bone: B.shinR, geo: box(0.25, 0.13, 0.34, 0, -DIM.shin + 0.08, 0.05), mat: shoe },
    { bone: B.pelvis, geo: box(0.58, 0.28, 0.36, 0, -0.04, 0), mat: shorts },
    { bone: B.torso, geo: box(0.62, 0.82, 0.38, 0, 0.42, 0), mat: top },
    // Cabeça
    { bone: B.head, geo: merge([box(0.34 * H, 0.32 * H, 0.32 * H, 0, hy, 0.01), box(0.09 * H, 0.12 * H, 0.1 * H, 0, hy - 0.02 * H, faceZ + 0.04 * H), box(0.2, 0.12, 0.2, 0, -0.01, 0), box(0.05 * H, 0.09 * H, 0.06 * H, -0.18 * H, hy, 0), box(0.05 * H, 0.09 * H, 0.06 * H, 0.18 * H, hy, 0)]), mat: skin },
    { bone: B.head, geo: box(0.14 * H, 0.03 * H, 0.03, 0, hy - 0.1 * H, faceZ + 0.012), mat: m.basic({ color: '#3a1e14' }) },
    { bone: B.head, geo: box(0.36 * H, 0.1 * H, 0.35 * H, 0, hy + 0.17 * H, -0.01), mat: hairMat },
    ...eyeParts(m, H, hy + 0.05 * H, faceZ + 0.01, 0.08, 0.09),
  ];
  if (kit !== 'civil') {
    // Peito e barriga desenhados (mamilos e umbigo) para ler como "sem camisa".
    parts.push({ bone: B.torso, geo: merge([box(0.05, 0.05, 0.02, -0.14, 0.62, 0.195), box(0.05, 0.05, 0.02, 0.14, 0.62, 0.195), box(0.04, 0.05, 0.02, 0, 0.2, 0.195)]), mat: m.lambert({ color: '#6a3a2a' }) });
  }
  if (kit === 'pelado') parts.push({ bone: B.pelvis, geo: box(0.4, 0.34, 0.06, 0, -0.08, 0.2), mat: m.basic({ map: censorTex(tr.skin) }) });
  if (kit === 'boxe') parts.push({ bone: B.pelvis, geo: merge([box(0.6, 0.08, 0.38, 0, 0.08, 0), box(0.06, 0.3, 0.38, -0.27, -0.06, 0), box(0.06, 0.3, 0.38, 0.27, -0.06, 0)]), mat: m.lambert({ color: '#f0ede4' }) });
  if (kit === 'civil' && tr.helmet) parts.push({ bone: B.head, geo: merge([box(0.37 * H, 0.13 * H, 0.36 * H, 0, hy + 0.21 * H, -0.01), box(0.3 * H, 0.03 * H, 0.2 * H, 0, hy + 0.15 * H, 0.24 * H)]), mat: m.lambert({ color: '#c23b2e' }) });
  if (tr.beard) parts.push({ bone: B.head, geo: box(0.34 * H, 0.18 * H, 0.1 * H, 0, hy - 0.15 * H, faceZ - 0.02 * H), mat: hairMat });
  if (tr.mustache) parts.push({ bone: B.head, geo: box(0.3 * H, 0.05 * H, 0.06 * H, 0, hy - 0.07 * H, faceZ + 0.04 * H), mat: hairMat });
  return { parts, face: new THREE.Vector3(0, hy, faceZ), muzzle: new THREE.Vector3(0, 0, 0.3) };
}
