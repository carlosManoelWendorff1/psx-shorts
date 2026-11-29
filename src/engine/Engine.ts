import * as THREE from 'three';
import type { Episode, Target } from '../episodes/schema';
import { createEntity } from './entities';
import type { BuildCtx, Entity, Frame } from './entities/types';
import { Hud, type Vars } from './Hud';
import { PsxMaterials } from './psx/materials';
import { PsxPost } from './psx/post';
import { easings, lerp, Timeline } from './timeline';
import { World } from './World';
import { Ash } from './Ash';
import { Env } from './env/Env';

/**
 * O motor: monta a cena a partir do episódio e desenha qualquer instante `t`.
 * `renderAt(t)` é determinístico — o player usa em tempo real, o exportador quadro a quadro.
 */
export class Engine {
  readonly tl: Timeline;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly post: PsxPost;
  private readonly world: World;
  private readonly entities = new Map<string, Entity>();
  private readonly hud: Hud;
  private readonly ash: Ash;
  private readonly env: Env;
  private readonly g: CanvasRenderingContext2D;
  private readonly look0 = new THREE.Vector3();
  private readonly look1 = new THREE.Vector3();
  private readonly pos0 = new THREE.Vector3();
  private readonly pos1 = new THREE.Vector3();

  /** Posição da câmera de uma chave: fixa (`pos`) ou orbitando o alvo (`orbit`). */
  private camPos(k: { pos?: Target; orbit?: { dist: number; yaw: number; height: number } }, look: THREE.Vector3, out: THREE.Vector3, f: Frame): THREE.Vector3 {
    if (k.orbit) {
      const a = (k.orbit.yaw * Math.PI) / 180;
      return out.set(look.x + Math.sin(a) * k.orbit.dist, look.y + k.orbit.height, look.z + Math.cos(a) * k.orbit.dist);
    }
    return this.resolve(k.pos!, f, out);
  }

  constructor(private readonly out: HTMLCanvasElement, readonly episode: Episode) {
    out.width = episode.width;
    out.height = episode.height;
    this.g = out.getContext('2d')!;
    this.tl = new Timeline(episode.beats);

    const lowH = episode.psx.height;
    const lowW = Math.round((lowH * episode.width) / episode.height);
    this.renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(episode.width, episode.height, false);

    const mats = new PsxMaterials(lowW, lowH, episode.psx.jitter);
    this.post = new PsxPost(lowW, lowH, episode.psx);
    this.camera = new THREE.PerspectiveCamera(50, episode.width / episode.height, 0.1, 800);
    this.world = new World(episode.world, mats, this.scene);

    const heightAt = (x: number, z: number) => this.world.heightAt(x, z);
    this.env = new Env(this.scene, mats, episode.world, this.tl, episode.entities, this.world.fx, heightAt);
    const ctx: BuildCtx = { scene: this.scene, mats, tl: this.tl, heightAt, terrain: this.world.terrain, env: this.env };
    for (const def of episode.entities) {
      if (this.entities.has(def.id)) throw new Error(`id de entidade repetido: ${def.id}`);
      this.entities.set(def.id, createEntity(def, ctx));
    }
    this.hud = new Hud(episode.hud, episode.width, episode.height);
    this.ash = new Ash(this.scene, mats);
  }

  get duration(): number {
    return this.tl.duration;
  }

  async ready(): Promise<void> {
    await document.fonts.load('64px "VT323"');
    await document.fonts.ready;
  }

  resolve(target: Target, f: Frame, outV = new THREE.Vector3()): THREE.Vector3 {
    if (Array.isArray(target)) return outV.set(target[0], target[1], target[2]);
    const [id, ...rest] = target.split('.');
    const anchor = rest.join('.');
    const v = this.entities.get(id)?.anchor?.(anchor, f);
    if (!v) throw new Error(`Âncora desconhecida no roteiro: "${target}"`);
    return outV.copy(v);
  }

  /** Depuração: posição de uma âncora no instante t (renderiza o quadro antes). */
  debugAnchor(target: string, t: number): [number, number, number] {
    this.renderAt(t);
    const f = { t, at: this.tl.at(t), tl: this.tl, night: 0, resolve: (x: Target) => this.resolve(x, f), shake: 0 } as Frame;
    const v = this.resolve(target, f);
    return [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
  }

  /**
   * Somente leitura, para o QA (`npm run qa`): cena, câmera, ponto para onde ela olha
   * e o quadro 3D sem HUD. Chame depois de `renderAt(t)`. Não altere nada do que voltar.
   */
  inspect(): { scene: THREE.Scene; camera: THREE.PerspectiveCamera; look: THREE.Vector3; canvas: HTMLCanvasElement } {
    return { scene: this.scene, camera: this.camera, look: this.look0.clone(), canvas: this.renderer.domElement };
  }

  renderAt(t: number): void {
    const at = this.tl.at(t);
    const f: Frame = {
      t,
      at,
      tl: this.tl,
      night: this.tl.env('night', t, 0),
      resolve: (target) => this.resolve(target, f),
      shake: 0,
    };

    this.world.update(f.night, this.tl.env('fog', t, 0), t);
    this.env.begin(t);
    for (const e of this.entities.values()) e.update(f);
    this.env.update(f, this.entities);
    this.updateCamera(f);
    this.world.syncHoles(t, this.camera.position);

    this.ash.update(t, this.camera.position, this.tl.env('ash', t, 0));
    this.post.render(this.renderer, this.scene, this.camera, t, this.tl.env('desat', t, 0), this.tl.env('nv', t, 0));
    this.g.drawImage(this.renderer.domElement, 0, 0, this.out.width, this.out.height);
    this.hud.draw(this.g, f, this.vars(f));
  }

  private updateCamera(f: Frame): void {
    const { beat, k } = f.at;
    const c = beat.camera;
    const to = c.to ?? c.from;
    const e = easings[c.ease](k);
    this.resolve(c.from.look, f, this.look0);
    this.resolve(to.look, f, this.look1);
    const p0 = this.camPos(c.from, this.look0, this.pos0, f);
    const p1 = this.camPos(to, this.look1, this.pos1, f);
    this.camera.position.lerpVectors(p0, p1, e);
    this.look0.lerp(this.look1, e);
    // Câmera na mão: balanço suave e determinístico.
    const sh = c.shake;
    const t = f.t;
    this.camera.position.x += Math.sin(t * 1.7) * sh + Math.sin(t * 13.1) * sh * 0.25;
    this.camera.position.y += Math.sin(t * 2.3 + 1) * sh * 0.6;
    // Tremor de impacto (explosões, tiros), vindo das entidades.
    const hit = Math.min(1.2, f.shake);
    if (hit > 0) {
      this.camera.position.x += (Math.sin(t * 71) + Math.sin(t * 43)) * 0.12 * hit;
      this.camera.position.y += Math.sin(t * 57) * 0.15 * hit;
    }
    this.camera.fov = lerp(c.from.fov, to.fov, e);
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.look0);
  }

  private vars(f: Frame): Vars {
    let objective = '';
    for (let i = f.at.beat.index; i >= 0; i--) {
      const o = this.tl.beats[i].objective;
      if (o !== undefined) { objective = o; break; }
    }
    const v: Vars = { label: f.at.beat.label ?? '', caption: f.at.beat.caption, t: f.t, objective };
    for (const b of this.tl.beats) for (const name of Object.keys(b.stats)) v[name] ??= this.tl.stat(name, f.t) ?? 0;
    for (const [id, e] of this.entities) for (const [k, val] of Object.entries(e.vars?.(f) ?? {})) v[`${id}.${k}`] = val;
    return v;
  }
}
