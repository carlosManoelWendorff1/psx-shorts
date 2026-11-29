import * as THREE from 'three';
import type { Episode, Target } from '../episodes/schema';
import { createEntity } from './entities';
import type { BuildCtx, Entity, Frame } from './entities/types';
import { Hud, type Vars } from './Hud';
import { PsxMaterials } from './psx/materials';
import { PsxPost } from './psx/post';
import { Timeline } from './timeline';
import { World } from './World';
import { Ash } from './Ash';
import { Env } from './env/Env';
import { CameraDirector } from './camera/director';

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
  private readonly director: CameraDirector;
  /** Luar da "noite de cinema": piso de luz azulada para a noite não virar breu. */
  private readonly moon = new THREE.HemisphereLight('#8ea6e0', '#2a3040', 0);
  private readonly moonFog = new THREE.Color('#0e1828');
  private exposure = 1;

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
    const ctx: BuildCtx = { scene: this.scene, mats, tl: this.tl, heightAt, terrain: this.world.terrain, env: this.env, entities: episode.entities };
    for (const def of episode.entities) {
      if (this.entities.has(def.id)) throw new Error(`id de entidade repetido: ${def.id}`);
      this.entities.set(def.id, createEntity(def, ctx));
    }
    this.hud = new Hud(episode);
    this.ash = new Ash(this.scene, mats);
    this.scene.add(this.moon);
    this.director = new CameraDirector(this.scene, {
      resolve: (target, f, out) => this.resolve(target, f, out),
      kindOf: (id) => episode.entities.find((e) => e.id === id)?.kind,
      heightAt: (x, z) => this.world.heightAt(x, z),
      poseAt: (t) => this.poseEntities(t),
      aspect: episode.width / episode.height,
    });
  }

  private frameAt(t: number): Frame {
    const f: Frame = { t, at: this.tl.at(t), tl: this.tl, night: this.tl.env('night', t, 0), resolve: (target) => this.resolve(target, f), shake: 0 };
    return f;
  }

  /** Posiciona as entidades no instante t (só o necessário para a câmera medir obstáculos). */
  private poseEntities(t: number): Frame {
    const f = this.frameAt(t);
    for (const e of this.entities.values()) e.update(f);
    for (const e of this.entities.values()) e.lateUpdate?.(f);
    return f;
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
    const f = this.frameAt(t);
    const v = this.resolve(target, f);
    return [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
  }

  /**
   * Somente leitura, para o QA (`npm run qa`): cena, câmera, ponto para onde ela olha
   * e o quadro 3D sem HUD. Chame depois de `renderAt(t)`. Não altere nada do que voltar.
   */
  inspect(): { scene: THREE.Scene; camera: THREE.PerspectiveCamera; look: THREE.Vector3; canvas: HTMLCanvasElement } {
    return { scene: this.scene, camera: this.camera, look: this.lastLook.clone(), canvas: this.renderer.domElement };
  }

  /** Depuração: posição, alvo, fov e plano de corte da câmera no instante t. */
  debugCamera(t: number): { pos: number[]; dir: number[]; fov: number; near: number; hits: number[] } {
    this.renderAt(t);
    const r = (v: THREE.Vector3) => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    // Obstáculos no eixo da lente, até 30 m (distâncias a partir da câmera).
    this.director.occluders.collect();
    const far = this.camera.position.clone().addScaledVector(dir, 30);
    const hits = this.director.occluders.allHits(this.camera.position, far).slice(0, 6).map((h) => +h.toFixed(2));
    return { pos: r(this.camera.position), dir: r(dir), fov: +this.camera.fov.toFixed(1), near: +this.camera.near.toFixed(2), hits };
  }

  renderAt(t: number): void {
    const f = this.frameAt(t);
    // Antes de tudo: o diretor mede os obstáculos do plano (uma vez por beat; mexe nas entidades).
    this.director.prepare(f.at.beat);

    this.world.update(f.night, this.tl.env('fog', t, 0), t);
    this.env.begin(t);
    const nv = this.tl.env('nv', t, 0);
    this.cinemaNight(f.night, nv, this.tl.env('moon', t, 1));
    for (const e of this.entities.values()) e.update(f);
    for (const e of this.entities.values()) e.lateUpdate?.(f);
    this.env.update(f, this.entities);
    this.updateCamera(f);
    this.world.syncHoles(t, this.camera.position);

    // Exposição: compensação automática da noite (sem visão noturna) × ambiente × plano.
    const auto = 1 + 0.55 * f.night * (1 - nv);
    const exposure = auto * this.tl.env('exposure', t, 1) * this.exposure;
    this.ash.update(t, this.camera.position, this.tl.env('ash', t, 0));
    this.post.render(this.renderer, this.scene, this.camera, t, this.tl.env('desat', t, 0), nv, exposure);
    this.g.drawImage(this.renderer.domElement, 0, 0, this.out.width, this.out.height);
    this.hud.draw(this.g, f, this.vars(f));
  }

  /**
   * "Noite de cinema": luar azulado mínimo + névoa azul-escura (em vez de preta) e um pouco mais longe,
   * para a noite continuar legível sem visão noturna. Some com a visão noturna (que já clareia).
   */
  private cinemaNight(night: number, nv: number, moon: number): void {
    const k = night * (1 - nv) * moon;
    this.moon.intensity = 0.85 * k;
    const fog = this.scene.fog as THREE.Fog | null;
    if (fog && k > 0) {
      fog.color.lerp(this.moonFog, 0.8 * k);
      (this.scene.background as THREE.Color).copy(fog.color);
      fog.near *= 1 + 0.6 * k;
      fog.far *= 1 + 0.6 * k;
    }
  }

  /** Ponto para onde a câmera olhou no último quadro (lido pelo QA). */
  private readonly lastLook = new THREE.Vector3();

  private updateCamera(f: Frame): void {
    const c = f.at.beat.camera;
    const s = this.director.frame(f);
    this.camera.position.copy(s.pos);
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
    this.camera.fov = s.fov;
    this.camera.near = s.near;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(s.look);
    this.lastLook.copy(s.look);
    this.exposure = s.exposure;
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
