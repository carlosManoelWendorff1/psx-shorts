import * as THREE from 'three';
import { evalPose, type AnimCtx } from './poses';
import { blend, solve, type Params, type Solved } from './skeleton';

/** Uma transição entre duas poses: `from` → `to` com mistura `k` (0..1). */
export interface PoseMix {
  from: string;
  to: string;
  k: number;
  /** Segundos desde que `from` começou (para clipes que estavam tocando). */
  tauFrom: number;
}

/** Avalia e resolve a mistura de duas poses num instante. `edit` ajusta a pose final (ex.: mão com tocha). */
export function solveMix(mix: PoseMix, c: AnimCtx, out: Solved, edit?: (p: Params) => void): Solved {
  const k = mix.k * mix.k * (3 - 2 * mix.k);
  let p: Params;
  if (k >= 1 || mix.from === mix.to) p = evalPose(mix.to, c);
  else {
    const a = evalPose(mix.from, { ...c, tau: mix.tauFrom });
    p = k <= 0 ? a : blend(a, evalPose(mix.to, c), k);
  }
  edit?.(p);
  return solve(p, out);
}

const _e = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * Inclinação do terreno sob alguém que olha para `yaw`: [arfagem, rolagem] para o corpo deitado
 * acompanhar o chão (subida à frente → cabeça mais alta).
 */
export function terrainTilt(heightAt: (x: number, z: number) => number, x: number, z: number, yaw: number, reach = 0.9): [number, number] {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const dF = heightAt(x + fx * reach, z + fz * reach) - heightAt(x - fx * reach, z - fz * reach);
  const dR = heightAt(x + rx * reach, z + rz * reach) - heightAt(x - rx * reach, z - rz * reach);
  return [-Math.atan2(dF, 2 * reach), Math.atan2(dR, 2 * reach)];
}

/** Matriz do mundo de uma pessoa: posição, direção, inclinação do terreno (se deitada) e porte. */
export function personMatrix(out: THREE.Matrix4, pos: THREE.Vector3, yaw: number, tilt: [number, number], lie: number, scale: THREE.Vector3): THREE.Matrix4 {
  _e.set(tilt[0] * lie, yaw, tilt[1] * lie, 'YXZ');
  return out.compose(pos, _q.setFromEuler(_e), scale);
}
const _q = new THREE.Quaternion();
