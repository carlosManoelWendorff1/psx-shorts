import * as THREE from 'three';
import type { PsxMaterials } from '../psx/materials';
import { hash1 } from '../rng';

/**
 * Fogo e explosões grandes, reaproveitáveis por qualquer entidade (galeão, forte, botes...).
 *
 * Tudo é "imediato": a cada quadro a entidade chama `begin()`, emite o que existe no instante t
 * (chamas, colunas de fumaça, brasas, explosões com a idade delas) e `end()`. Nada guarda estado
 * entre quadros: a mesma (idade, semente) sempre desenha a mesma coisa — qualquer quadro pode ser
 * renderizado fora de ordem.
 *
 * Os pools são InstancedMesh (poucas chamadas de desenho). Chamas, bola de fogo e clarão não têm névoa
 * (continuam fortes de longe, à noite); fumaça é Lambert semitransparente (a luz da cena pinta).
 */
export interface FireFxSizes {
  flames?: number;
  smoke?: number;
  fireballs?: number;
  chunks?: number;
  embers?: number;
  drops?: number;
  balls?: number;
}

export interface BlastOpts {
  /** Escala (1 = explosão de granada/morteiro grande; 4 = paiol de navio). */
  scale?: number;
  seed?: number;
  /** Na água: coluna d'água em vez de terra. */
  water?: boolean;
  /** Destroços de madeira (navio) em vez de terra. */
  wood?: boolean;
  /** Vento (m/s em x) empurrando a fumaça. */
  wind?: number;
}

