import * as THREE from 'three';
import type { FaunaDef } from '../../episodes/schema';
import { FaunaAction } from '../actions';
import { box, merge } from '../models';
import type { PsxMaterials } from '../psx/materials';
import { canvasTexture, tex } from '../psx/textures';
import { hashString, Rng } from '../rng';
import type { BuildCtx, Entity, Frame } from './types';

type Kind = FaunaDef['species'][number]['type'];
type Anim = 'flapL' | 'flapR' | 'tail' | 'legsA' | 'legsB' | 'head' | 'arms';

interface PartSpec {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  /** Recebe cor por indivíduo (ex.: arara vermelha ou azul). */
  color?: boolean;
  anim?: { type: Anim; pivot: [number, number, number] };
}

interface Group {
  type: Kind;
  specs: PartSpec[];
  meshes: THREE.InstancedMesh[];
  items: { x: number; z: number; y: number; phase: number; r: number; yaw: number }[];
  area: [number, number, number, number];
}

const eyePair = (m: PsxMaterials, x: number, y: number, z: number, s: number, side = false): PartSpec[] => {
  // side = olhos nas laterais da cabeça (aves, capivara); senão, de frente.
  const w = (dx: number, dz: number, sz: number) => box(side ? 0.02 : sz, sz, side ? sz : 0.02, dx, y, dz);
  return [
    { geo: merge(side ? [w(-x, z, s), w(x, z, s)] : [w(-x, z, s), w(x, z, s)]), mat: m.basic({ color: '#f2efe6' }) },
    { geo: merge(side ? [w(-x - 0.012, z + 0.01, s * 0.55), w(x + 0.012, z + 0.01, s * 0.55)] : [box(s * 0.55, s * 0.6, 0.02, -x, y - s * 0.1, z + 0.012), box(s * 0.55, s * 0.6, 0.02, x, y - s * 0.1, z + 0.012)]), mat: m.basic({ color: '#0e0e0e' }) },
  ];
};

const wingTex = () =>
  canvasTexture(16, (g) => {
    g.fillStyle = '#d42a1f'; g.fillRect(0, 0, 16, 5);
    g.fillStyle = '#e8c020'; g.fillRect(0, 5, 16, 3);
    g.fillStyle = '#2a5fc0'; g.fillRect(0, 8, 16, 8);
  });

