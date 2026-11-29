import * as THREE from 'three';
import { bushParts, palmParts, rockParts, type Part } from '../models';
import type { PsxMaterials } from '../psx/materials';
import { islandTex } from '../psx/islandTextures';
import { Rng } from '../rng';
import { SEA_LEVEL, type IslandShape } from './islandShape';
import { patchFoliage, type GroundFx } from './shaders';

/**
 * Mar em volta da ilha (`world.island`): água com ondas (vértices animados no shader, barato e com cara de PS1),
 * cor de água rasa perto da praia, espuma na beira indo e voltando, linha de arrebentação, palmeiras inclinadas
 * para o mar, mato baixo na restinga e pedras nos cabos da enseada.
 *
 * O chão da ilha (areia, faixa molhada, interior) é o próprio chão do `World`, deformado por `shapeGround`.
 */
export class Ocean {
  private readonly seaUniforms = { uSeaT: { value: 0 } };
  private readonly seaTex: THREE.Texture;
  private readonly foams: { tex: THREE.Texture; speed: number; phase: number; reach: number }[] = [];

  constructor(
    private readonly shape: IslandShape,
    o: { size: number; seed: number; sea: string; shallow: string; palms: number; rocks: number; avoid: (x: number, z: number) => boolean },
    mats: PsxMaterials,
    scene: THREE.Scene,
    fx: GroundFx,
  ) {
    // ---- água perto (com ondas e cor rasa) ----
    const span = Math.max(o.size * 2, 700);
    const segs = 220;
    const geo = new THREE.PlaneGeometry(span, span, segs, segs).rotateX(-Math.PI / 2);
    geo.translate(shape.spec.center[0], SEA_LEVEL, shape.spec.center[1]);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const shallowA = new Float32Array(pos.count);
    const colors = new Float32Array(pos.count * 3);
    const deep = new THREE.Color(o.sea), shallow = new THREE.Color(o.shallow), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const d = SEA_LEVEL - shape.ground(x, z);
      // 1 = rasinho (areia aparece por baixo), 0 = fundo.
      const k = Math.max(0, Math.min(1, 1 - d / 4.5));
      shallowA[i] = k;
      c.copy(deep).lerp(shallow, k * k * (3 - 2 * k));
      colors.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('aShallow', new THREE.BufferAttribute(shallowA, 1));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.seaTex = islandTex.sea();
    this.seaTex.repeat.set(span / 9, span / 9);
    const seaMat = mats.lambert({ map: this.seaTex });
    seaMat.vertexColors = true;
    patchSea(seaMat, this.seaUniforms);
    const sea = new THREE.Mesh(geo, seaMat);
    sea.name = 'sea';
    sea.userData.noOcclude = true;
    scene.add(sea);

    // ---- mar até o horizonte (sem ondas, mais fundo que o vale das ondas perto) ----
    const far = new THREE.Mesh(
      new THREE.PlaneGeometry(6000, 6000, 8, 8).rotateX(-Math.PI / 2).translate(shape.spec.center[0], SEA_LEVEL - 0.6, shape.spec.center[1]),
      mats.lambert({ color: deep.clone().multiplyScalar(0.95) }),
    );
    far.userData.noOcclude = true;
    scene.add(far);

    // ---- espuma: na beira (sobe na areia) e na arrebentação ----
    this.foamStrip(scene, mats, [-2.6, -0.7, 1.3], 0.9, 42, 0.55, 0, 0.16);
    this.foamStrip(scene, mats, [-10, -7.5, -5], 0.22, 49, 0.4, 1.7, 0.1);

    // ---- vegetação e pedras ----
    const rng = new Rng(o.seed * 131 + 7);
    const b = shape.spec.beach;
    const spot = (u0: number, u1: number, extra?: (x: number, z: number) => boolean): [number, number, number] | null => {
      for (let k = 0; k < 40; k++) {
        const th = rng.next() * Math.PI * 2;
        const u = rng.range(u0, u1);
        const [x, z] = shape.shorePoint(th, u);
        if (o.avoid(x, z) || (extra && !extra(x, z))) continue;
        return [x, z, th];
      }
      return null;
    };
    // Palmeiras: atrás da praia, inclinadas para o mar.
    this.plant(scene, palmParts(mats), o.palms, () => {
      const s = spot(b * 0.45, b + 26);
      if (!s) return null;
      return { x: s[0], z: s[1], th: s[2], scale: rng.range(0.7, 1.25), lean: rng.range(0.08, 0.34), yaw: rng.next() * 6.28 };
    });
    // Restinga: moitas baixas no alto da praia.
    const bush = bushParts(mats);
    for (const p of bush) patchFoliage(p.mat, fx, 1.6);
    this.plant(scene, bush, Math.round(o.palms * 1.4), () => {
      const s = spot(b * 0.75, b + 14);
      if (!s) return null;
      return { x: s[0], z: s[1], th: s[2], scale: rng.range(0.6, 1.4), lean: 0, yaw: rng.next() * 6.28 };
    });
    // Pedras: metade nos cabos da enseada (na água e na beira), o resto espalhado pela costa.
    const cove = shape.spec.cove;
    this.plant(scene, rockParts(mats), o.rocks, (i) => {
      let th: number, u: number;
      if (cove && i < o.rocks / 2) {
        const half = (cove.width * Math.PI) / 360;
        th = (cove.angle * Math.PI) / 180 + (i % 2 ? 1 : -1) * half * rng.range(0.95, 1.4);
        u = rng.range(-10, 3);
      } else {
        // Espalhadas pela costa, mas fora do miolo da enseada (a praia do desembarque fica limpa).
        th = rng.next() * Math.PI * 2;
        if (cove && Math.abs(Math.atan2(Math.sin(th - (cove.angle * Math.PI) / 180), Math.cos(th - (cove.angle * Math.PI) / 180))) < (cove.width * Math.PI) / 360) return null;
        u = rng.range(-6, 2);
      }
      const [x, z] = shape.shorePoint(th, u);
      if (o.avoid(x, z)) return null;
      const big = rng.next() < 0.3;
      return { x, z, th, scale: big ? rng.range(2.2, 3.6) : rng.range(0.6, 1.8), lean: rng.range(-0.3, 0.3), yaw: rng.next() * 6.28, sink: 0.35 };
    });
  }

