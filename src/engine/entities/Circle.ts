import * as THREE from 'three';
import type { CircleDef } from '../../episodes/schema';
import { CircleAction } from '../actions';
import { tex } from '../psx/textures';
import { hash1 } from '../rng';
import { easings, sampleRange } from '../timeline';
import type { BuildCtx, Entity, Frame } from './types';

/**
 * Círculo de transmutação no chão: o anel externo de símbolos acende primeiro, depois a figura interna;
 * os dois giram em sentidos opostos. Pode soltar uma coluna de luz.
 */
export class Circle implements Entity {
  readonly id: string;
  private readonly outer: THREE.Mesh;
  private readonly inner: THREE.Mesh;
  private readonly pillar: THREE.Mesh;
  private readonly light: THREE.PointLight;
  private readonly center: THREE.Vector3;

  constructor(def: CircleDef, ctx: BuildCtx) {
    this.id = def.id;
    const y = ctx.heightAt(def.pos[0], def.pos[2]) + def.pos[1] + 0.08;
    this.center = new THREE.Vector3(def.pos[0], y + 1, def.pos[2]);

    const glowMat = (map: THREE.Texture) => {
      const m = ctx.mats.basic({ map, color: def.color, transparent: true, opacity: 0, fog: false });
      m.blending = THREE.AdditiveBlending;
      m.depthWrite = false;
      return m;
    };
    const disc = new THREE.PlaneGeometry(def.radius * 2, def.radius * 2).rotateX(-Math.PI / 2);
    this.outer = new THREE.Mesh(disc, glowMat(tex.transmutation(false)));
    this.inner = new THREE.Mesh(disc.clone().scale(0.78, 1, 0.78), glowMat(tex.transmutation(true)));
    this.inner.position.y = 0.02;
    for (const m of [this.outer, this.inner]) {
      m.position.add(new THREE.Vector3(def.pos[0], y, def.pos[2]));
      m.renderOrder = 2;
      ctx.scene.add(m);
    }

    const pm = ctx.mats.basic({ color: def.color, transparent: true, opacity: 0, fog: false });
    pm.blending = THREE.AdditiveBlending;
    pm.depthWrite = false;
    pm.side = THREE.DoubleSide;
    this.pillar = new THREE.Mesh(new THREE.CylinderGeometry(def.radius * 0.85, def.radius, 40, 16, 1, true).translate(0, 20, 0), pm);
    this.pillar.position.set(def.pos[0], y, def.pos[2]);
    ctx.scene.add(this.pillar);

    this.light = new THREE.PointLight(def.color, 0, def.radius * 6, 1);
    this.light.position.set(def.pos[0], y + 2, def.pos[2]);
    ctx.scene.add(this.light);
  }

  update(f: Frame): void {
    const a = CircleAction.parse(f.tl.action(this.id, f.t));
    const k = easings.inOut(f.at.k);
    const glow = sampleRange(a.glow, k);
    const flick = 0.85 + 0.15 * hash1(Math.floor(f.t * 20));
    (this.outer.material as THREE.MeshBasicMaterial).opacity = Math.min(1, glow * 2) * flick;
    (this.inner.material as THREE.MeshBasicMaterial).opacity = Math.max(0, Math.min(1, glow * 2 - 1)) * flick;
    this.outer.rotation.y = f.t * 0.25;
    this.inner.rotation.y = -f.t * 0.45;
    const pillar = sampleRange(a.pillar, k);
    (this.pillar.material as THREE.MeshBasicMaterial).opacity = pillar * 0.35 * flick;
    this.pillar.visible = pillar > 0.01;
    this.light.intensity = (glow * 18 + pillar * 25) * flick;
    if (pillar > 0.5) f.shake += 0.1 * pillar;
  }

  anchor(): THREE.Vector3 {
    return this.center;
  }
}
