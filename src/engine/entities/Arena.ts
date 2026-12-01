import * as THREE from 'three';
import type { ArenaDef } from '../../episodes/schema';
import { ArenaAction } from '../actions';
import { box, civilianParts, cyl, merge } from '../models';
import { tex } from '../psx/textures';
import { hash1 } from '../rng';
import type { BuildCtx, Entity, Frame } from './types';

const SHIRTS = ['#c23b2e', '#2e5f9e', '#e0b23a', '#3d8b4f', '#e8e4da', '#7a3d8f', '#e07a2e', '#2a2a2e', '#d65a8a', '#4fa3b8'];

/**
 * Lugar fechado para duelos (comédia): ninguém foge.
 * - `coliseu`: piso de terra redondo, muro de pedra alto, arquibancada com plateia e tochas.
 * - `ringue`: ringue de boxe (lona, 3 cordas, corners vermelho/azul) com plateia em volta e luz forte de cima.
 * A plateia pula e agita os braços quando `cheer` > 0 (ordem do beat).
 */
export class Arena implements Entity {
  readonly id: string;
  private readonly crowd: THREE.InstancedMesh[];
  private readonly seats: { x: number; y: number; z: number; yaw: number; ph: number }[] = [];
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly light?: THREE.PointLight;

  constructor(private readonly def: ArenaDef, private readonly ctx: BuildCtx) {
    this.id = def.id;
    const m = ctx.mats;
    const [cx, , cz] = def.pos;
    const g = new THREE.Group();
    g.position.set(cx, ctx.heightAt(cx, cz), cz);
    const R = def.size;
    if (def.style === 'coliseu') {
      // Piso de terra batida (um pouco acima do chão para cobrir a grama).
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.1, 24).translate(0, 0.02, 0).toNonIndexed(), m.lambert({ map: tex.ground('dirt', 3) })));
      // Muro: blocos de pedra em anel, 3,2 m, com um portão fechado (grade).
      const wall: THREE.BufferGeometry[] = [];
      const N = 28;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        wall.push(box((2 * Math.PI * R) / N + 0.08, 3.2, 0.8).translate(0, 1.6, 0).rotateY(a).translate(Math.sin(a) * (R + 0.4), 0, Math.cos(a) * (R + 0.4)));
      }
      g.add(new THREE.Mesh(merge(wall), m.lambert({ map: tex.stone(31) })));
      const gate: THREE.BufferGeometry[] = [];
      for (let k = -4; k <= 4; k++) gate.push(box(0.08, 2.6, 0.08, k * 0.3, 1.3, 0));
      gate.push(box(2.6, 0.1, 0.1, 0, 2.6, 0), box(2.6, 0.1, 0.1, 0, 1.2, 0));
      g.add(new THREE.Mesh(merge(gate).translate(0, 0, -(R - 0.05)), m.lambert({ color: '#2a2622' })));
      // Arquibancada: 4 degraus de pedra subindo atrás do muro.
      const stands: THREE.BufferGeometry[] = [];
      for (let r = 0; r < 4; r++) stands.push(new THREE.CylinderGeometry(R + 1.6 + r * 1.1, R + 1.6 + r * 1.1, 0.5, 28, 1, true).translate(0, 3.2 + r * 0.55, 0).toNonIndexed());
      for (let r = 0; r < 4; r++) stands.push(new THREE.RingGeometry(R + 0.8 + r * 1.1, R + 1.9 + r * 1.1, 28).rotateX(-Math.PI / 2).translate(0, 3.45 + r * 0.55, 0).toNonIndexed());
      g.add(new THREE.Mesh(merge(stands), m.lambert({ map: tex.stone(32), side: THREE.DoubleSide })));
      // Tochas no alto do muro.
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) / 8) * Math.PI * 2;
        const t = new THREE.Mesh(merge([cyl(0.06, 0.8, 0, 3.6, 0, 4), box(0.25, 0.35, 0.25, 0, 4.1, 0)]), m.basic({ color: '#ffb347' }));
        t.position.set(Math.sin(a) * (R + 0.2), 0, Math.cos(a) * (R + 0.2));
        g.add(t);
      }
      for (let r = 0; r < 4; r++)
        for (let i = 0, n = Math.round(def.crowd / 4); i < n; i++) {
          const a = ((i + hash1(r * 31 + i) * 0.6) / n) * Math.PI * 2;
          const rr = R + 1.35 + r * 1.1;
          this.seats.push({ x: cx + Math.sin(a) * rr, y: g.position.y + 3.5 + r * 0.55, z: cz + Math.cos(a) * rr, yaw: a + Math.PI, ph: hash1(i * 7 + r) * 6 });
        }
    } else {
      // Ringue: tablado, lona clara, postes nos cantos, 3 cordas por lado.
      const S = R;
      const H0 = 0.12;
      g.add(new THREE.Mesh(box(2 * S + 1.2, H0, 2 * S + 1.2, 0, H0 / 2, 0), m.lambert({ color: '#1d1f2a' })));
      g.add(new THREE.Mesh(box(2 * S, 0.04, 2 * S, 0, H0 + 0.02, 0), m.lambert({ map: tex.hood('#d9d4c4') })));
      const posts: [number, number, string][] = [[-S, -S, '#c22a22'], [S, S, '#2a4fc2'], [-S, S, '#e8e4da'], [S, -S, '#e8e4da']];
      for (const [x, z, col] of posts) {
        g.add(new THREE.Mesh(box(0.22, 1.5, 0.22, x, H0 + 0.75, z), m.lambert({ color: '#2a2a2e' })));
        g.add(new THREE.Mesh(box(0.34, 1.0, 0.34, x, H0 + 0.75, z), m.lambert({ color: col })));
      }
      const ropes: THREE.BufferGeometry[] = [];
      for (const h of [0.55, 0.95, 1.35]) {
        ropes.push(box(2 * S, 0.05, 0.05, 0, H0 + h, -S), box(2 * S, 0.05, 0.05, 0, H0 + h, S));
        ropes.push(box(0.05, 0.05, 2 * S, -S, H0 + h, 0), box(0.05, 0.05, 2 * S, S, H0 + h, 0));
      }
      g.add(new THREE.Mesh(merge(ropes), m.lambert({ color: '#c22a22' })));
      // Piso do ginásio em volta e plateia em fileiras (cadeiras baixas).
      g.add(new THREE.Mesh(box(2 * S + 26, 0.04, 2 * S + 26, 0, 0.01, 0), m.lambert({ map: tex.hood('#2a2420') })));
      this.light = new THREE.PointLight('#fff2d8', 60, 30, 1.2);
      this.light.position.set(cx, g.position.y + 9, cz);
      ctx.scene.add(this.light);
      for (let r = 0; r < 4; r++) {
        const d = S + 3 + r * 1.3;
        const n = Math.round(def.crowd / 16);
        for (let side = 0; side < 4; side++)
          for (let i = 0; i < n; i++) {
            const u = (i + 0.5) / n * 2 - 1;
            const a = (side * Math.PI) / 2;
            const lx = u * d, lz = d;
            const x = cx + lx * Math.cos(a) + lz * Math.sin(a), z = cz - lx * Math.sin(a) + lz * Math.cos(a);
            this.seats.push({ x, y: g.position.y + r * 0.35, z, yaw: a + Math.PI, ph: hash1(i * 5 + side * 13 + r) * 6 });
          }
      }
    }
    ctx.scene.add(g);
    this.crowd = civilianParts(m).map((p) => {
      const im = new THREE.InstancedMesh(p.geo, p.mat, Math.max(1, this.seats.length));
      im.frustumCulled = false;
      ctx.scene.add(im);
      return im;
    });
    const col = new THREE.Color();
    this.seats.forEach((_, i) => this.crowd[0].setColorAt(i, col.set(SHIRTS[Math.floor(hash1(i * 3.7) * SHIRTS.length)])));
  }

  update(f: Frame): void {
    const a = ArenaAction.parse(this.ctx.tl.action(this.id, f.t));
    if (this.light) this.light.intensity = 60 * a.lights;
    this.seats.forEach((s, i) => {
      const hop = a.cheer * Math.max(0, Math.sin(f.t * 9 + s.ph)) * 0.25;
      this.e.set(0, s.yaw + Math.sin(f.t * 2 + s.ph) * 0.2 * a.cheer, 0);
      this.m4.compose(this.v.set(s.x, s.y + hop, s.z), this.q.setFromEuler(this.e), this.one);
      for (const im of this.crowd) im.setMatrixAt(i, this.m4);
    });
    for (const im of this.crowd) im.instanceMatrix.needsUpdate = true;
  }

  /** Âncoras da arena: "" (centro do piso), "crowd" (um trecho da plateia, para cortes de reação). */
  anchor(name: string): THREE.Vector3 | undefined {
    const [x, , z] = this.def.pos;
    if (name === 'crowd') {
      const s = this.seats[Math.floor(this.seats.length * 0.1)];
      return s ? new THREE.Vector3(s.x, s.y + 1.4, s.z) : undefined;
    }
    return new THREE.Vector3(x, this.ctx.heightAt(x, z) + 1, z);
  }
}
