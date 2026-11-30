import * as THREE from 'three';
import type { BearDef } from '../../episodes/schema';
import { BearAction } from '../actions';
import { box, merge } from '../models';
import { tex } from '../psx/textures';
import type { BuildCtx, Entity, Frame } from './types';

const DEG = Math.PI / 180;

interface Leg {
  g: THREE.Group;
  /** Lado (+1 direita, −1 esquerda) e se é pata dianteira. */
  side: number;
  front: boolean;
}

/** Estado de cada beat: onde o urso está no começo, quanto anda e para onde olha. */
interface Span {
  start: number;
  end: number;
  x0: number;
  z0: number;
  dx: number;
  dz: number;
  yaw0: number;
  yaw1: number;
  pose: string;
  prevPose: string;
  hidden: boolean;
}

/**
 * Urso caricato (pardo por padrão): corpanzil com corcova, cabeção, olhos grandes, focinho claro e garras.
 * Poses: idle (respira, balança a cabeça), walk, run, roar (fica de pé nas patas de trás e ruge),
 * swipe (meio erguido, patadas em ciclo), sit (sentado, satisfeito). Anda com `move`, como o esquadrão.
 */
export class Bear implements Entity {
  readonly id: string;
  private readonly root = new THREE.Group();
  /** Tronco: pivô no quadril (para ficar de pé). */
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly jaw = new THREE.Group();
  private readonly legs: Leg[] = [];
  private readonly spans: Span[] = [];
  private readonly tmp = new THREE.Vector3();
  private pawR!: THREE.Group;

  constructor(private readonly def: BearDef, private readonly ctx: BuildCtx) {
    this.id = def.id;
    const m = ctx.mats;
    const fur = m.lambert({ map: tex.hood(def.color) });
    const light = m.lambert({ map: tex.hood(def.muzzle) });
    const black = m.lambert({ color: '#141010' });
    const claw = m.lambert({ color: '#e8dfc8' });
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material) => new THREE.Mesh(geo, mat);

    // Tronco: corpo comprido, corcova sobre os ombros, barriga mais clara.
    this.torso.position.set(0, 0.95, -0.7);
    this.torso.add(mesh(merge([box(1.15, 1.05, 2.1, 0, 0.12, 0.95), box(0.95, 0.35, 0.8, 0, 0.72, 1.45), box(0.7, 0.5, 0.5, 0, 0.0, -0.15)]), fur));
    this.torso.add(mesh(box(0.8, 0.1, 1.4, 0, -0.42, 1.0), light));
    // Cabeça (grande, caricata) no pescoço.
    const H = 1.25;
    this.head.position.set(0, 0.35, 2.0);
    this.torso.add(mesh(box(0.7, 0.7, 0.6, 0, 0.25, 1.85), fur)); // pescoço
    this.head.add(mesh(merge([box(0.75 * H, 0.62 * H, 0.62 * H, 0, 0, 0), box(0.2 * H, 0.2 * H, 0.1 * H, -0.3 * H, 0.36 * H, -0.05), box(0.2 * H, 0.2 * H, 0.1 * H, 0.3 * H, 0.36 * H, -0.05)]), fur));
    this.head.add(mesh(merge([box(0.12 * H, 0.12 * H, 0.04, -0.3 * H, 0.36 * H, 0.0), box(0.12 * H, 0.12 * H, 0.04, 0.3 * H, 0.36 * H, 0.0)]), light)); // dentro das orelhas
    this.head.add(mesh(box(0.42 * H, 0.26 * H, 0.38 * H, 0, -0.1 * H, 0.45 * H), light)); // focinho
    this.head.add(mesh(box(0.18 * H, 0.11 * H, 0.08 * H, 0, -0.06 * H, 0.65 * H), black)); // nariz
    // Olhos grandes de desenho, com sobrancelha brava.
    const ey = 0.2 * H, ez = 0.31 * H + 0.01;
    this.head.add(mesh(merge([box(0.15 * H, 0.17 * H, 0.03, -0.17 * H, ey, ez), box(0.15 * H, 0.17 * H, 0.03, 0.17 * H, ey, ez)]), m.basic({ color: '#f2efe6' })));
    this.head.add(mesh(merge([box(0.07 * H, 0.09 * H, 0.03, -0.15 * H, ey - 0.02 * H, ez + 0.012), box(0.07 * H, 0.09 * H, 0.03, 0.15 * H, ey - 0.02 * H, ez + 0.012)]), m.basic({ color: '#111111' })));
    this.head.add(mesh(merge([box(0.2 * H, 0.04 * H, 0.04, -0.17 * H, ey + 0.12 * H, ez).rotateZ(-0.35 * 0), box(0.2 * H, 0.04 * H, 0.04, 0.17 * H, ey + 0.12 * H, ez)]), m.lambert({ color: '#2a1a10' })));
    // Boca: céu da boca vermelho e mandíbula que abre (com dentes).
    this.head.add(mesh(box(0.34 * H, 0.04, 0.34 * H, 0, -0.24 * H, 0.42 * H), m.basic({ color: '#6a1414' })));
    this.jaw.position.set(0, -0.24 * H, 0.28 * H);
    this.jaw.add(mesh(box(0.36 * H, 0.1 * H, 0.38 * H, 0, -0.05 * H, 0.17 * H), light));
    this.jaw.add(mesh(box(0.3 * H, 0.03, 0.3 * H, 0, 0.0, 0.17 * H), m.basic({ color: '#7a1a1a' })));
    this.jaw.add(mesh(merge([box(0.05, 0.08, 0.05, -0.12 * H, 0.04, 0.34 * H), box(0.05, 0.08, 0.05, 0.12 * H, 0.04, 0.34 * H)]), claw));
    this.head.add(mesh(merge([box(0.05, 0.08, 0.05, -0.12 * H, -0.28 * H, 0.6 * H), box(0.05, 0.08, 0.05, 0.12 * H, -0.28 * H, 0.6 * H)]), claw));
    this.head.add(this.jaw);
    this.torso.add(this.head);
    this.root.add(this.torso);

