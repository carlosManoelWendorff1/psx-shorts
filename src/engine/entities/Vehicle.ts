import * as THREE from 'three';
import type { VehicleDef } from '../../episodes/schema';
import { VehicleAction } from '../actions';
import { apc, box, jeep } from '../models';
import { hash1 } from '../rng';
import { easings, sampleRange } from '../timeline';
import type { BuildCtx, Entity, Frame } from './types';
import { Tracers } from './Tracers';

export class Vehicle implements Entity {
  readonly id: string;
  private readonly root = new THREE.Group();
  private readonly spots: THREE.SpotLight[] = [];
  private readonly lamps: THREE.Mesh;
  private readonly lampOn: THREE.MeshBasicMaterial;
  private readonly lampOff: THREE.Material;
  private readonly center = new THREE.Vector3();
  private readonly turret?: THREE.Group;
  private readonly muzzleLocal?: THREE.Vector3;
  private readonly flash?: THREE.Mesh;
  private readonly tracers?: Tracers;
  private readonly tmp = new THREE.Vector3();

  constructor(def: VehicleDef, ctx: BuildCtx) {
    this.id = def.id;
    const built = def.model === 'apc' ? apc(ctx.mats, def.color, def.flagBR) : { ...jeep(ctx.mats, def.color), turret: undefined, muzzle: undefined };
    this.root.add(built.group);
    this.root.position.set(def.pos[0], ctx.heightAt(def.pos[0], def.pos[2]) + def.pos[1], def.pos[2]);
    this.root.rotation.y = def.rotY;
    ctx.scene.add(this.root);
    this.lamps = built.lamps;
    this.lampOff = built.lamps.material as THREE.Material;
    this.lampOn = ctx.mats.basic({ color: '#fff6d0', fog: false });

    for (const p of built.headlights) {
      const s = new THREE.SpotLight('#fff2c4', 0, 70, 0.45, 0.5, 1);
      s.position.copy(p);
      s.target.position.copy(p).add(new THREE.Vector3(0, -0.6, 10));
      this.root.add(s, s.target);
      this.spots.push(s);
    }
    if (built.turret && built.muzzle) {
      this.turret = built.turret;
      this.muzzleLocal = built.muzzle;
      this.flash = new THREE.Mesh(box(0.5, 0.5, 0.5), ctx.mats.basic({ color: '#fff1a8', fog: false }));
      this.flash.position.copy(built.muzzle).add(new THREE.Vector3(0, 0, 0.3));
      this.turret.add(this.flash);
      this.tracers = new Tracers(ctx.scene, 14, '#ffe9a8');
    }
    this.center.copy(this.root.position).add(new THREE.Vector3(0, 1.5, 0));
    this.base = this.root.position.clone();
  }

  private readonly base: THREE.Vector3;

  update(f: Frame): void {
    const a = VehicleAction.parse(f.tl.action(this.id, f.t));
    // Chegando em cena: recua ao longo da direção do veículo.
    const back = sampleRange(a.offset, easings.out(f.at.k));
    this.root.position.set(this.base.x - Math.sin(this.root.rotation.y) * back, this.base.y, this.base.z - Math.cos(this.root.rotation.y) * back);
    for (const s of this.spots) s.intensity = a.headlights ? 40 : 0;
    this.lamps.material = a.headlights ? this.lampOn : this.lampOff;
    if (!this.turret) return;

    const firing = a.firing && !!a.target;
    if (firing) {
      // Torre gira para o alvo.
      const target = f.resolve(a.target!);
      this.tmp.copy(target);
      this.root.worldToLocal(this.tmp);
      this.turret.rotation.y = Math.atan2(this.tmp.x - this.turret.position.x, this.tmp.z - this.turret.position.z);
      this.root.updateMatrixWorld(true);
      const muzzle = this.turret.localToWorld(this.muzzleLocal!.clone());
      this.tracers!.update(f.t, [muzzle], target, 6, 4);
      f.shake += 0.05;
    } else this.tracers!.update(f.t, [], null, 0);
    this.flash!.visible = firing && hash1(Math.floor(f.t * 16)) > 0.45;
  }

  anchor(): THREE.Vector3 {
    return this.center;
  }
}
