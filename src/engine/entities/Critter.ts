import * as THREE from 'three';
import type { CritterDef } from '../../episodes/schema';
import { CritterAction } from '../actions';
import { box, merge } from '../models';
import { tex } from '../psx/textures';
import type { BuildCtx, Entity, Frame } from './types';

const DEG = Math.PI / 180;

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
  launch?: { height: number; spin: number; time: number; at: number };
}

/**
 * Bichos de duas pernas, caricatos (comédia):
 * - `ganso`: branco, bico laranja, pescoço comprido. Poses idle, walk (gingando), run (asas batendo), hiss (pescoço
 *   esticado, asas abertas, bico aberto), peck (bicadas em ciclo), fly (pulo batendo asas), down (caído).
 * - `canguru`: em pé apoiado no rabo, coxas enormes, orelhas compridas; `gloves` = luvas de boxe.
 *   Poses idle, walk/run (pulando), box (jabs), kick (apoia no rabo e chuta com as duas pernas), flex, down.
 * Anda com `move` [dx, dz] por beat (acumula) e olha com `face` (graus), como a fera.
 */
export class Critter implements Entity {
  readonly id: string;
  private readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly neck = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly jaw = new THREE.Group();
  private readonly wingL = new THREE.Group();
  private readonly wingR = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly spans: Span[] = [];
  private readonly goose: boolean;

