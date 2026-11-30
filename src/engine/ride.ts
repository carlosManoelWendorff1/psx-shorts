import type * as THREE from 'three';
import type { Frame } from './entities/types';

/** Lugar de quem está embarcado: o assento i de um bote, para onde o bote aponta e para onde fica o meio dele. */
export interface Seat {
  x: number;
  y: number;
  z: number;
  /** Guinada da proa (0 = +z): remadores e passageiros olhando para a frente. */
  heading: number;
  /** Guinada de quem senta na borda olhando para o meio do bote. */
  inward: number;
}

/**
 * Resolve o assento `i` do bote `boat` (âncoras `boat.seatN`, `boat.bow`, `boat.stern`) no instante do quadro.
 * Usado por exércitos (remadores) e esquadrões (passageiros). Sem esse assento, devolve null.
 */
export function seatOf(f: Frame, boat: string, i: number): Seat | null {
  const seat: THREE.Vector3 = f.resolve(`${boat}.seat${i}`).clone();
  if (!Number.isFinite(seat.x)) return null;
  const bow = f.resolve(`${boat}.bow`).clone(), stern = f.resolve(`${boat}.stern`).clone();
  const hx = bow.x - stern.x, hz = bow.z - stern.z, hl = Math.hypot(hx, hz) || 1;
  const ux = hx / hl, uz = hz / hl;
  const along = (seat.x - stern.x) * ux + (seat.z - stern.z) * uz;
  const cx = stern.x + ux * along, cz = stern.z + uz * along;
  return { x: seat.x, y: seat.y, z: seat.z, heading: Math.atan2(hx, hz), inward: Math.atan2(cx - seat.x, cz - seat.z) };
}
