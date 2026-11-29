import * as THREE from 'three';
import type { Episode } from '../episodes/schema';
import { bushParts, fernParts, jungleTreeParts, lianaParts, palmParts, rockParts, treeParts, type Part } from './models';
import type { PsxMaterials } from './psx/materials';
import { tex } from './psx/textures';
import { Rng } from './rng';
import { lerp } from './timeline';
import { HoleMeshes } from './env/HoleMeshes';
import { createGroundFx, patchFoliage, patchGround, type GroundFx } from './env/shaders';
import { Terrain } from './env/terrain';
import { IslandShape } from './env/islandShape';
import { Ocean, shapeGround } from './env/Ocean';

/** Chão, colinas, árvores, céu, névoa e luz do sol/lua. Buracos no chão: `terrain` (ver env/terrain.ts). */
export class World {
  /** Uniforms do recorte do chão e do mato balançando (escritos por HoleMeshes e Env). */
  readonly fx: GroundFx = createGroundFx();
  /** Buracos (covas, crateras). `heightAt` já desce dentro deles. */
  readonly terrain = new Terrain((x, z) => this.groundAt(x, z));
  private readonly holes: HoleMeshes;
  private readonly hemi = new THREE.HemisphereLight('#c9d4dc', '#3a3a24', 1);
  private readonly sun = new THREE.DirectionalLight('#fff0d0', 2);
  private readonly skyDay: THREE.Color;
  private readonly skyNight: THREE.Color;
  private readonly fog: THREE.Fog;
  private water?: THREE.Texture;
  /** Ilha (`world.island`): forma da costa e altura do chão. */
  readonly island?: IslandShape;
  private readonly ocean?: Ocean;

  constructor(private readonly def: Episode['world'], mats: PsxMaterials, private readonly scene: THREE.Scene) {
    if (def.island) this.island = new IslandShape(def.island, def.seed);
    this.skyDay = new THREE.Color(def.skyDay);
    this.skyNight = new THREE.Color(def.skyNight);
    scene.background = this.skyDay.clone();
    this.fog = new THREE.Fog(this.skyDay.clone(), def.fogNear, def.fogFar);
    scene.fog = this.fog;
    this.sun.position.set(-40, 60, 30);
    scene.add(this.hemi, this.sun);

    // Chão bem subdividido: a textura afim do PS1 entorta menos em polígonos pequenos.
    const groundTex = tex.ground(def.ground, def.seed);
    groundTex.repeat.set(def.size / 4, def.size / 4);
    const groundMat = mats.lambert({ map: groundTex });
    patchGround(groundMat, this.fx);
    // Quadrados de ~2,5 m: com câmera baixa (closes em covas e crateras) a textura afim não vira listras.
    const segs = Math.min(192, Math.max(64, Math.round(def.size / 2.5)));
    const groundGeo = new THREE.PlaneGeometry(def.size, def.size, segs, segs).rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    if (this.island) {
      // Ilha: o chão sobe da água para a praia e o interior; cores por faixa (areia molhada, seca, mato).
      shapeGround(groundGeo, this.island, (x, z) => this.groundAt(x, z));
      groundMat.vertexColors = true;
      ground.userData.noOcclude = true; // chão não é obstáculo de câmera (como o chão plano)
    }
    scene.add(ground);
    this.holes = new HoleMeshes(scene, mats, this.terrain, this.fx);

    for (const h of def.hills) {
      const t = tex.ground(def.ground, def.seed + 1);
      t.repeat.set(h.radius / 2, h.radius / 4);
      const m = new THREE.Mesh(new THREE.SphereGeometry(h.radius, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), mats.lambert({ map: t }));
      m.scale.y = h.height / h.radius;
      m.position.set(...h.pos);
      scene.add(m);
    }

    if (def.river) {
      const water = tex.water(def.river.color);
      water.repeat.set(def.size / 6, def.river.width / 6);
      this.water = water;
      const river = new THREE.Mesh(new THREE.PlaneGeometry(def.size, def.river.width, 48, 4).rotateX(-Math.PI / 2), mats.lambert({ map: water }));
      river.position.set(0, 0.06, def.river.z);
      scene.add(river);
    }

    if (def.island && this.island) {
      const isl = this.island, clear = def.trees?.clear ?? [];
      const avoid = (x: number, z: number) =>
        clear.some(([a, b, c, d]) => x > a && x < b && z > c && z < d) ||
        isl.spec.plateaus.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius + 2);
      this.ocean = new Ocean(isl, { size: def.size, seed: def.seed, sea: def.island.sea, shallow: def.island.shallow, palms: def.island.palms, rocks: def.island.rocks, avoid }, mats, scene, this.fx);
    }