/** Modelos low-poly (olhando para +z), com partes articuladas e olhos. */
function speciesParts(type: Kind, m: PsxMaterials): PartSpec[] {
  switch (type) {
    case 'arara': {
      const wing = m.lambert({ map: wingTex(), side: THREE.DoubleSide });
      return [
        { geo: merge([box(0.34, 0.34, 0.75), box(0.3, 0.3, 0.32, 0, 0.14, 0.48), box(0.14, 0.04, 1.5, 0, -0.05, -1.05), box(0.1, 0.03, 1.2, 0.07, -0.06, -0.95)]), mat: m.lambert({ color: '#ffffff' }), color: true },
        { geo: merge([box(0.22, 0.2, 0.06, 0, 0.16, 0.65)]), mat: m.basic({ color: '#f0ece2' }) }, // rosto branco
        { geo: merge([box(0.12, 0.13, 0.16, 0, 0.12, 0.74), box(0.1, 0.06, 0.1, 0, 0.03, 0.72)]), mat: m.lambert({ color: '#d8ccb0' }) }, // bico
        ...eyePair(m, 0.08, 0.2, 0.66, 0.06),
        { geo: box(1.3, 0.04, 0.55, -0.82, 0.05, 0), mat: wing, anim: { type: 'flapL', pivot: [-0.17, 0.05, 0] } },
        { geo: box(1.3, 0.04, 0.55, 0.82, 0.05, 0), mat: wing, anim: { type: 'flapR', pivot: [0.17, 0.05, 0] } },
      ];
    }
    case 'macaco': {
      const fur = m.lambert({ map: tex.fur('#4a3220') });
      return [
        { geo: merge([box(0.45, 0.6, 0.35, 0, 0.55, 0), box(0.38, 0.36, 0.36, 0, 1.05, 0.05), box(0.1, 0.12, 0.08, -0.22, 1.1, 0.05), box(0.1, 0.12, 0.08, 0.22, 1.1, 0.05)]), mat: fur },
        { geo: merge([box(0.26, 0.2, 0.06, 0, 1.0, 0.24), box(0.16, 0.08, 0.06, 0, 0.92, 0.27)]), mat: m.lambert({ color: '#c09a78' }) }, // cara
        ...eyePair(m, 0.06, 1.07, 0.275, 0.07),
        { geo: merge([box(0.13, 0.55, 0.13, -0.3, 0.55, 0.05), box(0.13, 0.55, 0.13, 0.3, 0.55, 0.05)]), mat: fur, anim: { type: 'arms', pivot: [0, 0.8, 0.05] } },
        { geo: merge([box(0.14, 0.4, 0.14, -0.14, 0.15, 0.05), box(0.14, 0.4, 0.14, 0.14, 0.15, 0.05)]), mat: fur },
        { geo: merge([box(0.08, 0.08, 0.7, 0, 0.35, -0.45), box(0.08, 0.5, 0.08, 0, 0.6, -0.8)]), mat: fur, anim: { type: 'tail', pivot: [0, 0.35, -0.15] } },
      ];
    }
    case 'jacare': {
      const hide = m.lambert({ map: tex.caiman() });
      const scutes: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) scutes.push(box(0.12, 0.1, 0.18, -0.18, 0.2, 1.0 - i * 0.4), box(0.12, 0.1, 0.18, 0.18, 0.2, 1.0 - i * 0.4));
      const teeth: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) teeth.push(box(0.04, 0.07, 0.04, -0.17, -0.05, 1.65 + i * 0.17), box(0.04, 0.07, 0.04, 0.17, -0.05, 1.65 + i * 0.17));
      return [
        { geo: merge([box(0.95, 0.32, 2.4, 0, 0, 0), box(0.62, 0.26, 0.6, 0, 0, 1.45), box(0.38, 0.18, 1.1, 0, -0.03, 2.2), ...scutes]), mat: hide },
        { geo: merge([box(0.14, 0.1, 0.1, -0.18, 0.18, 1.5), box(0.14, 0.1, 0.1, 0.18, 0.18, 1.5), box(0.07, 0.05, 0.07, -0.08, 0.08, 2.7), box(0.07, 0.05, 0.07, 0.08, 0.08, 2.7)]), mat: hide }, // calombos dos olhos e narinas
        { geo: merge([box(0.08, 0.06, 0.03, -0.18, 0.2, 1.56), box(0.08, 0.06, 0.03, 0.18, 0.2, 1.56)]), mat: m.basic({ color: '#e0c83a' }) }, // olhos amarelos
        { geo: merge(teeth), mat: m.basic({ color: '#e8e4d4' }) },
        {
          geo: merge([box(0.18, 0.12, 0.5, -0.55, -0.12, 0.8).rotateY(0.6), box(0.18, 0.12, 0.5, 0.55, -0.12, -0.8).rotateY(0.6)]),
          mat: hide,
          anim: { type: 'legsA', pivot: [0, -0.1, 0] },
        },
        {
          geo: merge([box(0.18, 0.12, 0.5, 0.55, -0.12, 0.8).rotateY(-0.6), box(0.18, 0.12, 0.5, -0.55, -0.12, -0.8).rotateY(-0.6)]),
          mat: hide,
          anim: { type: 'legsB', pivot: [0, -0.1, 0] },
        },
        { geo: merge([box(0.6, 0.26, 1.3, 0, 0, -1.8), box(0.32, 0.2, 1.3, 0, 0, -3.0), box(0.06, 0.12, 2.4, 0, 0.18, -2.4)]), mat: hide, anim: { type: 'tail', pivot: [0, 0, -1.2] } },
      ];
    }
    case 'capivara': {
      const fur = m.lambert({ map: tex.fur('#7a5a36', 28) });
      const HEAD = { type: 'head' as Anim, pivot: [0, 0.8, 0.6] as [number, number, number] };
      return [
        { geo: merge([box(0.85, 0.75, 1.35, 0, 0.62, 0), ...[[-0.27, 0.4], [0.27, 0.4], [-0.27, -0.4], [0.27, -0.4]].map(([x, z]) => box(0.16, 0.32, 0.16, x, 0.16, z))]), mat: fur },
        { geo: merge([box(0.52, 0.5, 0.62, 0, 0.8, 0.9), box(0.4, 0.38, 0.12, 0, 0.76, 1.24), box(0.1, 0.1, 0.06, -0.18, 1.08, 0.72), box(0.1, 0.1, 0.06, 0.18, 1.08, 0.72)]), mat: fur, anim: HEAD },
        { geo: box(0.3, 0.1, 0.03, 0, 0.76, 1.31), mat: m.basic({ color: '#2a1a10' }), anim: HEAD }, // focinho
        ...eyePair(m, 0.27, 0.96, 0.96, 0.06, true).map((p) => ({ ...p, anim: HEAD })),
      ];
    }
    case 'onca': {
      const coat = m.lambert({ map: tex.jaguar() });
      return [
        { geo: merge([box(0.72, 0.7, 1.9, 0, 0.88, 0), box(0.56, 0.52, 0.6, 0, 1.05, 1.15), box(0.14, 0.16, 0.08, -0.2, 1.36, 1.0), box(0.14, 0.16, 0.08, 0.2, 1.36, 1.0)]), mat: coat },
        { geo: box(0.32, 0.22, 0.16, 0, 0.92, 1.46), mat: m.lambert({ color: '#e8d8b0' }) }, // focinho
        { geo: box(0.1, 0.07, 0.04, 0, 0.98, 1.55), mat: m.basic({ color: '#2a1a14' }) }, // nariz
        { geo: merge([box(0.1, 0.07, 0.02, -0.15, 1.12, 1.46), box(0.1, 0.07, 0.02, 0.15, 1.12, 1.46)]), mat: m.basic({ color: '#f0d040', fog: false }) }, // olhos que brilham
        { geo: merge([box(0.2, 0.6, 0.2, -0.24, 0.3, 0.7), box(0.2, 0.6, 0.2, 0.24, 0.3, -0.7)]), mat: coat, anim: { type: 'legsA', pivot: [0, 0.6, 0] } },
        { geo: merge([box(0.2, 0.6, 0.2, 0.24, 0.3, 0.7), box(0.2, 0.6, 0.2, -0.24, 0.3, -0.7)]), mat: coat, anim: { type: 'legsB', pivot: [0, 0.6, 0] } },
        { geo: merge([box(0.12, 0.12, 0.8, 0, 1.0, -1.35).rotateX(0.35), box(0.1, 0.1, 0.5, 0, 0.62, -1.85)]), mat: coat, anim: { type: 'tail', pivot: [0, 1.05, -0.95] } },
      ];
    }
  }
}