  private foamStrip(scene: THREE.Scene, mats: PsxMaterials, rows: number[], opacity: number, seed: number, speed: number, phase: number, reach: number): void {
    const N = 420;
    const shape = this.shape;
    const verts: number[] = [], uvs: number[] = [], idx: number[] = [];
    let len = 0;
    let prev: [number, number] | null = null;
    for (let i = 0; i <= N; i++) {
      const th = (i / N) * Math.PI * 2;
      const mid = shape.shorePoint(th, 0);
      if (prev) len += Math.hypot(mid[0] - prev[0], mid[1] - prev[1]);
      prev = mid;
      rows.forEach((r, j) => {
        const [x, z] = shape.shorePoint(th, r);
        verts.push(x, Math.max(SEA_LEVEL + 0.08, shape.ground(x, z) + 0.05), z);
        uvs.push(len / 7, j / (rows.length - 1));
      });
    }
    const R = rows.length;
    for (let i = 0; i < N; i++)
      for (let j = 0; j < R - 1; j++) {
        const a = i * R + j, b = a + 1, c = a + R, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    const tex = islandTex.foam(seed);
    tex.wrapT = THREE.ClampToEdgeWrapping;
    const m = mats.basic({ map: tex, transparent: true, opacity });
    m.depthWrite = false;
    m.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 1;
    mesh.userData.noOcclude = true;
    scene.add(mesh);
    this.foams.push({ tex, speed, phase, reach });
  }

  private plant(
    scene: THREE.Scene,
    parts: Part[],
    count: number,
    pick: (i: number) => { x: number; z: number; th: number; scale: number; lean: number; yaw: number; sink?: number } | null,
  ): void {
    const meshes = parts.map((p) => new THREE.InstancedMesh(p.geo, p.mat, count));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qt = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), axis = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const p = pick(i);
      if (!p) {
        m4.makeScale(0, 0, 0);
      } else {
        q.setFromAxisAngle(v.set(0, 1, 0), p.yaw);
        // Inclina para fora da ilha (na direção do mar).
        axis.set(Math.cos(p.th), 0, -Math.sin(p.th));
        qt.setFromAxisAngle(axis, p.lean);
        q.premultiply(qt);
        m4.compose(v.set(p.x, this.shape.ground(p.x, p.z) - (p.sink ?? 0), p.z), q, s.set(p.scale, p.scale * (p.sink ? 0.75 : 1), p.scale));
      }
      for (const m of meshes) m.setMatrixAt(i, m4);
    }
    scene.add(...meshes);
  }

  update(t: number): void {
    this.seaUniforms.uSeaT.value = t;
    this.seaTex.offset.set(t * 0.012, Math.sin(t * 0.21) * 0.02);
    // Espuma: a onda sobe na areia e volta (vai e vem), andando devagar ao longo da praia.
    for (const f of this.foams) f.tex.offset.set(t * 0.01 * f.speed, -Math.max(0, Math.sin(t * f.speed + f.phase)) * f.reach * 2 + f.reach);
  }
}

