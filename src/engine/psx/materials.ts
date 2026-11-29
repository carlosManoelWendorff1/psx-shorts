import * as THREE from 'three';

/**
 * Materiais "PS1": mesmo shader do Three, com dois remendos:
 *  1. Vertex snapping — a posição na tela é arredondada para uma grade de pixels (o famoso tremor).
 *  2. Textura afim — sem correção de perspectiva, a textura "entorta" como no hardware do PS1.
 */
export class PsxMaterials {
  readonly uniforms = { uSnap: { value: new THREE.Vector2() } };

  constructor(lowW: number, lowH: number, jitter: number) {
    this.uniforms.uSnap.value.set((lowW / 2) * jitter, (lowH / 2) * jitter);
  }

  lambert(o: { color?: THREE.ColorRepresentation; map?: THREE.Texture; side?: THREE.Side } = {}): THREE.MeshLambertMaterial {
    return this.patch(new THREE.MeshLambertMaterial({ color: o.color ?? '#ffffff', map: o.map ?? null, side: o.side }));
  }

  basic(o: { color?: THREE.ColorRepresentation; map?: THREE.Texture; transparent?: boolean; opacity?: number; fog?: boolean } = {}): THREE.MeshBasicMaterial {
    return this.patch(
      new THREE.MeshBasicMaterial({
        color: o.color ?? '#ffffff',
        map: o.map ?? null,
        transparent: o.transparent ?? false,
        opacity: o.opacity ?? 1,
        fog: o.fog ?? true,
      }),
    );
  }

  private patch<M extends THREE.Material>(m: M): M {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uSnap = this.uniforms.uSnap;
      shader.vertexShader =
        'uniform vec2 uSnap;\nvarying vec3 vAffine;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          /* glsl */ `#include <project_vertex>
          {
            vec4 p = gl_Position;
            p.xyz /= p.w;
            p.xy = floor(p.xy * uSnap + 0.5) / uSnap;
            p.xyz *= p.w;
            gl_Position = p;
          }
          #ifdef USE_MAP
            vAffine = vec3(vMapUv * gl_Position.w, gl_Position.w);
          #else
            vAffine = vec3(0.0, 0.0, 1.0);
          #endif`,
        );
      shader.fragmentShader =
        'varying vec3 vAffine;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          /* glsl */ `#ifdef USE_MAP
            diffuseColor *= texture2D(map, vAffine.xy / vAffine.z);
          #endif`,
        );
    };
    m.customProgramCacheKey = () => 'psx';
    return m;
  }
}
