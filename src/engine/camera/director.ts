import * as THREE from 'three';
import type { CamKey, Target } from '../../episodes/schema';
import type { Frame } from '../entities/types';
import { easings, lerp, type TimedBeat } from '../timeline';
import { fitDistance, fovFor, personFrame, placeAt, sideDir, yawDir, type Shot } from './framing';
import { applyCorrection, chooseCorrections, wholeShot, CANDIDATES, correctionAt, NO_CORRECTION, Occluders, type Correction } from './obstruction';

/** O que o diretor precisa do motor. */
export interface DirectorHost {
  resolve(target: Target, f: Frame, out?: THREE.Vector3): THREE.Vector3;
  /** Tipo da entidade (`army`, `squad`...) pelo id. */
  kindOf(id: string): string | undefined;
  heightAt(x: number, z: number): number;
  /** Posiciona todas as entidades no instante t (usado para amostrar o plano inteiro). */
  poseAt(t: number): Frame;
  aspect: number;
}

/** Um plano resolvido num instante. */
export interface ShotState {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  near: number;
  exposure: number;
  /** Primeira pessoa (sem desvio de obstáculos: o olho é do personagem). */
  pov: boolean;
  /** Metros a ignorar a partir do alvo (o próprio corpo do assunto). */
  skipStart: number;
  /** Metros a ignorar perto da câmera (ombro no primeiro plano). */
  skipEnd: number;
  /** Meio tamanho do assunto (m). */
  radius: number;
  /** Close de rosto/peito: o desvio não pode subir nem girar demais (o rosto tem que continuar à vista). */
  tight: boolean;
}

/** Pontos do quadro (fração da meia largura/altura) testados além do centro. */
const FRAME_PTS: [number, number][] = [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]];

/** Amostras por beat para o desvio de obstáculos. */
const SAMPLES = 9;
/** A câmera nunca chega mais perto que isto do ponto que olha. */
const MIN_DIST = 0.9;

/**
 * Diretor de câmera: transforma as chaves do roteiro (pos/orbit/frame/pov/over) em posição, alvo,
 * fov, plano de corte e exposição; e corrige o plano para não atravessar árvores e modelos.
 *
 * Determinismo: as correções de cada beat são calculadas uma vez, posicionando a cena em instantes
 * fixos do beat (não dependem da ordem em que os quadros são pedidos).
 */
export class CameraDirector {
  readonly occluders: Occluders;
  private readonly cache = new Map<number, Correction[]>();
  private readonly v = new THREE.Vector3();
  private readonly v2 = new THREE.Vector3();

  constructor(scene: THREE.Scene, private readonly host: DirectorHost) {
    this.occluders = new Occluders(scene, host.heightAt);
  }

  /** Calcula (uma vez) as correções do beat. Chame ANTES de posicionar as entidades no quadro atual. */
  prepare(beat: TimedBeat): void {
    if (this.cache.has(beat.index)) return;
    const c = beat.camera;
    if (!c.avoid) return void this.cache.set(beat.index, [NO_CORRECTION]);
    const shots: ShotState[] = [];
    const flags: boolean[][] = [];
    for (let i = 0; i < SAMPLES; i++) {
      const k = Math.min(0.999, i / (SAMPLES - 1));
      const f = this.host.poseAt(beat.start + beat.duration * k);
      const s = this.shot(beat, k, f);
      shots.push(s);
      if (s.pov) continue;
      this.occluders.collect();
      // Primeiro só "sem correção"; as outras só se precisar (pose de novo abaixo).
      flags.push([this.clear(s, NO_CORRECTION)]);
    }
    if (shots.some((s) => s.pov) || flags.every((f) => f[0])) return void this.cache.set(beat.index, [NO_CORRECTION]);
    for (let i = 0; i < SAMPLES; i++) {
      const k = Math.min(0.999, i / (SAMPLES - 1));
      this.host.poseAt(beat.start + beat.duration * k);
      this.occluders.collect();
      // Por cima do ombro: girar em volta de um alvo distante jogaria a câmera longe; fica como está.
      flags[i] = CANDIDATES.map((cand, j) => (j === 0 ? flags[i][0] : shots[i].skipEnd > 0 ? false : this.clear(shots[i], cand)));
    }
    const ok = (i: number, cand: Correction) => flags[i][CANDIDATES.indexOf(cand)];
    // Closes: primeiro só correções discretas (o rosto continua de frente); se não der, qualquer uma.
    // Num close, cada amostra tenta antes uma correção discreta (sem passar por cima do chapéu).
    const gentle = CANDIDATES.filter((x) => x.lift <= 0.3 && Math.abs(x.yaw) <= 40);
    const list = shots.some((s) => s.tight)
      ? wholeShot(SAMPLES, ok, gentle) ??
        shots.map((sh, i) => (sh.tight ? gentle.find((c) => ok(i, c)) : undefined) ?? CANDIDATES.find((c) => ok(i, c)) ?? NO_CORRECTION)
      : chooseCorrections(SAMPLES, ok);
    if (list.some((x) => x !== NO_CORRECTION) && import.meta.env?.DEV) console.log(`[cam] beat ${beat.index}: correção`, JSON.stringify(list[0]), list.every((x) => x === list[0]) ? '(plano inteiro)' : '(por amostra)');
    this.cache.set(beat.index, list);
  }