    // Pernas: grossas, pata larga com garras. Dianteiras presas ao tronco (sobem quando fica de pé).
    const leg = (side: number, front: boolean) => {
      const g = new THREE.Group();
      const L = front ? 0.95 : 0.95;
      g.add(mesh(box(0.36, L, 0.42, 0, -L / 2 + 0.05, 0), fur));
      const paw = new THREE.Group();
      paw.position.set(0, -L + 0.05, 0.05);
      paw.add(mesh(box(0.4, 0.14, 0.5, 0, 0.02, 0.05), fur));
      paw.add(mesh(merge([-0.13, -0.045, 0.045, 0.13].map((x) => box(0.05, 0.05, 0.16, x, -0.02, 0.36))), claw));
      g.add(paw);
      if (front) {
        g.position.set(0.42 * side, -0.1, 1.55);
        this.torso.add(g);
        if (side > 0) this.pawR = paw;
      } else {
        g.position.set(0.42 * side, 0.95, -0.55);
        this.root.add(g);
      }
      this.legs.push({ g, side, front });
    };
    leg(1, true); leg(-1, true); leg(1, false); leg(-1, false);
    this.root.add(mesh(box(0.25, 0.22, 0.2, 0, 1.05, -0.9), fur)); // rabinho
    this.root.scale.setScalar(def.scale);
    ctx.scene.add(this.root);