type Pool = { mesh: THREE.InstancedMesh; n: number; colored: boolean };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export class FireFx {
  private readonly flamesOuter: Pool;
  private readonly flamesInner: Pool;
  private readonly smokeP: Pool;
  private readonly fireballP: Pool;
  private readonly chunkP: Pool;
  private readonly emberP: Pool;
  private readonly dropP: Pool;
  private readonly ballP: Pool;
  private readonly pools: Pool[];
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly col = new THREE.Color();
  private readonly zero = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(scene: THREE.Scene, mats: PsxMaterials, o: FireFxSizes = {}) {
    const pool = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, colored = false): Pool => {
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
      mesh.frustumCulled = false;
      if (colored) for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, this.col.setRGB(1, 1, 1));
      for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, this.zero);
      scene.add(mesh);
      return { mesh, n: 0, colored };
    };
    const basic = (color: string, fog = false) => mats.basic({ color, fog });
    // Línguas de fogo: pirâmides de 4 lados (pontudas em cima), duas camadas (laranja por fora, amarela por dentro).
    const tongue = () => new THREE.ConeGeometry(0.6, 1, 4).translate(0, 0.5, 0);
    this.flamesOuter = pool(tongue(), basic('#ff6a1a'), o.flames ?? 200);
    this.flamesInner = pool(tongue(), basic('#ffd860'), o.flames ?? 200);
    // Fumaça sem sombreamento (sem facetas de cristal); a cor já vem escurecida pela luz da cena (`setLight`).
    const smokeMat = mats.basic({ color: '#ffffff', transparent: true, opacity: 0.34 }); // < 0.35: não é obstáculo de câmera/QA
    smokeMat.depthWrite = false;
    this.smokeP = pool(new THREE.IcosahedronGeometry(1, 0), smokeMat, o.smoke ?? 300, true);
    this.smokeP.mesh.renderOrder = 3;
    this.fireballP = pool(new THREE.IcosahedronGeometry(1, 1), basic('#ffffff'), o.fireballs ?? 40, true);
    this.chunkP = pool(new THREE.BoxGeometry(1, 1, 1), mats.lambert({ color: '#ffffff' }), o.chunks ?? 160, true);
    this.emberP = pool(new THREE.BoxGeometry(1, 1, 1), basic('#ffb347'), o.embers ?? 160);
    const dropMat = mats.basic({ color: '#e6eeee', transparent: true, opacity: 0.85 });
    this.dropP = pool(new THREE.BoxGeometry(1, 1, 1), dropMat, o.drops ?? 160);
    this.ballP = pool(new THREE.SphereGeometry(1, 6, 4), mats.lambert({ color: '#1b1b1d' }), o.balls ?? 24);
    this.pools = [this.flamesOuter, this.flamesInner, this.smokeP, this.fireballP, this.chunkP, this.emberP, this.dropP, this.ballP];
  }

  /** Quanto de luz a fumaça recebe (1 = dia; ~0.3 = noite). Chame antes de emitir. */
  private light = 1;
  setLight(k: number): void {
    this.light = k;
  }

  begin(): void {
    for (const p of this.pools) p.n = 0;
  }

  end(): void {
    for (const p of this.pools) {
      for (let i = p.n; i < p.mesh.count; i++) p.mesh.setMatrixAt(i, this.zero);
      p.mesh.instanceMatrix.needsUpdate = true;
      if (p.colored && p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
    }
  }

  private put(p: Pool, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0, color?: THREE.Color): boolean {
    if (p.n >= p.mesh.count) return false;
    this.q.setFromEuler(this.e.set(rx, ry, rz));
    this.m4.compose(this.v.set(x, y, z), this.q, this.s.set(sx, sy, sz));
    p.mesh.setMatrixAt(p.n, this.m4);
    if (color && p.colored) p.mesh.setColorAt(p.n, color);
    p.n++;
    return true;
  }

  /** Língua de fogo tremulando (base em y), `size` ≈ largura em metros. */
  flame(x: number, y: number, z: number, size: number, seed: number, t: number): void {
    const fl = Math.floor(t * 13 + seed * 7);
    const k = 0.7 + 0.6 * hash1(fl + seed * 3.1);
    const k2 = 0.7 + 0.6 * hash1(fl * 1.7 + seed);
    const yaw = hash1(fl + seed) * 1.6;
    const sway = Math.sin(t * 9 + seed) * size * 0.08;
    this.put(this.flamesOuter, x, y, z, size * 0.85, size * 1.7 * k, size * 0.85, 0, yaw, sway * 0.3);
    this.put(this.flamesInner, x + sway * 0.3, y, z, size * 0.5, size * 1.05 * k2, size * 0.5, 0, yaw + 0.6, 0);
    // Pontinha que se solta em cima.
    const lick = (t * 2.6 + hash1(seed * 5)) % 1;
    this.put(this.flamesOuter, x + sway, y + size * (1.3 + lick * 1.2) * k, z, size * 0.35 * (1 - lick), size * 0.5 * (1 - lick), size * 0.35 * (1 - lick), 0, yaw, 0);
  }

  /** Uma bola de fumaça (cor em 0..1). */
  puff(x: number, y: number, z: number, r: number, color: THREE.Color, rot = 0): void {
    this.put(this.smokeP, x, y, z, r, r * 0.85, r, rot, rot * 1.3, 0, color.multiplyScalar(this.light));
  }

  /**
   * Coluna de fumaça subindo de (x, y, z): `n` bolas em ciclo (cada uma nasce em baixo, sobe e abre).
   * `dark` 0 = branca (pólvora/vapor), 1 = preta (madeira/piche queimando).
   */
  smokeColumn(x: number, y: number, z: number, o: { size: number; height: number; seed: number; t: number; dark?: number; n?: number; rate?: number; wind?: number }): void {
    const n = o.n ?? 4;
    const rate = o.rate ?? 0.22;
    const dark = o.dark ?? 0.85;
    for (let k = 0; k < n; k++) {
      const life = (o.t * rate + k / n + hash1(o.seed) ) % 1;
      const sd = o.seed * 31 + k + Math.floor(o.t * rate + k / n + hash1(o.seed)) * 7;
      const r = o.size * (0.55 + life * 2.4) * (0.8 + 0.4 * hash1(sd)) * (1 - 0.6 * Math.max(0, (life - 0.85) / 0.15));
      const g = 0.92 - dark * 0.78 + life * 0.12 * dark;
      this.col.setRGB(g, g * 0.98, g * 0.95);
      const wind = (o.wind ?? 1.5) * life * o.height * 0.35;
      this.puff(x + wind + (hash1(sd + 1) - 0.5) * o.size, y + life * o.height, z + (hash1(sd + 2) - 0.5) * o.size, r, this.col, life * 2 + k);
    }
  }

  /** Brasas subindo de um fogo. */
  embers(x: number, y: number, z: number, o: { seed: number; t: number; n?: number; spread?: number; height?: number }): void {
    const n = o.n ?? 6;
    for (let k = 0; k < n; k++) {
      const life = (o.t * 0.5 + k / n + hash1(o.seed + k)) % 1;
      const sd = o.seed * 17 + k + Math.floor(o.t * 0.5 + k / n + hash1(o.seed + k)) * 13;
      const sp = o.spread ?? 1.5;
      const sz = 0.07 * (1 - life);
      this.put(this.emberP, x + (hash1(sd) - 0.5) * sp + Math.sin(o.t * 3 + k) * 0.3 * life, y + life * (o.height ?? 6), z + (hash1(sd + 1) - 0.5) * sp, sz, sz, sz, o.t * 4, k, 0);
    }
  }

  /** Bala de canhão (esfera escura). */
  ball(x: number, y: number, z: number, r = 0.16): void {
    this.put(this.ballP, x, y, z, r, r, r);
  }

  /** Clarão esférico (ex.: boca do canhão). */
  flash(x: number, y: number, z: number, r: number, color = this.col.setRGB(1, 0.92, 0.6)): void {
    this.put(this.fireballP, x, y, z, r, r, r, 0, 0, 0, color);
  }

  /** Pedaço sólido (terra, madeira, pedra) com cor. */
  chunk(x: number, y: number, z: number, sx: number, sy: number, sz: number, rx: number, ry: number, rz: number, color: THREE.Color): void {
    this.put(this.chunkP, x, y, z, sx, sy, sz, rx, ry, rz, color);
  }

  /** Gotas (respingo, coluna d'água). */
  drop(x: number, y: number, z: number, r: number): void {
    this.put(this.dropP, x, y, z, r, r * 1.6, r);
  }

  /**
   * Fumaça de pólvora de um disparo de canhão: nuvem branca grande saindo pela boca (direção dx, dz),
   * abrindo e derivando com o vento por `life` segundos.
   */
  gunSmoke(x: number, y: number, z: number, dx: number, dz: number, age: number, seed: number, o: { life?: number; size?: number; wind?: number } = {}): void {
    const life = o.life ?? 9;
    if (age < 0 || age > life) return;
    const size = o.size ?? 1;
    const fade = 1 - clamp01((age - life * 0.7) / (life * 0.3));
    for (let k = 0; k < 7; k++) {
      const sd = seed * 13 + k;
      const reach = (1 - Math.exp(-age * (2.5 + hash1(sd) * 2))) * (4 + hash1(sd + 1) * 7) * size;
      const r = size * (0.9 + age * (0.45 + hash1(sd + 2) * 0.3)) * (0.6 + 0.6 * hash1(sd + 3)) * (0.35 + 0.65 * fade);
      const g = 0.93 - hash1(sd + 4) * 0.12;
      this.col.setRGB(g, g, g * 0.98);
      this.puff(
        x + dx * reach + (o.wind ?? 1.2) * age + (hash1(sd + 5) - 0.5) * 2 * size,
        y + age * (0.25 + hash1(sd + 6) * 0.35) + (hash1(sd + 7) - 0.4) * 1.4 * size,
        z + dz * reach + (hash1(sd + 8) - 0.5) * 2 * size,
        r,
        this.col,
        k + age * 0.3,
      );
    }
  }

  /** Impacto de bala de canhão no chão/água: terra (ou água) voando e poeira. */
  shellImpact(x: number, y: number, z: number, age: number, seed: number, water: boolean, soil = this.col.setRGB(0.55, 0.46, 0.33)): void {
    if (age < 0 || age > 4) return;
    const soilC = soil.clone();
    if (age < 0.18) this.flash(x, y + 0.5, z, 0.8 + age * 8, this.col.setRGB(1, 0.85, 0.5));
    for (let k = 0; k < 14; k++) {
      const sd = seed * 41 + k;
      const vx = (hash1(sd) - 0.5) * 9, vz = (hash1(sd + 1) - 0.5) * 9, vy = 5 + hash1(sd + 2) * 9;
      const a = Math.min(age, 1.6);
      const yy = vy * a - 6 * a * a;
      if (yy < -0.2) continue;
      const px = x + vx * a, pz = z + vz * a;
      if (water) this.drop(px, y + Math.max(0, yy), pz, 0.12 + hash1(sd + 3) * 0.12);
      else this.chunk(px, y + Math.max(0, yy), pz, 0.25, 0.22, 0.25, a * 8, a * 5, 0, soilC);
    }
    if (!water) {
      for (let k = 0; k < 4; k++) {
        const sd = seed * 7 + k;
        const r = (0.8 + age * 1.1) * (0.7 + hash1(sd) * 0.6) * (1 - clamp01((age - 2.8) / 1.2));
        this.col.copy(soilC).lerp(new THREE.Color(0.75, 0.7, 0.6), 0.5);
        this.puff(x + (hash1(sd + 1) - 0.5) * 2.4 + age * 0.8, y + 0.6 + age * (0.6 + hash1(sd + 2)), z + (hash1(sd + 3) - 0.5) * 2.4, r, this.col, k);
      }
    }
  }

  /**
   * Explosão grande (paiol de pólvora, depósito): clarão, bola de fogo subindo e escurecendo, destroços,
   * brasas, coluna de fumaça em cogumelo e, na água, coluna d'água. `age` em segundos desde a explosão.
   */
  blast(x: number, y: number, z: number, age: number, o: BlastOpts = {}): void {
    if (age < 0 || age > 22) return;
    const S = o.scale ?? 1;
    const seed = o.seed ?? 1;
    const wind = o.wind ?? 1.5;
    // Clarão branco.
    if (age < 0.4) {
      const k = age / 0.4;
      this.flash(x, y + S, z, S * (1.5 + k * 5.5), this.col.setRGB(1, 1 - k * 0.15, 0.85 - k * 0.45));
    }
    // Bola de fogo: várias esferas que crescem, sobem e esfriam (branco → laranja → vermelho → fumaça).
    if (age < 2.8) {
      for (let k = 0; k < 26; k++) {
        const sd = seed * 29 + k;
        const core = k < 8; // miolo: menor, mais quente, mais alto
        const a = hash1(sd) * Math.PI * 2, up = hash1(sd + 1);
        const a2 = Math.min(age, 1.4);
        const out = S * (core ? 0.3 + hash1(sd + 2) * 1.0 : 0.8 + hash1(sd + 2) * 2.2) * (1 - Math.exp(-a2 * 3));
        const r = S * (core ? 0.45 : 0.55 + 0.5 * hash1(sd + 3)) * (0.6 + Math.min(age, 1.3) * 1.15) * (age > 2 ? 1 - (age - 2) / 0.8 : 1);
        // Cada esfera esfria no seu tempo: branco-amarelo → laranja → vermelho escuro → fuligem.
        const life = core ? 2 : 1.1 + hash1(sd + 4) * 0.7;
        const heat = clamp01(1 - age / life);
        const soot = clamp01((0.35 - heat) / 0.35);
        this.col.setRGB(
          (0.25 + 0.75 * Math.min(1, heat * 2)) * (1 - soot * 0.8),
          (0.05 + 0.9 * heat * heat) * (1 - soot * 0.6),
          (0.02 + 0.6 * heat ** 3) * (1 - soot * 0.5),
        );
        this.flash(x + Math.cos(a) * out, y + S * 0.6 + up * out * 0.9 + age * S * (core ? 1.6 : 1.1), z + Math.sin(a) * out, Math.max(0, r), this.col);
      }
    }
    // Destroços (madeira ou terra) em parábola; somem ao cair na água.
    const woodC = new THREE.Color(0.24, 0.16, 0.09), darkC = new THREE.Color(0.08, 0.07, 0.06);
    const soilC = new THREE.Color(0.5, 0.42, 0.3);
    for (let k = 0; k < 46; k++) {
      const sd = seed * 53 + k;
      const a = hash1(sd) * Math.PI * 2;
      const hs = (4 + hash1(sd + 1) * 13) * Math.sqrt(S);
      const vy = (7 + hash1(sd + 2) * 20) * Math.sqrt(S);
      const yy = y + S * 0.5 + vy * age - 4.9 * age * age;
      if (yy < y - 0.5) continue;
      const len = (o.wood ? 0.4 + hash1(sd + 3) * 1.8 : 0.3) * Math.min(2, S * 0.5 + 0.5);
      this.chunk(x + Math.cos(a) * hs * age, yy, z + Math.sin(a) * hs * age, len, 0.18 * Math.max(1, S * 0.4), 0.3 * Math.max(1, S * 0.3), age * 6 * hash1(sd + 4), age * 4, age * 3, o.wood ? (hash1(sd + 5) < 0.3 ? darkC : woodC) : soilC);
    }
    // Brasas espalhando.
    if (age < 5) {
      for (let k = 0; k < 40; k++) {
        const sd = seed * 71 + k;
        const a = hash1(sd) * Math.PI * 2;
        const hs = (6 + hash1(sd + 1) * 14) * Math.sqrt(S);
        const vy = (6 + hash1(sd + 2) * 16) * Math.sqrt(S);
        const yy = y + S + vy * age - 3 * age * age;
        if (yy < y) continue;
        const sz = 0.12 * Math.sqrt(S) * (1 - age / 5);
        this.put(this.emberP, x + Math.cos(a) * hs * age * 0.7, yy, z + Math.sin(a) * hs * age * 0.7, sz, sz, sz, age * 5, k, 0);
      }
    }
    // Coluna de fumaça em cogumelo: sobe por ~20 s, preta embaixo, cinza em cima.
    if (age > 0.5) {
      const life = age - 0.5;
      for (let k = 0; k < 22; k++) {
        const sd = seed * 97 + k;
        const h = k / 21;
        const rise = Math.min(1, life / (3 + h * 6));
        const yy = y + S + h * S * 7 * rise + life * 0.12 * S;
        const spread = (h > 0.7 ? 2 : 0.8) * S * (0.6 + hash1(sd) * 0.8) * (0.4 + rise * 0.8);
        const a = hash1(sd + 1) * Math.PI * 2;
        const r = S * (0.6 + h * 0.9) * (0.5 + rise * 0.8) * (0.75 + 0.5 * hash1(sd + 2)) * (age > 18 ? (22 - age) / 4 : 1);
        const g = 0.1 + h * 0.22 + hash1(sd + 3) * 0.06;
        this.col.setRGB(g, g * 0.95, g * 0.9);
        this.puff(x + Math.cos(a) * spread + wind * life * (0.3 + h), yy, z + Math.sin(a) * spread, r, this.col, k + life * 0.1);
      }
    }
    // Coluna d'água.
    if (o.water && age < 3.5) {
      for (let k = 0; k < 60; k++) {
        const sd = seed * 113 + k;
        const a = hash1(sd) * Math.PI * 2;
        const rr = S * (1.5 + hash1(sd + 1) * 3.5);
        const vy = (5 + hash1(sd + 2) * 8) * Math.sqrt(S) * 0.6;
        const yy = vy * age - 4.9 * age * age;
        if (yy < 0) continue;
        this.drop(x + Math.cos(a) * rr * (1 + age * 0.6), y + yy, z + Math.sin(a) * rr * (1 + age * 0.6), 0.25 * Math.sqrt(S));
      }
    }
  }
}
