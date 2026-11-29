import * as THREE from 'three';
import type { PortalDef } from '../../episodes/schema';
import { PortalAction } from '../actions';
import { box } from '../models';
import { tex } from '../psx/textures';
import { hash1 } from '../rng';
import { easings, sampleRange } from '../timeline';
import type { BuildCtx, Entity, Frame } from './types';

const PARTICLES = 60;

/** Portal mágico: anel de pedra, vórtice girando, faíscas sendo sugadas, luz pulsando. */
export class Portal implements Entity {
  readonly id: string;
  private readonly root = new THREE.Group();
  private readonly vortex: THREE.Mesh;
  private readonly swirl: THREE.Texture;
  private readonly ring: THREE.Mesh;
  private readonly sparks: THREE.InstancedMesh;
  private readonly light: THREE.PointLight;
  private readonly center = new THREE.Vector3();
  private readonly m4 = new THREE.Matrix4();
  private readonly v = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();

  constructor(private readonly def: PortalDef, ctx: BuildCtx) {
    this.id = def.id;
    const r = def.radius;
    const y0 = ctx.heightAt(def.pos[0], def.pos[2]) + def.pos[1];
    this.root.position.set(def.pos[0], y0 + r + 0.2, def.pos[2]);
    this.root.rotation.y = def.rotY;
    ctx.scene.add(this.root);

    // Anel de pedra + monólitos.
    if (def.frame) {
      const stone = ctx.mats.lambert({ map: tex.stone(5) });
      this.root.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.55, 5, 14), stone));
      for (const x of [-1, 1]) this.root.add(new THREE.Mesh(box(1.3, r * 2 + 2.4, 1.3, x * (r + 1.1), -0.4, 0), stone));
    }
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.93, 0.18, 4, 24), ctx.mats.basic({ color: def.color, fog: false }));
    this.root.add(this.ring);

    this.swirl = tex.swirl(def.color);
    this.swirl.center.set(0.5, 0.5);
    this.vortex = new THREE.Mesh(
      new THREE.CircleGeometry(r * 0.9, 20),
      ctx.mats.basic({ map: this.swirl, transparent: true, opacity: 0.92, fog: false }),
    );
    (this.vortex.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
    this.root.add(this.vortex);

    this.sparks = new THREE.InstancedMesh(box(0.15, 0.15, 0.15), ctx.mats.basic({ color: '#e6d2ff', fog: false }), PARTICLES);
    this.sparks.frustumCulled = false;
    this.root.add(this.sparks);

    this.light = new THREE.PointLight(def.color, 0, 50, 1);
    this.light.position.set(0, 0, 2);
    this.root.add(this.light);
    this.center.copy(this.root.position);
  }

  update(f: Frame): void {
    const a = PortalAction.parse(f.tl.action(this.id, f.t));
    const k = easings.inOut(f.at.k);
    const unstable = sampleRange(a.unstable, k);
    let open = sampleRange(a.open, k);
    if (unstable > 0) open *= 1 - unstable * 0.35 * hash1(Math.floor(f.t * 14));
    const o = Math.max(0.001, open);

    this.vortex.scale.setScalar(o);
    this.ring.scale.setScalar(Math.max(0.001, Math.min(1, open * 1.2)));
    this.ring.visible = this.vortex.visible = open > 0.01;
    this.swirl.rotation = -f.t * 1.6;
    this.light.intensity = open * (22 + Math.sin(f.t * 5) * 5) * (unstable > 0 && hash1(Math.floor(f.t * 9) + 3) > 0.7 ? 0.3 : 1);

    const r = this.def.radius;
    for (let i = 0; i < PARTICLES; i++) {
      const life = (f.t * 0.45 + hash1(i)) % 1; // 0 = longe, 1 = sugada
      const ang = hash1(i + 50) * Math.PI * 2 + life * 4;
      const rad = r * (1.9 - life * 1.8);
      this.v.set(Math.cos(ang) * rad, Math.sin(ang) * rad, (1 - life) * 2.5 * (hash1(i + 9) - 0.3));
      const sc = open > 0.05 ? 1 - life * 0.7 : 0;
      this.m4.compose(this.v, this.q, this.s.set(sc, sc, sc));
      this.sparks.setMatrixAt(i, this.m4);
    }
    this.sparks.instanceMatrix.needsUpdate = true;
    if (unstable > 0.3) f.shake += 0.04 * unstable;
  }

  anchor(): THREE.Vector3 {
    return this.center;
  }

  vars(f: Frame): Record<string, number> {
    const a = PortalAction.parse(f.tl.action(this.id, f.t));
    return { open: Math.round(sampleRange(a.open, f.at.k) * 100) };
  }
}
