import * as THREE from 'three';
import type { TownDef } from '../../episodes/schema';
import { church, house, lampPost } from '../models';
import { tex } from '../psx/textures';
import { hashString, Rng } from '../rng';
import type { BuildCtx, Entity, Frame } from './types';

const FRAMES = ['#2f5f9e', '#3d7a4a', '#c99a2e', '#9c2f2f', '#6b3f8a', '#2f5f9e'];
const DEPTH = 8;

/**
 * Praça de cidade colonial mineira: calçamento de pedra, fileiras de casarões coloridos,
 * igreja barroca no lado norte (-z) e postes com lanterna acesa.
 */
export class Town implements Entity {
  readonly id: string;
  private readonly lights: THREE.PointLight[] = [];
  private readonly anchors: Record<string, THREE.Vector3>;

  constructor(def: TownDef, ctx: BuildCtx) {
    this.id = def.id;
    const rng = new Rng(hashString(def.id) + def.seed);
    const [cx, cz] = def.center;
    const [W, D] = def.square;
    const root = new THREE.Group();
    ctx.scene.add(root);

    // Calçamento.
    const cobble = tex.cobble();
    const size = Math.max(W, D) + 60;
    cobble.repeat.set(size / 3, size / 3);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size, 32, 32).rotateX(-Math.PI / 2), ctx.mats.lambert({ map: cobble }));
    ground.position.set(cx, 0.03, cz);
    root.add(ground);

    // Uma fileira de casarões encostados, de `from` a `to` ao longo do eixo da fileira.
    const row = (length: number, place: (along: number, w: number) => [number, number, number]) => {
      let along = -length / 2;
      while (along < length / 2 - 3) {
        const w = Math.min(rng.range(6, 9.5), length / 2 - along);
        const h = rng.range(5.5, 9.5);
        const hs = house(ctx.mats, { w, h, d: DEPTH, frame: FRAMES[rng.int(FRAMES.length)], seed: rng.int(1000) });
        const [x, z, rot] = place(along + w / 2, w);
        hs.position.set(x, 0, z);
        hs.rotation.y = rot;
        root.add(hs);
        along += w;
      }
    };
    row(D + 16, (a) => [cx + W / 2 + DEPTH / 2 + 4, cz + a, -Math.PI / 2]); // leste, olhando para -x
    row(D + 16, (a) => [cx - W / 2 - DEPTH / 2 - 4, cz - a, Math.PI / 2]); // oeste
    row(W, (a) => [cx + a, cz + D / 2 + DEPTH / 2 + 4, Math.PI]); // sul

    // Igreja no norte, com casarões dos lados.
    const ch = church(ctx.mats);
    const churchZ = cz - D / 2 - 4;
    ch.position.set(cx, 0, churchZ);
    root.add(ch);
    for (const side of [-1, 1]) {
      row(W / 2 - 12, (a) => [cx + side * (W / 4 + 6) + a, churchZ - DEPTH / 2 + 1, 0]);
    }

    // Postes nas bordas da praça.
    for (let i = 0; i < def.lamps; i++) {
      const side = i % 2 ? 1 : -1;
      const z = cz - D / 2 + ((Math.floor(i / 2) + 0.5) / Math.ceil(def.lamps / 2)) * D;
      const { group, lantern } = lampPost(ctx.mats);
      group.position.set(cx + side * (W / 2 - 1), 0, z);
      group.rotation.y = side > 0 ? Math.PI : 0;
      root.add(group);
      const light = new THREE.PointLight('#ffb04a', 0, 20, 1.3);
      group.updateMatrixWorld(true);
      light.position.copy(group.localToWorld(lantern.clone()));
      ctx.scene.add(light);
      this.lights.push(light);
    }

    this.anchors = {
      '': new THREE.Vector3(cx, 1.5, cz),
      church: new THREE.Vector3(cx, 8, churchZ),
      square: new THREE.Vector3(cx, 1.5, cz),
    };
  }

  update(f: Frame): void {
    for (const [i, l] of this.lights.entries()) l.intensity = (2 + 9 * f.night) * (0.92 + 0.08 * Math.sin(f.t * 9 + i * 2));
  }

  anchor(name: string): THREE.Vector3 | undefined {
    return this.anchors[name];
  }
}
