import * as THREE from 'three';
import type { PalisadeDef } from '../../episodes/schema';
import { PalisadeAction } from '../actions';
import { merge } from '../models';
import { tex } from '../psx/textures';
import { hash1 } from '../rng';
import { sampleRange } from '../timeline';
import type { BuildCtx, Entity, Frame } from './types';

/** Paliçada de troncos pontudos em círculo, com portão. Ergue-se tronco a tronco conforme `built`. */
export class Palisade implements Entity {
  readonly id: string;
  private readonly logs: THREE.InstancedMesh;
  private readonly spots: { x: number; z: number; y: number; h: number; tilt: number }[] = [];
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly center: THREE.Vector3;

  constructor(def: PalisadeDef, ctx: BuildCtx) {
    this.id = def.id;
    const [cx, cz] = def.center;
    const step = 0.55;
    const n = Math.floor((2 * Math.PI * def.radius) / step);
    for (let i = 0; i < n; i++) {
      const deg = (i / n) * 360;
      const d = Math.abs(((deg - def.gateAt + 540) % 360) - 180);
      if (d < def.gate / 2) continue;
      const a = (deg * Math.PI) / 180;
      const x = cx + Math.sin(a) * def.radius, z = cz + Math.cos(a) * def.radius;
      this.spots.push({ x, z, y: ctx.heightAt(x, z), h: 3.2 + hash1(i) * 1.2, tilt: (hash1(i + 9) - 0.5) * 0.12 });
    }
    // Tronco de altura 1 (escala em y) com ponta afiada.
    const geo = merge([new THREE.CylinderGeometry(0.26, 0.28, 1, 5).translate(0, 0.5, 0), new THREE.ConeGeometry(0.27, 0.15, 5).translate(0, 1.07, 0)]);
    this.logs = new THREE.InstancedMesh(geo, ctx.mats.lambert({ map: tex.bark() }), this.spots.length);
    this.logs.frustumCulled = false;
    ctx.scene.add(this.logs);
    this.center = new THREE.Vector3(cx, 2, cz);
  }

  update(f: Frame): void {
    const a = PalisadeAction.parse(f.tl.action(this.id, f.t));
    // "built" herda: sem ordem no beat, mantém o valor final do último beat que definiu.
    let built = sampleRange(a.built, f.at.k);
    if (f.tl.at(f.t).beat.actions[this.id] === undefined) {
      for (let i = f.at.beat.index - 1; i >= 0; i--) {
        const prev = f.tl.beats[i].actions[this.id];
        if (prev) { built = sampleRange(PalisadeAction.parse(prev).built, 1); break; }
      }
    }
    const shown = built * this.spots.length;
    this.spots.forEach((s, i) => {
      const grow = Math.max(0, Math.min(1, shown - i));
      this.q.setFromEuler(this.e.set(s.tilt, 0, s.tilt * 0.7));
      this.m4.compose(new THREE.Vector3(s.x, s.y - 0.3, s.z), this.q, new THREE.Vector3(1, s.h * grow + 0.0001, 1));
      this.logs.setMatrixAt(i, this.m4);
    });
    this.logs.instanceMatrix.needsUpdate = true;
  }

  anchor(): THREE.Vector3 {
    return this.center;
  }
}
