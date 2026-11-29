import * as THREE from 'three';
import type { Episode } from '../../episodes/schema';

/**
 * Renderiza a cena numa resolução baixa e amplia sem suavizar,
 * reduzindo a cor para 15 bits com dithering de Bayer, grão de fita, aberração cromática e vinheta.
 */
export class PsxPost {
  private readonly rt: THREE.WebGLRenderTarget;
  private readonly quadScene = new THREE.Scene();
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mat: THREE.ShaderMaterial;

  constructor(lowW: number, lowH: number, psx: Episode['psx']) {
    this.rt = new THREE.WebGLRenderTarget(lowW, lowH, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      type: THREE.HalfFloatType,
      depthBuffer: true,
    });
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.rt.texture },
        uLowRes: { value: new THREE.Vector2(lowW, lowH) },
        uLevels: { value: Math.pow(2, psx.colorBits) - 1 },
        uDither: { value: psx.dither },
        uGrain: { value: psx.grain },
        uChroma: { value: psx.chroma },
        uVignette: { value: psx.vignette },
        uTime: { value: 0 },
        uDesat: { value: 0 },
        uNV: { value: 0 },
        uExposure: { value: 1 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform vec2 uLowRes;
        uniform float uLevels, uDither, uGrain, uChroma, uVignette, uTime, uDesat, uNV, uExposure;
        varying vec2 vUv;

        float bayer(vec2 p) {
          vec2 q = mod(p, 4.0);
          int i = int(q.x) + int(q.y) * 4;
          float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
          return m[i] / 16.0;
        }
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

        void main() {
          vec2 px = floor(vUv * uLowRes);
          vec2 uv = (px + 0.5) / uLowRes;
          float off = uChroma / uLowRes.x;
          vec3 c = vec3(
            texture2D(tDiffuse, uv + vec2(off, 0.0)).r,
            texture2D(tDiffuse, uv).g,
            texture2D(tDiffuse, uv - vec2(off, 0.0)).b);
          // Exposição em luz linear; acima de 1, um "ombro" suave evita estourar os claros (fogo, tochas).
          c *= uExposure;
          if (uExposure > 1.0) c = c / (1.0 + max(c - 0.8, 0.0) * 0.6);
          c = pow(max(c, 0.0), vec3(1.0 / 2.2));
          c = mix(c, vec3(dot(c, vec3(0.299, 0.587, 0.114))), uDesat);
          // Visão noturna: luminância amplificada em verde fósforo + linhas.
          float lum = dot(c, vec3(0.299, 0.587, 0.114));
          vec3 nv = vec3(0.15, 1.0, 0.25) * clamp(pow(lum, 0.6) * 1.9, 0.0, 1.0) * (0.92 + 0.08 * sin(px.y * 3.14159));
          c = mix(c, nv, uNV);
          c += (hash(px + fract(uTime * 7.31) * 113.0) - 0.5) * uGrain;
          vec2 d = vUv - 0.5;
          c *= 1.0 - uVignette * dot(d, d) * 2.2;
          c += (bayer(px) - 0.5) * uDither / uLevels;
          c = floor(clamp(c, 0.0, 1.0) * uLevels + 0.5) / uLevels;
          gl_FragColor = vec4(c, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
  }

  /** `exposure`: multiplicador de luz (1 = normal), aplicado antes da redução de cor do PS1. */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, t: number, desat = 0, nv = 0, exposure = 1): void {
    this.mat.uniforms.uTime.value = t;
    this.mat.uniforms.uExposure.value = exposure;
    this.mat.uniforms.uDesat.value = desat;
    this.mat.uniforms.uNV.value = nv;
    renderer.setRenderTarget(this.rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.quadScene, this.quadCam);
  }
}