  constructor(private readonly def: CritterDef, private readonly ctx: BuildCtx) {
    this.id = def.id;
    const m = ctx.mats;
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material) => new THREE.Mesh(geo, mat);
    const eyesAt = (g: THREE.Group, s: number, y: number, z: number, x: number, brow = 0.3) => {
      g.add(mesh(merge([box(0.09 * s, 0.1 * s, 0.03, -x, y, z), box(0.09 * s, 0.1 * s, 0.03, x, y, z)]), m.basic({ color: '#f2efe6' })));
      g.add(mesh(merge([box(0.045 * s, 0.055 * s, 0.03, -x * 0.9, y - 0.01 * s, z + 0.012), box(0.045 * s, 0.055 * s, 0.03, x * 0.9, y - 0.01 * s, z + 0.012)]), m.basic({ color: '#111111' })));
      g.add(mesh(merge([box(0.12 * s, 0.025 * s, 0.03, -x, y + 0.075 * s, z).rotateZ(brow), box(0.12 * s, 0.025 * s, 0.03, x, y + 0.075 * s, z).rotateZ(-brow)]), m.lambert({ color: '#1a1410' })));
    };
    this.goose = def.species === 'ganso';
    if (this.goose) {
      const white = m.lambert({ map: tex.hood(def.color ?? '#ecebe4') });
      const orange = m.lambert({ color: '#e8862a' });
      const grey = m.lambert({ color: '#b9b6ac' });
      // Corpo (gota) na altura do quadril, rabo pontudo.
      this.body.position.set(0, 0.48, 0);
      this.body.add(mesh(merge([box(0.46, 0.4, 0.72, 0, 0, 0), box(0.36, 0.3, 0.25, 0, 0.04, -0.42), box(0.4, 0.34, 0.2, 0, 0.02, 0.38)]), white));
      this.tail.position.set(0, 0.08, -0.55);
      this.tail.add(mesh(box(0.22, 0.12, 0.18, 0, 0.04, -0.06).rotateX(-0.4), white));
      this.body.add(this.tail);
      // Asas (abrem para os lados, pivô no ombro).
      for (const [w, sd] of [[this.wingL, -1], [this.wingR, 1]] as const) {
        w.position.set(0.23 * sd, 0.1, 0.12);
        w.add(mesh(merge([box(0.06, 0.26, 0.6, 0.02 * sd, 0, -0.2), box(0.05, 0.16, 0.3, 0.02 * sd, -0.05, -0.55)]), white));
        w.add(mesh(box(0.065, 0.08, 0.5, 0.02 * sd, -0.12, -0.25), grey));
        this.body.add(w);
      }
      // Pescoço (pivô na base) e cabeça com bico que abre.
      this.neck.position.set(0, 0.12, 0.38);
      this.neck.add(mesh(box(0.16, 0.6, 0.16, 0, 0.3, 0), white));
      this.head.position.set(0, 0.62, 0.02);
      const s = 1.05;
      this.head.add(mesh(box(0.22, 0.2, 0.28, 0, 0.02, 0.04), white));
      this.head.add(mesh(box(0.13, 0.06, 0.24, 0, 0.0, 0.28), orange));
      this.head.add(mesh(box(0.06, 0.05, 0.05, 0, 0.04, 0.17), m.lambert({ color: '#141210' }))); // "botão" do bico
      this.jaw.position.set(0, -0.03, 0.16);
      this.jaw.add(mesh(box(0.11, 0.04, 0.22, 0, -0.01, 0.11), orange));
      this.head.add(this.jaw);
      // Olhos na frente da cabeça (z = 0,18 + folga), acima do bico.
      eyesAt(this.head, s, 0.09, 0.195, 0.06, 0.45);
      this.neck.add(this.head);
      this.body.add(this.neck);
      // Pernas laranja e pés de pato.
      for (const [l, sd] of [[this.legL, -1], [this.legR, 1]] as const) {
        l.position.set(0.12 * sd, 0.32, 0.02);
        l.add(mesh(box(0.06, 0.32, 0.06, 0, -0.16, 0), orange));
        l.add(mesh(box(0.18, 0.03, 0.2, 0, -0.32, 0.07), orange));
        this.root.add(l);
      }
      this.root.add(this.body);
    } else {
      const fur = m.lambert({ map: tex.hood(def.color ?? '#b07a4a') });
      const light = m.lambert({ map: tex.hood('#d8b48a') });
      const glove = m.lambert({ color: '#c22a22' });
      // Corpo em pé (inclinado para a frente), pivô no quadril.
      this.body.position.set(0, 0.85, 0);
      this.body.rotation.x = 0.25;
      this.body.add(mesh(merge([box(0.55, 0.85, 0.5, 0, 0.35, 0), box(0.4, 0.5, 0.35, 0, 0.85, 0.02)]), fur));
      this.body.add(mesh(box(0.38, 0.6, 0.06, 0, 0.35, 0.26), light)); // barriga
      // Cabeça: comprida, orelhas grandes.
      this.head.position.set(0, 1.15, 0.05);
      const s = 1.3;
      this.head.add(mesh(merge([box(0.3, 0.3, 0.32, 0, 0.1, 0), box(0.2, 0.18, 0.3, 0, 0.03, 0.26)]), fur));
      this.head.add(mesh(box(0.1, 0.07, 0.05, 0, 0.08, 0.42), m.lambert({ color: '#1a1410' })));
      this.head.add(mesh(merge([box(0.1, 0.32, 0.05, -0.12, 0.4, -0.04).rotateZ(0.15), box(0.1, 0.32, 0.05, 0.12, 0.4, -0.04).rotateZ(-0.15)]), fur));
      this.jaw.position.set(0, -0.04, 0.2);
      this.jaw.add(mesh(box(0.16, 0.05, 0.22, 0, -0.02, 0.06), light));
      this.head.add(this.jaw);
      eyesAt(this.head, s, 0.17, 0.17, 0.08, 0.35);
      this.body.add(this.head);
      // Bracinhos (pivô no ombro) com luvas de boxe opcionais.
      for (const [a, sd] of [[this.armL, -1], [this.armR, 1]] as const) {
        a.position.set(0.26 * sd, 0.85, 0.12);
        a.add(mesh(box(0.12, 0.42, 0.12, 0, -0.2, 0), fur));
        a.add(mesh(def.gloves ? box(0.2, 0.2, 0.22, 0, -0.44, 0.03) : box(0.1, 0.1, 0.1, 0, -0.44, 0), def.gloves ? glove : fur));
        this.body.add(a);
      }
      // Pernas: coxa grande, canela e pé comprido.
      for (const [l, sd] of [[this.legL, -1], [this.legR, 1]] as const) {
        l.position.set(0.22 * sd, 0.85, 0);
        l.add(mesh(box(0.28, 0.5, 0.48, 0, -0.2, 0.08), fur));
        l.add(mesh(box(0.14, 0.42, 0.14, 0, -0.55, -0.12).rotateX(0.5), fur));
        l.add(mesh(box(0.16, 0.08, 0.6, 0, -0.81, 0.12), fur));
        this.root.add(l);
      }
      // Rabo grosso até o chão (apoio).
      this.tail.position.set(0, 0.6, -0.2);
      this.tail.add(mesh(merge([box(0.24, 0.24, 0.6, 0, -0.1, -0.3), box(0.16, 0.16, 0.6, 0, -0.38, -0.82)]).rotateX(0.3), fur));
      this.root.add(this.tail);
      this.root.add(this.body);
    }
    this.root.scale.setScalar(def.scale);
    ctx.scene.add(this.root);

