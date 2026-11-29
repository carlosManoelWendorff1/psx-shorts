import * as THREE from 'three';
import type { Shape, TacticsDef, Vec2 } from '../../episodes/schema';
import { TacticsAction } from '../actions';
import { box } from '../models';
import type { BuildCtx, Entity, Frame } from './types';

const COLORS = { ally: '#47c8ff', enemy: '#ff3b2f', neutral: '#f2d64b' } as const;
const DASH = 1.3;
const DRAW_TIME = 0.9;

interface Built {
  mesh: THREE.InstancedMesh;
  count: number;
}

/**
 * Marcações táticas no chão, como num briefing militar: setas de avanço, arcos de tiro, zonas.
 * Elas se "desenham" ao entrar no beat e piscam levemente.
 */
export class Tactics implements Entity {
  readonly id: string;
  private readonly shapes = new Map<string, Built>();

  constructor(def: TacticsDef, private readonly ctx: BuildCtx) {
    this.id = def.id;
    for (const [name, shape] of Object.entries(def.shapes)) this.shapes.set(name, this.build(shape));
  }

  private build(shape: Shape): Built {
    const pts = this.path(shape);
    const dashes: { p: THREE.Vector3; yaw: number; len: number }[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const mid = new THREE.Vector3((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
      mid.y = this.ctx.heightAt(mid.x, mid.z) + 0.25;
      dashes.push({ p: mid, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), len: Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.6 });
    }
    if (shape.type === 'arrow' && pts.length >= 2) {
      const a = pts[pts.length - 2], b = pts[pts.length - 1];
      const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
      for (const side of [-1, 1]) {
        const y2 = yaw + Math.PI + side * 0.6;
        const p = new THREE.Vector3(b[0] + Math.sin(y2) * 1.1, 0, b[1] + Math.cos(y2) * 1.1);
        p.y = this.ctx.heightAt(p.x, p.z) + 0.25;
        dashes.push({ p, yaw: y2, len: 2.2 });
      }
    }
    const mesh = new THREE.InstancedMesh(box(0.55, 0.12, 1), this.ctx.mats.basic({ color: COLORS[shape.color], fog: false }), dashes.length);
    mesh.frustumCulled = false;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    dashes.forEach((d, i) => {
      m4.compose(d.p, q.setFromAxisAngle(up, d.yaw), new THREE.Vector3(1, 1, d.len));
      mesh.setMatrixAt(i, m4);
    });
    mesh.count = 0;
    this.ctx.scene.add(mesh);
    return { mesh, count: dashes.length };
  }

  /** Converte a forma em pontos no chão, espaçados de DASH. */
  private path(s: Shape): Vec2[] {
    const sample = (fn: (k: number) => Vec2, length: number): Vec2[] => {
      const n = Math.max(2, Math.ceil(length / DASH));
      return Array.from({ length: n + 1 }, (_, i) => fn(i / n));
    };
    switch (s.type) {
      case 'arrow': {
        const [x0, z0] = s.from, [x1, z1] = s.to;
        const len = Math.hypot(x1 - x0, z1 - z0);
        const nx = -(z1 - z0) / len, nz = (x1 - x0) / len;
        return sample((k) => {
          const b = Math.sin(k * Math.PI) * s.bend;
          return [x0 + (x1 - x0) * k + nx * b, z0 + (z1 - z0) * k + nz * b];
        }, len);
      }
      case 'arc':
      case 'circle': {
        const from = s.type === 'arc' ? s.from : 0, to = s.type === 'arc' ? s.to : 360;
        const rad = (d: number) => (d * Math.PI) / 180;
        return sample((k) => {
          const a = rad(from + (to - from) * k);
          return [s.center[0] + Math.sin(a) * s.radius, s.center[1] - Math.cos(a) * s.radius];
        }, Math.abs(rad(to - from)) * s.radius);
      }
      case 'line': {
        const out: Vec2[] = [];
        for (let i = 0; i < s.points.length - 1; i++) {
          const [x0, z0] = s.points[i], [x1, z1] = s.points[i + 1];
          const seg = sample((k) => [x0 + (x1 - x0) * k, z0 + (z1 - z0) * k], Math.hypot(x1 - x0, z1 - z0));
          out.push(...(i ? seg.slice(1) : seg));
        }
        return out;
      }
    }
  }

  update(f: Frame): void {
    const show = new Set(TacticsAction.parse(f.tl.action(this.id, f.t)).show);
    const blink = Math.floor(f.t * 4) % 6 !== 0;
    for (const [name, b] of this.shapes) {
      const on = show.has(name);
      b.mesh.count = on && blink ? Math.ceil(b.count * Math.min(1, f.at.local / DRAW_TIME)) : on ? Math.ceil(b.count * Math.min(1, f.at.local / DRAW_TIME)) : 0;
      b.mesh.visible = on && (blink || f.at.local < DRAW_TIME);
    }
  }
}
