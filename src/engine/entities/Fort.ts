import * as THREE from 'three';
import type { FortDef } from '../../episodes/schema';
import { box, merge } from '../models';
import { islandTex } from '../psx/islandTextures';
import { tex } from '../psx/textures';
import { hash1 } from '../rng';
import type { BuildCtx, Entity } from './types';

/** UV em metros (projeção pela face): blocos de pedra do mesmo tamanho em qualquer caixa. */
function meterUV(g: THREE.BufferGeometry, scale = 1 / 2.4): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute;
  const n = g.attributes.normal as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ax >= ay && ax >= az) uv.setXY(i, z * scale, y * scale);
    else if (ay >= az) uv.setXY(i, x * scale, z * scale);
    else uv.setXY(i, x * scale, y * scale);
  }
  return g;
}

/**
 * Ruínas de forte espanhol (`kind: 'fort'`): quatro muralhas de pedra coralina com ameias, portão na frente (+z),
 * brecha desmoronada à esquerda, trecho caído à direita, guaritas redondas nos cantos da frente, torre de vigia
 * no canto de trás (escada de pedra até o adarve + escada de madeira até o topo), entulho, um canhão velho e
 * o alicerce de um alojamento. Muralhas são geometria de verdade (bloqueiam câmera e, no futuro, tiros).
 *
 * Âncoras: "" / center (pátio), gate (vão do portão), tower (topo da torre, posto do atirador),
 * wall (atrás da muralha da frente, por dentro), cannon (canhão velho).
 */
export class Fort implements Entity {
  readonly id: string;
  private readonly g = new THREE.Group();
  private readonly pts: Record<string, THREE.Vector3> = {};

  constructor(def: FortDef, ctx: BuildCtx) {
    this.id = def.id;
    const half = def.size / 2, T = 1.6, H = def.height;
    const baseY = ctx.heightAt(def.pos[0], def.pos[2]) + def.pos[1];
    this.g.position.set(def.pos[0], baseY, def.pos[2]);
    this.g.rotation.y = def.rotY;
    this.g.updateMatrixWorld(true);
    const c = Math.cos(def.rotY), s = Math.sin(def.rotY);
    /** Chão (relativo à base do forte) num ponto local. */
    const groundL = (x: number, z: number) => ctx.heightAt(def.pos[0] + x * c + z * s, def.pos[2] - x * s + z * c) - baseY;
    const rnd = (k: number) => hash1(def.seed * 101 + k);

    const walls: THREE.BufferGeometry[] = [];
    const tops: THREE.BufferGeometry[] = [];
    const col = (x: number, z: number, w: number, d: number, h: number) => {
      const bottom = Math.min(groundL(x, z), 0) - 1.4;
      walls.push(meterUV(box(w, h - bottom, d, x, (h + bottom) / 2, z)));
    };
    const W = 1.2;
    const sides: { name: string; at: (u: number) => [number, number]; out: [number, number]; along: boolean }[] = [
      { name: 'front', at: (u) => [u, half - T / 2], out: [0, 1], along: true },
      { name: 'back', at: (u) => [u, -half + T / 2], out: [0, -1], along: true },
      { name: 'left', at: (u) => [-half + T / 2, u], out: [-1, 0], along: false },
      { name: 'right', at: (u) => [half - T / 2, u], out: [1, 0], along: false },
    ];
    let k = 0;
    for (const sd of sides) {
      for (let u = -half + T + W / 2; u < half - T; u += W) {
        k++;
        let h = H;
        if (sd.name === 'front' && Math.abs(u) < 1.9) continue; // vão do portão
        if (sd.name === 'left' && u > -3.2 && u < 2.6) h = 0.5 + rnd(k) * 1.7; // brecha
        if (sd.name === 'right' && u > 5.8) h = H * (0.35 + rnd(k) * 0.4); // trecho caído
        if (sd.name === 'back' && u > 2 && u < 3.6) h = H * (0.55 + rnd(k) * 0.15);
        const [x, z] = sd.at(u);
        const w = sd.along ? W + 0.02 : T, d = sd.along ? T : W + 0.02;
        col(x, z, w, d, h);
        // Ameias na borda de fora (só onde a muralha está inteira).
        const idx = Math.round((u + half) / W);
        if (h === H && idx % 2 === 0) {
          const ox = sd.out[0] * (T / 2 - 0.28), oz = sd.out[1] * (T / 2 - 0.28);
          walls.push(meterUV(box(sd.along ? 0.95 : 0.55, 0.95, sd.along ? 0.55 : 0.95, x + ox, H + 0.47, z + oz)));
        }
        // Lajes do adarve (topo).
        if (h === H) tops.push(box(w, 0.06, d, x, H + 0.03, z));
      }
    }
    // Cantos.
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) col(x * (half - T / 2), z * (half - T / 2), T + 0.1, T + 0.1, H);
    // Portão: ombreiras mais grossas e verga com arco quebrado.
    for (const sx of [1, -1]) col(sx * 2.25, half - T / 2, 0.9, T + 0.5, H + 0.3);
    walls.push(meterUV(box(3.8, H - 3.4, T + 0.3, 0, 3.4 + (H - 3.4) / 2, half - T / 2)));
    walls.push(meterUV(box(1.1, 0.9, 0.55, -1.2, H + 0.45, half - 0.3)), meterUV(box(1.1, 0.6, 0.55, 1.4, H + 0.3, half - 0.3)));