    // Trajeto por beat (deslocamentos acumulam, como no esquadrão).
    let x = def.pos[0], z = def.pos[2];
    let yaw = def.facing * DEG;
    let prev = 'idle';
    for (const b of ctx.tl.beats) {
      const a = BearAction.parse(b.actions[def.id] ?? {});
      const [dx, dz] = a.move ?? [0, 0];
      const yaw1 = a.face !== undefined ? a.face * DEG : Math.hypot(dx, dz) > 0.01 ? Math.atan2(dx, dz) : yaw;
      const pose = a.pose ?? (Math.hypot(dx, dz) / b.duration > 3 ? 'run' : Math.hypot(dx, dz) > 0.01 ? 'walk' : 'idle');
      this.spans.push({ start: b.start, end: b.start + b.duration, x0: x, z0: z, dx, dz, yaw0: yaw, yaw1, pose, prevPose: prev, hidden: a.hidden });
      x += dx; z += dz; yaw = yaw1; prev = pose;
    }
  }

  private span(t: number): Span {
    let s = this.spans[0];
    for (const sp of this.spans) if (sp.start <= t) s = sp;
    return s;
  }

  update(f: Frame): void {
    const t = f.t;
    const sp = this.span(t);
    this.root.visible = !sp.hidden;
    const u = Math.min(1, Math.max(0, (t - sp.start) / Math.max(0.01, sp.end - sp.start)));
    const x = sp.x0 + sp.dx * u, z = sp.z0 + sp.dz * u;
    const turn = Math.min(1, (t - sp.start) / 0.5);
    let dy = sp.yaw1 - sp.yaw0;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    const yaw = sp.yaw0 + dy * turn;
    const tau = t - sp.start;
    // Pesos das poses (transição de 0,4 s a partir da anterior).
    const k = Math.min(1, tau / 0.4);
    const w = (name: string) => (sp.pose === name ? k : 0) + (sp.prevPose === name && sp.prevPose !== sp.pose ? 1 - k : 0) + (sp.pose === name && sp.prevPose === name ? 1 - k : 0);
    const rear = w('roar') * 1.15 + w('swipe') * 0.55 + w('sit') * 0.75;
    const moving = sp.pose === 'walk' || sp.pose === 'run';
    const speed = Math.hypot(sp.dx, sp.dz) / Math.max(0.01, sp.end - sp.start);
    const cad = sp.pose === 'run' ? 9 : 5;
    const ph = moving ? (Math.hypot(sp.dx, sp.dz) * u) / Math.max(0.6, speed / cad) : 0;
    const gait = moving ? Math.min(1, tau / 0.3) : 0;
    const bob = moving ? Math.abs(Math.sin(ph)) * (sp.pose === 'run' ? 0.18 : 0.06) : Math.sin(t * 1.6) * 0.02;

    this.root.position.set(x, this.ctx.heightAt(x, z) + bob * this.def.scale, z);
    this.root.rotation.set(0, yaw, 0);
    // De pé: o tronco gira para cima em torno do quadril; sentado: o quadril também desce.
    this.torso.rotation.x = -rear + (moving ? Math.sin(ph * 2) * 0.03 : Math.sin(t * 1.6) * 0.015);
    this.root.position.y -= w('sit') * 0.45 * this.def.scale;

    // Cabeça: compensa parte da inclinação (continua olhando para a frente), balança no idle, sacode no rugido.
    const roarShake = w('roar') * Math.sin(t * 18) * 0.08;
    this.head.rotation.set(rear * 0.75 + Math.sin(t * 0.9) * 0.06 * w('idle'), Math.sin(t * 0.7) * 0.25 * (w('idle') + w('sit')) + roarShake, 0);
    // Boca: aberta no rugido e nas patadas.
    const open = w('roar') * (0.55 + 0.1 * Math.sin(t * 20)) + w('swipe') * (0.3 + 0.2 * Math.sin(t * 9));
    this.jaw.rotation.x = open;

    for (const l of this.legs) {
      const diag = (l.front ? 1 : -1) * l.side;
      let rx = moving ? Math.sin(ph + (diag > 0 ? 0 : Math.PI)) * (sp.pose === 'run' ? 0.75 : 0.45) * gait : 0;
      let rz = 0;
      if (l.front) {
        // Patas da frente: de pé ficam erguidas e abertas, prontas para a patada; na patada, a direita varre em ciclo.
        rx += -rear * 0.55 * (w('roar') + w('swipe')) / Math.max(0.01, w('roar') + w('swipe') + w('sit'));
        rz += l.side * 0.35 * w('roar') + l.side * Math.sin(t * 6) * 0.12 * w('roar');
        if (w('swipe') > 0) {
          const P = 0.6;
          const c = (((tau + (l.side > 0 ? 0 : P / 2)) % P) + P) % P / P;
          const sw = c < 0.35 ? c / 0.35 : 1 - (c - 0.35) / 0.65;
          rx += -1.6 * sw * w('swipe');
          rz += l.side * (0.2 + 0.9 * (sw > 0.5 ? 1 - sw : sw)) * w('swipe');
        }
        rx += rear * w('sit') * 0.9; // sentado: patas da frente esticadas para baixo
      } else {
        // Pernas de trás: de pé, compensam (ficam verticais); sentado, esticam para a frente.
        rx += rear;
        rx += -w('sit') * 1.1;
      }
      l.g.rotation.set(rx, 0, rz);
    }
  }

  /** Âncoras do urso: "" (corpo), "head" (cabeça), "paw" (pata dianteira direita, para closes nas garras). */
  anchor(name: string): THREE.Vector3 | undefined {
    this.root.updateMatrixWorld(true);
    if (name === 'head') return this.head.getWorldPosition(this.tmp).clone();
    if (name === 'paw') return this.pawR.getWorldPosition(this.tmp).clone();
    if (name === '' || name === 'center') return this.torso.localToWorld(this.tmp.set(0, 0.1, 0.9)).clone();
    return undefined;
  }
}
