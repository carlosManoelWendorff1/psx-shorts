import * as THREE from 'three';

/** Buracos que o shader do chão recorta (os mais perto da câmera). */
export const MAX_HOLES = 48;
/** Coisas mexendo no mato ao mesmo tempo. */
export const MAX_DISTURB = 24;

/**
 * Uniforms compartilhados entre o chão e a vegetação:
 *  - uHoles[i] = (x, z, raio da boca, raio em que a planta some): o chão é recortado e a planta dentro some.
 *  - uDist[i]  = (x, z, força, raio): o mato perto se dobra para longe e balança.
 */
export interface GroundFx {
  uHoles: { value: THREE.Vector4[] };
  uHoleN: { value: number };
  uDist: { value: THREE.Vector4[] };
  uDistN: { value: number };
  uEnvTime: { value: number };
}

export function createGroundFx(): GroundFx {
  return {
    uHoles: { value: Array.from({ length: MAX_HOLES }, () => new THREE.Vector4()) },
    uHoleN: { value: 0 },
    uDist: { value: Array.from({ length: MAX_DISTURB }, () => new THREE.Vector4()) },
    uDistN: { value: 0 },
    uEnvTime: { value: 0 },
  };
}

/** Encadeia um remendo de shader depois do remendo PSX que o material já tem. */
function chain(m: THREE.Material, key: string, fn: (shader: THREE.WebGLProgramParametersWithUniforms) => void): void {
  const prev = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    fn(shader);
  };
  m.customProgramCacheKey = () => `psx-${key}`;
}

/** Chão: descarta os pixels dentro da boca dos buracos (a cova de verdade fica por baixo). */
export function patchGround(m: THREE.Material, fx: GroundFx): void {
  chain(m, 'ground', (s) => {
    s.uniforms.uHoles = fx.uHoles;
    s.uniforms.uHoleN = fx.uHoleN;
    s.vertexShader = 'varying vec2 vHoleW;\n' + s.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vHoleW = (modelMatrix * vec4(transformed, 1.0)).xz;',
    );
    s.fragmentShader =
      `uniform vec4 uHoles[${MAX_HOLES}];\nuniform int uHoleN;\nvarying vec2 vHoleW;\n` +
      s.fragmentShader.replace(
        'void main() {',
        /* glsl */ `void main() {
  for (int i = 0; i < ${MAX_HOLES}; i++) {
    if (i >= uHoleN) break;
    vec2 d = vHoleW - uHoles[i].xy;
    if (dot(d, d) < uHoles[i].z * uHoles[i].z) discard;
  }`,
      );
  });
}

/**
 * Mato e samambaias (InstancedMesh): dobram para longe de quem passa, tremem um pouco,
 * e somem se o pé deles virou buraco (cratera, cova).
 */
export function patchFoliage(m: THREE.Material, fx: GroundFx, stiffness = 1): void {
  chain(m, `foliage${stiffness}`, (s) => {
    s.uniforms.uHoles = fx.uHoles;
    s.uniforms.uHoleN = fx.uHoleN;
    s.uniforms.uDist = fx.uDist;
    s.uniforms.uDistN = fx.uDistN;
    s.uniforms.uEnvTime = fx.uEnvTime;
    s.vertexShader =
      `uniform vec4 uHoles[${MAX_HOLES}];\nuniform int uHoleN;\nuniform vec4 uDist[${MAX_DISTURB}];\nuniform int uDistN;\nuniform float uEnvTime;\n` +
      s.vertexShader.replace(
        '#include <project_vertex>',
        /* glsl */ `#ifdef USE_INSTANCING
  {
    vec3 ip = instanceMatrix[3].xyz;
    vec3 wp = (instanceMatrix * vec4(transformed, 1.0)).xyz;
    float hgt = clamp((wp.y - ip.y) / 1.4, 0.0, 1.5);
    vec3 off = vec3(0.0);
    for (int i = 0; i < ${MAX_DISTURB}; i++) {
      if (i >= uDistN) break;
      vec4 d = uDist[i];
      vec2 dv = ip.xz - d.xy;
      float dist = length(dv);
      float w = d.z * (1.0 - smoothstep(0.0, d.w, dist));
      if (w <= 0.0) continue;
      vec2 dir = dist > 0.001 ? dv / dist : vec2(1.0, 0.0);
      // Empurra para longe + tremida (cada planta no seu ritmo).
      float shake = sin(uEnvTime * 11.0 + ip.x * 3.1 + ip.z * 1.7);
      off.xz += dir * w * (0.55 + 0.25 * shake) * ${(1 / stiffness).toFixed(3)};
      off.y -= w * 0.25 * ${(1 / stiffness).toFixed(3)};
    }
    float keep = 1.0;
    for (int i = 0; i < ${MAX_HOLES}; i++) {
      if (i >= uHoleN) break;
      vec2 d = ip.xz - uHoles[i].xy;
      if (dot(d, d) < uHoles[i].w * uHoles[i].w) keep = 0.0;
    }
    wp += off * hgt;
    wp = mix(ip, wp, keep);
    transformed = inverse(mat3(instanceMatrix)) * (wp - ip);
  }
#endif
#include <project_vertex>`,
      );
  });
}