    // Guaritas redondas nos cantos da frente (marca dos fortes espanhóis do Caribe).
    const garitas: THREE.BufferGeometry[] = [];
    const domes: THREE.BufferGeometry[] = [];
    const dark: THREE.BufferGeometry[] = [];
    for (const sx of [1, -1]) {
      const x = sx * (half - 0.2), z = half - 0.2;
      garitas.push(meterUV(new THREE.CylinderGeometry(1.05, 1.05, 2.4, 8).translate(x, H + 1.2, z)));
      garitas.push(meterUV(new THREE.CylinderGeometry(1.1, 0.35, 1.2, 8).translate(x, H - 0.6, z))); // mísula
      domes.push(new THREE.SphereGeometry(1.15, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, H + 2.4, z));
      dark.push(box(0.35, 0.7, 0.3, x + sx * 0.75, H + 1.6, z + 0.75).rotateY(0)); // seteira
    }

    // Torre de vigia no canto de trás (esquerda).
    const tx = -half + 2.6, tz = -half + 2.6, TS = 5.2, TH = H + 7.2;
    walls.push(meterUV(box(TS, TH + 1.4, TS, tx, (TH - 1.4) / 2, tz)));
    // Parapeito com ameias no topo.
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 5; j++) {
        if (j % 2) continue;
        const u = -TS / 2 + 0.5 + j * ((TS - 1) / 4);
        const [x, z] = [[u, -TS / 2 + 0.25], [u, TS / 2 - 0.25], [-TS / 2 + 0.25, u], [TS / 2 - 0.25, u]][i];
        walls.push(meterUV(box(i < 2 ? 0.9 : 0.5, 1.1, i < 2 ? 0.5 : 0.9, tx + x, TH + 0.55, tz + z)));
      }
    walls.push(meterUV(box(TS + 0.3, 0.35, TS + 0.3, tx, TH - 0.15, tz))); // cornija
    tops.push(box(TS - 0.4, 0.08, TS - 0.4, tx, TH + 0.04, tz));
    // Janelas escuras e porta da torre.
    for (const y of [H + 1.5, H + 4.5]) {
      dark.push(box(0.6, 1.1, 0.1, tx, y, tz + TS / 2 + 0.03), box(0.1, 1.1, 0.6, tx + TS / 2 + 0.03, y, tz));
    }
    dark.push(box(1.3, 2.3, 0.1, tx + 0.6, 1.15, tz + TS / 2 + 0.03));
    // Escada de pedra encostada na muralha de trás, do pátio ao adarve.
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const rise = (H * (i + 1)) / steps;
      const x = tx + TS / 2 + 1.4 + (steps - 1 - i) * 0.85;
      walls.push(meterUV(box(0.86, rise, 1.4, x, rise / 2, -half + T + 0.7)));
    }
    // Escada de madeira do adarve até o topo da torre.
    const wood: THREE.BufferGeometry[] = [];
    const lx = tx + TS / 2 + 0.25, lz = -half + T / 2;
    const lh = TH - H + 0.9;
    for (const dz of [-0.32, 0.32]) wood.push(box(0.09, lh, 0.09, 0, lh / 2, dz).rotateZ(0.12).translate(lx + 0.15, H, lz));
    for (let y = 0.3; y < lh - 0.2; y += 0.38) wood.push(box(0.06, 0.06, 0.64, -y * Math.sin(0.12), y, 0).translate(lx + 0.15, H, lz));

    // Alicerce de um alojamento desmoronado (muretas) e lajes no pátio.
    for (const [x, z, w, d, h] of [[4, -6, 7, 0.6, 1.1], [7.3, -3.5, 0.6, 5, 0.8], [0.8, -3.6, 0.6, 4.2, 1.4], [5.5, -1.2, 3.4, 0.6, 0.5]] as const) col(x, z, w, d, h);
    const floor: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 26; i++) {
      const x = (rnd(500 + i) - 0.5) * (def.size - 6), z = (rnd(600 + i) - 0.5) * (def.size - 6);
      floor.push(box(1.2 + rnd(700 + i) * 1.6, 0.07, 1 + rnd(800 + i) * 1.4, x, groundL(x, z) + 0.035, z).rotateY(0));
    }

    // Entulho: blocos caídos nas brechas (dentro e fora) e espalhados.
    const rubble: THREE.BufferGeometry[] = [];
    const pile = (cx: number, cz: number, n: number, r: number, seed: number) => {
      for (let i = 0; i < n; i++) {
        const a = rnd(seed + i) * Math.PI * 2, d = Math.sqrt(rnd(seed + i + 50)) * r;
        const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        const sz = 0.35 + rnd(seed + i + 90) * 0.75;
        const gm = box(sz * 1.3, sz * 0.8, sz, 0, 0, 0)
          .rotateX((rnd(seed + i + 130) - 0.5) * 0.9)
          .rotateY(rnd(seed + i + 170) * 3)
          .translate(x, groundL(x, z) + sz * 0.3 + (1 - d / r) * 0.5, z);
        rubble.push(meterUV(gm));
      }
    };
    pile(-half - 1.2, -0.3, 22, 3.6, 1000);
    pile(-half + 2.4, 0, 14, 2.6, 1100);
    pile(half + 1.2, 8.2, 16, 3, 1200);
    pile(1.5, -half - 1.4, 8, 2, 1300);
    pile(5, -2, 8, 2.5, 1400);

    // Canhão velho na muralha da frente, apontando para o mar.
    const iron = ctx.mats.lambert({ color: '#2c2826' });
    const gun = merge([
      new THREE.CylinderGeometry(0.17, 0.25, 2.3, 7).rotateX(Math.PI / 2 - 0.08).translate(6, H + 0.55, half - 0.8),
      new THREE.SphereGeometry(0.22, 6, 4).translate(6, H + 0.5, half - 1.95),
    ]);
    wood.push(box(0.9, 0.35, 1.6, 6, H + 0.2, half - 1.2));
    for (const dx of [-0.42, 0.42]) for (const dz of [-0.55, 0.45]) wood.push(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 6).rotateZ(Math.PI / 2).translate(6 + dx, H + 0.16, half - 1.2 + dz));

    const masonry = islandTex.masonry(def.seed + 43);
    const wallMat = ctx.mats.lambert({ map: masonry });
    this.g.add(new THREE.Mesh(merge(walls), wallMat));
    this.g.add(new THREE.Mesh(merge(garitas), wallMat));
    this.g.add(new THREE.Mesh(merge(rubble), ctx.mats.lambert({ map: islandTex.masonry(def.seed + 44) })));
    this.g.add(new THREE.Mesh(merge(domes), ctx.mats.lambert({ color: '#b8aa88' })));
    this.g.add(new THREE.Mesh(merge([...tops, ...floor]), ctx.mats.lambert({ map: islandTex.flagstone() })));
    this.g.add(new THREE.Mesh(merge(dark), ctx.mats.lambert({ color: '#141210' })));
    this.g.add(new THREE.Mesh(merge(wood), ctx.mats.lambert({ map: tex.wood() })));
    this.g.add(new THREE.Mesh(gun, iron));
    ctx.scene.add(this.g);

    const P = (x: number, y: number, z: number) => this.g.localToWorld(new THREE.Vector3(x, y, z));
    this.pts.center = P(0, groundL(0, 0) + 1, 0);
    this.pts.gate = P(0, groundL(0, half) + 1.6, half - T / 2);
    this.pts.tower = P(tx, TH + 1.1, tz);
    this.pts.wall = P(-5, groundL(-5, half - T - 1.4) + 1, half - T - 1.4);
    this.pts.cannon = P(6, H + 0.6, half - 1);
  }

  update(): void {}

  anchor(name: string): THREE.Vector3 | undefined {
    const p = this.pts[name || 'center'];
    return p?.clone();
  }
}