  /** Plano final do quadro (com correção de obstáculos e plano de corte do POV). */
  frame(f: Frame): ShotState {
    const { beat, k } = f.at;
    const s = this.shot(beat, k, f);
    if (s.pov) {
      this.occluders.collect();
      s.near = this.povNear(s);
      return s;
    }
    const list = this.cache.get(beat.index);
    if (list && s.skipEnd === 0) applyCorrection(s.pos, s.look, correctionAt(list, k), s.pos);
    return s;
  }

  /** Plano desejado (sem correção) no progresso k do beat. */
  shot(beat: TimedBeat, k: number, f: Frame): ShotState {
    const c = beat.camera;
    const e = easings[c.ease](k);
    const a = this.key(c.from, f);
    const b = c.to ? this.key(c.to, f) : a;
    if (b === a) return a;
    a.pos.lerp(b.pos, e);
    a.look.lerp(b.look, e);
    a.fov = lerp(a.fov, b.fov, e);
    a.near = lerp(a.near, b.near, e);
    a.exposure = lerp(a.exposure, b.exposure, e);
    a.pov = a.pov && b.pov;
    a.skipStart = lerp(a.skipStart, b.skipStart, e);
    a.skipEnd = lerp(a.skipEnd, b.skipEnd, e);
    a.radius = lerp(a.radius, b.radius, e);
    a.tight = e < 0.5 ? a.tight : b.tight;
    return a;
  }

