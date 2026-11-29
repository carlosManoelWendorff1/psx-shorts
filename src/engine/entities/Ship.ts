import * as THREE from 'three';
import type { ShipDef } from '../../episodes/schema';
import { ShipAction } from '../actions';
import { caravel } from '../models';
import { hash1 } from '../rng';
import { easings, sampleRange } from '../timeline';
import type { BuildCtx, Entity, Frame } from './types';

/** Caravela: balança na água e pode chegar ou partir navegando (offset ao longo da proa). */
export class Ship implements Entity {
  readonly id: string;
  private readonly root: THREE.Group;
  private readonly base: THREE.Vector3;
  private readonly center = new THREE.Vector3();
  private readonly seed: number;

  constructor(def: ShipDef, ctx: BuildCtx) {
    this.id = def.id;
    this.root = caravel(ctx.mats);
    this.root.rotation.y = def.rotY;
    this.base = new THREE.Vector3(...def.pos);
    this.root.position.copy(this.base);
    this.seed = hash1(def.pos[0] * 13 + def.pos[2]) * 10;
    ctx.scene.add(this.root);
  }

  update(f: Frame): void {
    const a = ShipAction.parse(f.tl.action(this.id, f.t));
    const back = sampleRange(a.offset, easings.inOut(f.at.k));
    const yaw = this.root.rotation.y;
    const t = f.t + this.seed;
    this.root.position.set(this.base.x - Math.sin(yaw) * back, this.base.y - 0.6 + Math.sin(t * 0.9) * 0.15, this.base.z - Math.cos(yaw) * back);
    this.root.rotation.z = Math.sin(t * 0.7) * 0.03;
    this.root.rotation.x = Math.sin(t * 0.5) * 0.015;
    this.center.copy(this.root.position).add(new THREE.Vector3(0, 4, 0));
  }

  /** Âncoras: "" (navio), "sail" (vela grande com a cruz), "bow" (proa). */
  anchor(name: string): THREE.Vector3 {
    if (name === 'sail' || name === 'bow') {
      this.root.updateWorldMatrix(true, false);
      return new THREE.Vector3(0, name === 'sail' ? 8.5 : 2.6, name === 'sail' ? -0.8 : 8.5).applyMatrix4(this.root.matrixWorld);
    }
    return this.center;
  }
}