    if (def.trees) {
      const t = def.trees;
      const rng = new Rng(def.seed * 77);
      const [x0, x1, z0, z1] = t.area;
      const blocked = (x: number, z: number) =>
        t.clear.some(([a, b, c, d]) => x > a && x < b && z > c && z < d) ||
        (def.river !== undefined && Math.abs(z - def.river.z) < def.river.width / 2 + 2) ||
        // Ilha: mata só depois da praia, e nunca nos platôs (forte).
        (this.island !== undefined &&
          (this.island.inland(x, z) < this.island.spec.beach + 4 || this.island.spec.plateaus.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius + 3)));
      const spot = (): [number, number] => {
        for (let k = 0; k < 30; k++) {
          const x = rng.range(x0, x1), z = rng.range(z0, z1);
          if (!blocked(x, z)) return [x, z];
        }
        return [x0 - 999, z0 - 999];
      };
      const plant = (parts: Part[], count: number, scale: [number, number], sway = 0) => {
        // Mato baixo: balança quando alguém passa e some se o chão dele virar buraco.
        if (sway) for (const p of parts) patchFoliage(p.mat, this.fx, sway);
        const meshes = parts.map((p) => new THREE.InstancedMesh(p.geo, p.mat, count));
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
        for (let i = 0; i < count; i++) {
          const [x, z] = spot();
          const k = rng.range(scale[0], scale[1]);
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng.next() * 6.28);
          m4.compose(v.set(x, this.heightAt(x, z), z), q, s.set(k, k * rng.range(0.85, 1.3), k));
          for (const m of meshes) m.setMatrixAt(i, m4);
        }
        scene.add(...meshes);
      };
      if (t.style === 'jungle') {
        // Camadas da floresta: dossel, sub-bosque, palmeiras, cipós, mato e samambaias.
        plant(jungleTreeParts(mats), Math.round(t.count * 0.5), [0.9, 1.6]);
        plant(jungleTreeParts(mats), Math.round(t.count * 0.5), [0.35, 0.65]);
        plant(palmParts(mats), Math.round(t.count * 0.5), [0.7, 1.3]);
        plant(lianaParts(mats), Math.round(t.count * 0.8), [0.8, 1.3]);
        plant(bushParts(mats), Math.round(t.count * 2), [0.7, 1.8], 1.6);
        plant(fernParts(mats), Math.round(t.count * 2.5), [0.8, 1.6], 1);
      } else plant(treeParts(mats), t.count, [0.7, 1.5]);
    }

    if (def.rocks) {
      const rng = new Rng(def.seed * 91);
      const [x0, x1, z0, z1] = def.rocks.area;
      const parts = rockParts(mats).map((p) => new THREE.InstancedMesh(p.geo, p.mat, def.rocks!.count));
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler();
      for (let i = 0; i < def.rocks.count; i++) {
        const x = rng.range(x0, x1), z = rng.range(z0, z1);
        // Algumas pedras viram pilares de ruína (altas e finas).
        const pillar = rng.next() < 0.3;
        const k = rng.range(0.5, 1.6);
        q.setFromEuler(e.set(rng.range(-0.2, 0.2), rng.next() * 6.28, rng.range(-0.2, 0.2)));
        m4.compose(v.set(x, this.heightAt(x, z) - 0.2, z), q, pillar ? s.set(0.7, rng.range(2.5, 4.5), 0.7) : s.set(k * 1.3, k * 0.8, k));
        for (const p of parts) p.setMatrixAt(i, m4);
      }
      scene.add(...parts);
    }
  }

  /** Altura do chão no instante do quadro atual, já com os buracos. `t` opcional para consultar outro instante. */
  heightAt(x: number, z: number, t?: number): number {
    return this.terrain.heightAt(x, z, t);
  }

  /** Chão original (colinas), sem buracos. */
  groundAt(x: number, z: number): number {
    let y = this.island ? this.island.ground(x, z) : 0;
    for (const h of this.def.hills) {
      const dx = x - h.pos[0], dz = z - h.pos[2];
      const d2 = (dx * dx + dz * dz) / (h.radius * h.radius);
      if (d2 < 1) y = Math.max(y, h.pos[1] + h.height * Math.sqrt(1 - d2));
    }
    return y;
  }

  update(night: number, fog: number, t = 0): void {
    this.terrain.t = t;
    if (this.water) this.water.offset.set(t * 0.05, Math.sin(t * 0.3) * 0.02);
    this.ocean?.update(t);
    const bg = this.scene.background as THREE.Color;
    bg.copy(this.skyDay).lerp(this.skyNight, night);
    this.fog.color.copy(bg);
    // fog > 0 fecha a névoa; fog < 0 abre (útil em tomadas aéreas / de mapa).
    const k = fog >= 0 ? 1 - fog * 0.6 : 1 - fog;
    this.fog.near = this.def.fogNear * lerp(1, 0.4, night) * k;
    this.fog.far = this.def.fogFar * lerp(1, 0.55, night) * k;
    this.sun.intensity = lerp(2.2, 0.35, night) * this.def.light;
    this.sun.color.set('#fff0d0').lerp(new THREE.Color('#5a6fa8'), night);
    this.hemi.intensity = lerp(1.1, 0.12, night) * this.def.light;
  }

  /** Depois das entidades e da câmera: malhas dos buracos e recorte do chão (os mais perto da câmera). */
  syncHoles(t: number, cam: THREE.Vector3): void {
    this.holes.update(t, cam);
  }
}