  private clear(s: ShotState, c: Correction): boolean {
    const p = applyCorrection(s.pos, s.look, c, this.v);
    if (p.distanceTo(s.look) < MIN_DIST) return false;
    if (s.skipEnd > 0) {
      // Por cima do ombro: o ombro no primeiro plano é proposital.
      if (p.y < this.host.heightAt(p.x, p.z) + 0.25) return false;
      return this.occluders.firstHit(s.look, p, s.skipStart, s.skipEnd) === null;
    }
    if (!this.occluders.isClear(p, s.look, s.skipStart)) return false;
    // Não basta o centro: algo grande na frente da lente (outro soldado, um tronco) tapa o quadro.
    // Raios da câmera para 8 pontos do quadro; o primeiro plano (até 75% do caminho) deve estar quase livre.
    const dist = p.distanceTo(s.look);
    const fwd = this.v2.subVectors(s.look, p).normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd);
    const halfH = Math.tan((s.fov * Math.PI) / 360) * dist;
    const halfW = halfH * this.host.aspect;
    const q = new THREE.Vector3();
    let blocked = 0;
    for (const [x, y] of FRAME_PTS) {
      q.copy(s.look).addScaledVector(right, x * halfW).addScaledVector(up, y * halfH);
      // O fim do raio (chapéu/aba do próprio assunto) não conta.
      if (this.occluders.firstHit(p, q, 0.05, Math.max(dist * 0.25, s.radius + 0.35)) !== null && ++blocked > 1) return false;
    }
    return true;
  }

  /** POV: o plano de corte pula o corpo do dono e o mato logo à frente (como uma lente longa que foca além). */
  private povNear(s: ShotState): number {
    const dist = s.pos.distanceTo(s.look);
    const maxNear = Math.max(s.near, dist * 0.8 - 1);
    let near = s.near;
    for (const h of this.occluders.allHits(s.pos, s.look, s.near, 1.2)) {
      if (h > maxNear) break;
      near = h + 0.3;
    }
    return Math.min(near, maxNear);
  }

  /** Resolve uma chave de câmera. */
  private key(k: CamKey, f: Frame): ShotState {
    const H = this.host;
    const s: ShotState = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: k.fov, near: k.near ?? 0.1, exposure: k.exposure ?? 1, pov: false, skipStart: 0.5, skipEnd: 0, radius: 0.5, tight: false };

    if (k.frame) {
      const fr = k.frame;
      const subject = typeof k.look === 'string' ? k.look : '';
      const person = subject ? this.personOf(subject) : null;
      let span: number, width: number;
      let dir: THREE.Vector3;
      if (person && fr.shot !== 'group' && fr.shot !== 'object') {
        const head = H.resolve(`${subject}.head`, f, new THREE.Vector3());
        const body = H.resolve(subject, f, new THREE.Vector3());
        const eyes = H.resolve(`${subject}.eyes`, f, new THREE.Vector3());
        const pf = personFrame({ head, body, ground: H.heightAt(body.x, body.z) }, fr.shot);
        s.look.copy(pf.center);
        span = pf.span;
        width = pf.width;
        dir = fr.yaw !== undefined ? yawDir(fr.yaw) : sideDir(eyes.sub(head), fr.side);
        s.skipStart = 0.45;
        s.radius = Math.min(1.2, Math.max(0.4, Math.min(span, width) / 2));
        s.tight = fr.shot === 'face' || fr.shot === 'head' || fr.shot === 'bust';
      } else {
        H.resolve(k.look, f, s.look);
        span = fr.size ?? (subject ? this.groupSize(subject, f) : 3);
        width = span;
        dir = yawDir(fr.yaw ?? fr.side);
        s.skipStart = Math.min(2, Math.max(0.5, span * 0.35));
        s.radius = Math.min(2, span / 2);
      }
      const dist = fr.dist ?? fitDistance(span, width, k.fov, H.aspect);
      placeAt(s.look, dir, dist, fr.tilt, s.pos);
      return s;
    }

    H.resolve(k.look, f, s.look);

    if (k.over) {
      const from = H.resolve(k.over.from, f, new THREE.Vector3());
      const back = this.v2.subVectors(from, s.look).setY(0);
      if (back.lengthSq() < 1e-6) back.set(0, 0, 1);
      back.normalize();
      const right = new THREE.Vector3(-back.z, 0, back.x);
      s.pos.copy(from).addScaledVector(back, k.over.dist).addScaledVector(right, k.over.side);
      s.pos.y += k.over.height;
      s.skipStart = 0.5;
      s.skipEnd = k.over.dist + 0.7;
      return s;
    }

    if (k.orbit) {
      const a = (k.orbit.yaw * Math.PI) / 180;
      s.pos.set(s.look.x + Math.sin(a) * k.orbit.dist, s.look.y + k.orbit.height, s.look.z + Math.cos(a) * k.orbit.dist);
      return s;
    }

    H.resolve(k.pos!, f, s.pos);
    // Câmera nos olhos de alguém = primeira pessoa, mesmo sem `pov` explícito (episódios antigos).
    const pov = k.pov ?? (typeof k.pos === 'string' && k.pos.endsWith('.eyes') ? { lift: 0.15, clear: 1.2 } : undefined);
    if (pov) {
      s.pov = true;
      s.pos.y += pov.lift;
      s.near = Math.max(s.near, pov.clear);
      if ('fit' in pov && pov.fit) s.fov = fovFor(pov.fit, s.pos.distanceTo(s.look));
    }
    return s;
  }

  /** "selva.m3", "guardas.u1", "sentinela.hero" são pessoas (têm cabeça, olhos e corpo). */
  private personOf(subject: string): boolean {
    const [id, ...rest] = subject.split('.');
    const r = rest.join('.');
    const kind = this.host.kindOf(id);
    return (kind === 'squad' && /^m\d+$/.test(r)) || (kind === 'army' && /^(u\d+|hero)$/.test(r));
  }

  /** Tamanho de um grupo: para esquadrões, o espalhamento dos membros; senão 3 m. */
  private groupSize(subject: string, f: Frame): number {
    const [id, ...rest] = subject.split('.');
    if (rest.length || this.host.kindOf(id) !== 'squad') return 3;
    const box = new THREE.Box3();
    let prev: THREE.Vector3 | null = null;
    for (let i = 0; i < 16; i++) {
      const p = this.host.resolve(`${id}.m${i}`, f, new THREE.Vector3());
      if (prev && p.equals(prev)) break; // o índice passou do último membro
      box.expandByPoint(p);
      prev = p;
    }
    const size = box.getSize(this.v);
    return Math.max(2.4, Math.max(size.x, size.z) * 1.15 + 1.2);
  }
}

export type { Shot };