    let x = def.pos[0], z = def.pos[2];
    let yaw = def.facing * DEG;
    let prev = 'idle';
    for (const b of ctx.tl.beats) {
      const a = CritterAction.parse(b.actions[def.id] ?? {});
      const [dx, dz] = a.launch?.to ?? a.move ?? [0, 0];
      const d = Math.hypot(dx, dz);
      const yaw1 = a.face !== undefined ? a.face * DEG : d > 0.01 ? Math.atan2(dx, dz) : yaw;
      const pose = a.pose ?? (d / b.duration > 2.5 ? 'run' : d > 0.01 ? 'walk' : 'idle');
      this.spans.push({ start: b.start, end: b.start + b.duration, x0: x, z0: z, dx, dz, yaw0: yaw, yaw1: a.launch ? yaw : yaw1, pose: a.launch ? a.pose ?? 'hiss' : pose, prevPose: prev, hidden: a.hidden, launch: a.launch });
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
    const lu = sp.launch ? Math.min(1, Math.max(0, (t - sp.start - sp.launch.at) / sp.launch.time)) : 0;
    const u = sp.launch ? lu : Math.min(1, Math.max(0, (t - sp.start) / Math.max(0.01, sp.end - sp.start)));
    const x = sp.x0 + sp.dx * u, z = sp.z0 + sp.dz * u;
    let dy = sp.yaw1 - sp.yaw0;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    const yaw = sp.yaw0 + dy * Math.min(1, (t - sp.start) / 0.4);
    const tau = t - sp.start;
    const k = Math.min(1, tau / 0.3);
    const w = (n: string) => (sp.pose === n ? (sp.prevPose === n ? 1 : k) : sp.prevPose === n ? 1 - k : 0);
    const moving = !sp.launch && (sp.pose === 'walk' || sp.pose === 'run');
    const dist = Math.hypot(sp.dx, sp.dz) * u;
    const dn = w('down');
    let y = this.ctx.heightAt(x, z) + this.def.pos[1]; // pos[1]: altura extra (ex.: tablado do ringue)
    this.root.rotation.set(0, yaw, 0, 'YXZ');
    if (sp.launch) y += 4 * sp.launch.height * lu * (1 - lu);

    if (this.goose) {
      const run = w('run'), hiss = w('hiss'), peck = w('peck'), fly = w('fly');
      const step = dist / 0.28;
      const waddle = moving ? Math.sin(step * Math.PI) : 0;
      // Voo curto: sobe e desce batendo asa.
      const hop = fly * Math.abs(Math.sin(tau * 2.2)) * 1.4;
      y += hop + (moving ? Math.abs(waddle) * 0.04 : 0);
      this.root.rotation.z = waddle * 0.12 + dn * Math.PI / 2;
      this.root.position.set(x, y + dn * 0.2 * this.def.scale, z);
      this.legL.rotation.x = moving ? Math.sin(step * Math.PI) * 0.6 : 0;
      this.legR.rotation.x = moving ? -Math.sin(step * Math.PI) * 0.6 : 0;
      const flap = (run + fly) * Math.sin(t * 22) * 0.9 + hiss * (1.1 + Math.sin(t * 6) * 0.1);
      this.wingL.rotation.z = -Math.max(0, flap) - 0.05;
      this.wingR.rotation.z = Math.max(0, flap) + 0.05;
      // Pescoço: ereto (idle), esticado para a frente e baixo (hiss), dando botes (peck).
      const pc = (tau % 0.55) / 0.55;
      const dart = peck * (pc < 0.25 ? pc / 0.25 : 1 - (pc - 0.25) / 0.75);
      this.neck.rotation.x = hiss * 1.2 + run * 0.5 + peck * (0.6 + dart * 0.9) + Math.sin(t * 1.5) * 0.05 * w('idle') + dn * 0.8;
      this.head.rotation.x = -(hiss * 1.0 + run * 0.4 + peck * (0.5 + dart * 0.6));
      this.head.rotation.y = Math.sin(t * 0.8) * 0.4 * w('idle');
      this.jaw.rotation.x = hiss * (0.5 + 0.1 * Math.sin(t * 30)) + dart * 0.6 + fly * 0.4;
      this.body.rotation.x = run * 0.15 + hiss * 0.2;
    } else {
      const box_ = w('box'), kick = w('kick'), flex = w('flex');
      // Pulos: um ciclo a cada ~1,6 m (andando) ou 2,4 m (correndo).
      const L = sp.pose === 'run' ? 2.4 : 1.6;
      const hc = moving ? (dist / L) % 1 : 0;
      const air = moving ? Math.sin(hc * Math.PI) : 0;
      // Chute: apoia no rabo, sobe e solta as duas pernas para a frente.
      const kc = (tau % 1.2) / 1.2;
      const kk = kick * (kc < 0.3 ? kc / 0.3 : kc < 0.5 ? 1 : 1 - (kc - 0.5) / 0.5);
      y += air * 0.55 + kk * 0.35;
      this.root.position.set(x, y + dn * 0.25, z);
      this.root.rotation.z = dn * Math.PI / 2;
      this.body.rotation.x = 0.25 + air * 0.25 - kk * 0.45 - flex * 0.2 + box_ * 0.1;
      this.legL.rotation.x = this.legR.rotation.x = -air * 0.6 - kk * 1.3;
      this.tail.rotation.x = air * 0.3 - kk * 0.2;
      // Braços: jabs alternados (box), erguidos (flex), soltos (idle).
      const jc = (tau % 0.6) / 0.6;
      const jabL = box_ * (jc < 0.5 ? Math.sin((jc / 0.5) * Math.PI) : 0);
      const jabR = box_ * (jc >= 0.5 ? Math.sin(((jc - 0.5) / 0.5) * Math.PI) : 0);
      this.armL.rotation.set(-0.9 * box_ - 0.8 * jabL - 2.6 * flex + 0.3 * kk, 0, -0.5 * flex);
      this.armR.rotation.set(-0.9 * box_ - 0.8 * jabR - 2.6 * flex + 0.3 * kk, 0, 0.5 * flex);
      this.head.rotation.set(-0.25 + box_ * 0.15 + Math.sin(t * 0.7) * 0.05, Math.sin(t * 0.6) * 0.3 * w('idle'), 0);
      this.jaw.rotation.x = flex * 0.35 + kk * 0.3;
    }
    if (sp.launch && lu < 1) this.root.rotation.x = sp.launch.spin * Math.PI * 2 * lu;
  }

  /** Âncoras do bicho: "" (corpo) e "head" (cabeça, para closes). */
  anchor(name: string): THREE.Vector3 | undefined {
    this.root.updateMatrixWorld(true);
    if (name === 'head') return this.head.getWorldPosition(new THREE.Vector3());
    if (name === '' || name === 'center') return this.body.getWorldPosition(new THREE.Vector3());
    return undefined;
  }
}