/** Ondas no shader: soma de senos (amplitude menor na água rasa) e cristas um pouco mais claras. */
function patchSea(m: THREE.Material, u: { uSeaT: { value: number } }): void {
  const prev = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.uniforms.uSeaT = u.uSeaT;
    shader.vertexShader =
      'uniform float uSeaT;\nattribute float aShallow;\nvarying float vWave;\nvarying float vShallow;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
  {
    vec2 p = transformed.xz;
    float w = sin(p.x * 0.11 + p.y * 0.07 + uSeaT * 1.3)
            + 0.6 * sin(-p.x * 0.05 + p.y * 0.16 + uSeaT * 0.9)
            + 0.35 * sin(p.x * 0.31 - p.y * 0.23 + uSeaT * 2.1);
    transformed.y += mix(0.2, 0.035, aShallow) * w;
    vWave = w;
    vShallow = aShallow;
  }`,
      );
    shader.fragmentShader =
      'varying float vWave;\nvarying float vShallow;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
  diffuseColor.rgb *= 0.88 + 0.1 * vWave;
  diffuseColor.rgb += vec3(0.08, 0.09, 0.09) * smoothstep(1.25, 1.75, vWave) * (1.0 - vShallow);`,
      );
  };
  m.customProgramCacheKey = () => 'psx-sea';
}

/**
 * Deforma o chão do `World` para a forma da ilha e pinta por faixas (multiplica a textura de areia):
 * areia molhada escura na beira, areia seca clara, e o interior puxando para verde/terra.
 */
export function shapeGround(geo: THREE.BufferGeometry, shape: IslandShape, ground: (x: number, z: number) => number): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const wet = new THREE.Color(0.62, 0.58, 0.5), dry = new THREE.Color(1.12, 1.08, 0.98), under = new THREE.Color(0.55, 0.62, 0.58);
  const green = new THREE.Color(0.5, 0.72, 0.36), dirt = new THREE.Color(0.66, 0.6, 0.45), c = new THREE.Color(), inner = new THREE.Color();
  const b = shape.spec.beach;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, ground(x, z));
    const u = shape.inland(x, z);
    if (u < -0.6) c.copy(under);
    else if (u < 2.8) c.copy(wet).lerp(dry, Math.max(0, (u - 1.2) / 1.6));
    else if (u < b) c.copy(dry);
    else {
      const k = Math.min(1, (u - b) / 10);
      const mix = 0.5 + 0.5 * Math.sin(x * 0.13) * Math.cos(z * 0.11);
      c.copy(dry).lerp(inner.copy(green).lerp(dirt, mix * 0.6), k);
    }
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
}