const MACAW = ['#d42a1f', '#d42a1f', '#2a6fd4', '#d42a1f'];

/** Fauna: araras em bando, macacos nas copas, jacarés no rio, capivaras pastando e onça à noite. */
export class Fauna implements Entity {
  readonly id: string;
  private readonly groups: Group[] = [];
  private readonly m4 = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly tmpM = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3(1, 1, 1);
  private readonly anchors = new Map<string, THREE.Vector3>();

  constructor(def: FaunaDef, private readonly ctx: BuildCtx) {
    this.id = def.id;
    const rng = new Rng(hashString(def.id));
    for (const sp of def.species) {
      const specs = speciesParts(sp.type, ctx.mats);
      const meshes = specs.map((p) => {
        const mesh = new THREE.InstancedMesh(p.geo, p.mat, sp.count);
        mesh.frustumCulled = false;
        ctx.scene.add(mesh);
        return mesh;
      });
      const [x0, x1, z0, z1] = sp.area;
      const items = Array.from({ length: sp.count }, (_, i) => {
        specs.forEach((p, k) => p.color && meshes[k].setColorAt(i, new THREE.Color(MACAW[i % MACAW.length])));
        return { x: rng.range(x0, x1), z: rng.range(z0, z1), y: sp.y ?? 0, phase: rng.next() * 6.28, r: rng.range(0.6, 1.4), yaw: rng.next() * 6.28 };
      });
      this.groups.push({ type: sp.type, specs, meshes, items, area: sp.area });
    }
  }

  /** Rotação local de uma parte articulada. */
  private animate(type: Anim, t: number, ph: number, walking: boolean): THREE.Euler {
    switch (type) {
      case 'flapL': return this.e.set(0, 0, Math.sin(t * 11 + ph) * 0.7);
      case 'flapR': return this.e.set(0, 0, -Math.sin(t * 11 + ph) * 0.7);
      case 'tail': return this.e.set(0, Math.sin(t * 1.4 + ph) * 0.3, 0);
      case 'legsA': return this.e.set(walking ? Math.sin(t * 6 + ph) * 0.45 : 0, 0, 0);
      case 'legsB': return this.e.set(walking ? -Math.sin(t * 6 + ph) * 0.45 : 0, 0, 0);
      case 'head': return this.e.set(Math.max(0, Math.sin(t * 0.6 + ph)) * 0.6, 0, 0);
      case 'arms': return this.e.set(Math.sin(t * 2 + ph) * 0.5, 0, 0);
    }
  }

  update(f: Frame): void {
    const a = FaunaAction.parse(f.tl.action(this.id, f.t));
    const t = f.t;
    for (const g of this.groups) {
      const visible = a.show ? a.show.includes(g.type) : g.type !== 'onca' || f.night > 0.5;
      const [x0, x1, z0, z1] = g.area;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      g.items.forEach((it, i) => {
        let yaw = it.yaw, pitch = 0, roll = 0, walking = false;
        switch (g.type) {
          case 'arara': {
            const ang = t * 0.35 * it.r + it.phase;
            const rad = Math.min(x1 - x0, z1 - z0) * 0.35 * (0.7 + 0.3 * it.r);
            this.v.set(cx + Math.cos(ang) * rad, 15 + it.y + Math.sin(t * 1.3 + it.phase) * 1.2 + it.r * 3, cz + Math.sin(ang) * rad);
            yaw = -ang;
            roll = 0.3;
            break;
          }
          case 'macaco': {
            const cycle = (t * 0.25 + it.phase) % 1;
            const jump = cycle > 0.85 ? Math.sin(((cycle - 0.85) / 0.15) * Math.PI) : 0;
            this.v.set(it.x + jump * 2, 10 + it.y + jump * 1.5, it.z);
            yaw = it.yaw + Math.sin(t * 0.7 + it.phase) * 0.6;
            break;
          }
          case 'jacare': {
            const drift = Math.sin(t * 0.05 + it.phase) * 6;
            this.v.set(it.x + drift, 0.12 + Math.sin(t * 0.8 + it.phase) * 0.03, it.z);
            yaw = Math.PI / 2 + Math.sin(t * 0.1 + it.phase) * 0.3;
            walking = true; // patas remando devagar
            break;
          }
          case 'capivara': {
            this.v.set(it.x, this.ctx.heightAt(it.x, it.z), it.z);
            break;
          }
          case 'onca': {
            const along = ((t * 1.2 + it.phase * 10) % 40) - 20;
            this.v.set(it.x + along, this.ctx.heightAt(it.x + along, it.z), it.z);
            yaw = Math.PI / 2;
            walking = true;
            break;
          }
        }
        const sc = visible ? (g.type === 'jacare' ? 1.5 : 1) : 0;
        this.m4.compose(this.v, this.q.setFromEuler(this.e.set(pitch, yaw, roll)), this.s.set(sc, sc, sc));
        g.meshes.forEach((mesh, k) => {
          const an = g.specs[k].anim;
          if (!an) return mesh.setMatrixAt(i, this.m4);
          const [px, py, pz] = an.pivot;
          const rot = this.animate(an.type, t * (g.type === 'jacare' ? 0.35 : 1), it.phase, walking);
          this.local.makeTranslation(px, py, pz).multiply(this.tmpM.makeRotationFromEuler(rot)).multiply(this.tmpM.clone().makeTranslation(-px, -py, -pz));
          mesh.setMatrixAt(i, this.tmpM.copy(this.m4).multiply(this.local));
        });
        if (i === 0) this.anchors.set(g.type, this.v.clone().add(new THREE.Vector3(0, g.type === 'jacare' ? 0.2 : 0.6, 0)));
      });
      g.meshes.forEach((mesh) => {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      });
    }
  }

  /** Âncoras: "fauna.arara", "fauna.jacare"... (o primeiro bicho de cada espécie). */
  anchor(name: string): THREE.Vector3 | undefined {
    return this.anchors.get(name) ?? this.anchors.values().next().value;
  }
}
