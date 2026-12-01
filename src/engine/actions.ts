import { z } from 'zod';
import { Range, Target } from '../episodes/schema';
import { hash1 } from './rng';
import type { Timeline } from './timeline';

/**
 * Ordens que cada tipo de entidade aceita em `beat.actions[id]`, e as agendas derivadas delas.
 * Este arquivo é puro (sem Three.js): o vídeo e o gerador de áudio usam as MESMAS agendas,
 * então o som de cada tiro/flecha/explosão cai exatamente no quadro certo.
 */


/**
 * Ordens de COMBATE (tiro mirado), aceitas por esquadrões e exércitos atiradores.
 * Com elas, cada disparo vira um evento com alvo (ver `engine/combat.ts`): a arma mira, a bala sai do cano
 * e o alvo cai com 1 tiro (às vezes 2–3). Sem elas, `firing`/`rate`/`spread` continuam como rajada antiga.
 */
const CombatFields = {
  /** Abate soldados deste exército um a um (o mais perto primeiro). Implica `firing`. */
  engage: z.string().optional(),
  /** Total de disparos do grupo neste beat (padrão: até acabar o beat ou as `kills`). */
  shots: z.number().int().nonnegative().optional(),
  /** Segundos entre disparos de cada atirador (padrão: fuzil 1,1 s; arcabuz 60 s — e nunca antes de recarregar). */
  cadence: z.number().positive().optional(),
  /** Com `engage`: quantos derrubar neste beat (padrão: sem limite). Com alvo `x.uN`: sempre 1. */
  kills: z.number().int().nonnegative().optional(),
  /** Quem atira (índices dos membros/soldados). Padrão: todos (exército: até 12; senão a 1ª fileira). */
  shooters: z.array(z.number().int().nonnegative()).optional(),
  /** Segundos desde o início do beat até o primeiro disparo (tempo de mirar). Padrão 0,6. */
  delay: z.number().nonnegative().optional(),
};

/** O beat usa tiro mirado (agenda de combate) em vez da rajada antiga? */
export function isCombatOrder(a: { engage?: string; shots?: number; target?: unknown; firing?: boolean }): boolean {
  if (a.engage) return true;
  if (!a.firing) return false;
  if (a.shots !== undefined) return true;
  return typeof a.target === 'string' && /^[^.]+\.u\d+(\.(head|eyes|weapon))?$/.test(a.target);
}

export const ArmyAction = z.object({
  /** m/s. Positivo avança (+z), negativo recua. */
  speed: z.number().default(0),
  /** Soldados que caem por segundo. */
  killsPerSec: z.number().default(0),
  /** Exatamente N soldados caem durante este beat (na segunda metade). */
  kill: z.number().int().optional(),
  /** Força tochas acesas/apagadas. Padrão: acesas à noite. */
  torches: z.boolean().optional(),
  /**
   * Linha em z que ninguém atravessa andando: quem chega para e se amontoa atrás dela, cada um a uma distância
   * diferente (ex.: a multidão para na frente do urso). Vale para o sentido da marcha neste beat.
   */
  stopAt: z.number().optional(),
  /**
   * Arremesso: algo forte em `from` [x, z] (a patada do urso) joga longe, `rate` por segundo, o vivo mais perto
   * dentro de `reach` metros. Voam girando, caem de costas e ficam no chão (nocaute, sem sangue).
   */
  fling: z
    .object({
      from: z.tuple([z.number(), z.number()]),
      rate: z.number().default(3),
      reach: z.number().default(4),
      /** Multiplica a velocidade do voo. */
      power: z.number().default(1),
    })
    .optional(),
  /** Esconde o exército inteiro neste beat (ex.: ainda não desembarcou). */
  hidden: z.boolean().default(false),
  /**
   * Pose dos soldados articulados (portugueses): idle, lookAround, patrol, march, aim, reload, startled,
   * crouch, crouchAim, signal... Sem isso: `march`/`run` quando anda, `idle` parado. Mortes são automáticas.
   */
  pose: z.string().optional(),
  /** Embarcados: o soldado i senta no assento i do bote (`ride: 'bote1'`), de costas para a proa, e anda com ele. Pose padrão: `row`. */
  ride: z.string().optional(),
  /** Segundos de desencontro entre soldados ao começar a pose (ex.: recargas não sincronizadas). Padrão 1.2. */
  stagger: z.number().optional(),
  /** Atirar (portugueses com arcabuz): `{ firing: true, target: 'selva.m1' }` — clarão, fumaça e a recarga lenta. */
  firing: z.boolean().default(false),
  target: Target.optional(),
  ...CombatFields,
  /** Chuva de flechas (arqueiros). */
  volley: z
    .object({
      target: Target,
      /** Segundos entre ondas. */
      period: z.number().default(2.2),
      arrows: z.number().int().default(70),
      spread: z.number().default(9),
    })
    .optional(),
});
export type ArmyAction = z.infer<typeof ArmyAction>;

export const ArenaAction = z.object({
  /** Plateia agitada 0..1 (pula e mexe). */
  cheer: z.number().default(0.3),
  /** Ringue: luz de cima 0..1. */
  lights: z.number().default(1),
});
export type ArenaAction = z.infer<typeof ArenaAction>;

export const FlockAction = z.object({
  /** Correm até [x, z] e cercam (cada um num raio próprio), olhando para lá. */
  to: z.tuple([z.number(), z.number()]).optional(),
  /** m/s da corrida. */
  speed: z.number().default(4),
  /** Parados, olhando para [x, z]. */
  look: z.tuple([z.number(), z.number()]).optional(),
  /** Pescoço esticado e asas abertas (ameaça). */
  hiss: z.boolean().default(false),
  /** Tapa/chute: o mais perto de `from` dentro de `reach` voa para o alto e não volta, `rate` por segundo. */
  fling: z.object({ from: z.tuple([z.number(), z.number()]), rate: z.number().default(2), reach: z.number().default(3) }).optional(),
  /** Soterrar: pulam um a um em cima do último `to`, formando um monte, `rate` por segundo. */
  pile: z.object({ rate: z.number().default(8) }).optional(),
  hidden: z.boolean().default(false),
});
export type FlockAction = z.infer<typeof FlockAction>;

export const CritterAction = z.object({
  /**
   * Arremesso (ragdoll de desenho): no começo do beat sai voando em parábola até `to` [dx, dz] (relativo, acumula como
   * `move`), com pico `height` metros, girando `spin` voltas, em `time` segundos. Combine com `pose` ('startled' no ar)
   * e, no beat seguinte, uma pose caída.
   */
  launch: z
    .object({ to: z.tuple([z.number(), z.number()]), height: z.number().default(3), spin: z.number().default(1.5), time: z.number().default(1.2), /** Segundos depois do começo do beat (ex.: a hora do tapa). */ at: z.number().default(0) })
    .optional(),

  /**
   * Ganso: idle, walk, run, hiss (ameaça), peck (bicadas), fly (pulo batendo asas), down.
   * Canguru: idle, walk, run (pulando), box (jabs), kick (chute com as duas pernas), flex, down.
   */
  pose: z.enum(['idle', 'walk', 'run', 'hiss', 'peck', 'fly', 'box', 'kick', 'flex', 'down']).optional(),
  /** Deslocamento [dx, dz] em metros durante o beat. Acumula entre beats. */
  move: z.tuple([z.number(), z.number()]).optional(),
  /** Para onde olha (graus; 0 = +z, 90 = +x). */
  face: z.number().optional(),
  hidden: z.boolean().default(false),
});
export type CritterAction = z.infer<typeof CritterAction>;

export const BearAction = z.object({
  /**
   * idle (respira), walk, run, roar (de pé, rugindo), swipe (patadas em ciclo), sit (sentado), growl (abaixado, rosnando),
   * bite (botes em ciclo, mordendo), howl (sentado, uivando), down (caído de lado, nocaute).
   * Sem isso: walk/run se anda, idle parado.
   */
  pose: z.enum(['idle', 'walk', 'run', 'roar', 'swipe', 'sit', 'growl', 'bite', 'howl', 'down']).optional(),
  /** Deslocamento [dx, dz] em metros durante o beat. Acumula entre beats. */
  move: z.tuple([z.number(), z.number()]).optional(),
  /** Para onde olha (graus; 0 = +z, 90 = +x). Sem isso: direção do movimento, ou a anterior. */
  face: z.number().optional(),
  hidden: z.boolean().default(false),
});
export type BearAction = z.infer<typeof BearAction>;

export const SquadAction = z.object({
  /** Embarcados: o membro i vai no assento i do bote (`ride: 'preto'`), olhando para a proa. */
  ride: z.string().optional(),
  firing: z.boolean().default(false),
  /** Para onde atirar. Ex.: "army.front". */
  target: Target.optional(),
  /** Espalhamento dos tiros, em metros. */
  spread: z.number().default(18),
  /** Tiros por segundo (soma do grupo) — usado no áudio. */
  rate: z.number().default(11),
  /** Ataque silencioso: sem traçantes nem clarão (armas com supressor). */
  silent: z.boolean().default(false),
  /** Esconde/mostra o grupo (padrão: `defaultHidden` da entidade). */
  hidden: z.boolean().optional(),
  /** Metros andados para a frente durante o beat (ex.: [0, 8] = avança 8 m). */
  advance: Range.default(0),
  /**
   * Pose de todos: idle, lookAround, walk, patrol, run, crouch, aim, crouchAim, prone, proneAim, crawl,
   * binoculars, proneBinoculars, dig, sit, signal, signalStop, signalAdvance, signalDown,
   * reload, startled, deathBack, deathKnees, deathSide (lista em engine/anim/poses.ts).
   * Sem isso, mantém a do beat anterior. Clipes (recarga, susto, mortes) começam quando a pose começa.
   */
  pose: z.string().optional(),
  /**
   * Arremesso (ragdoll de desenho): no começo do beat sai voando em parábola até `to` [dx, dz] (relativo, acumula como
   * `move`), com pico `height` metros, girando `spin` voltas, em `time` segundos. Combine com `pose` ('startled' no ar)
   * e, no beat seguinte, uma pose caída.
   */
  launch: z
    .object({ to: z.tuple([z.number(), z.number()]), height: z.number().default(3), spin: z.number().default(1.5), time: z.number().default(1.2), /** Segundos depois do começo do beat (ex.: a hora do tapa). */ at: z.number().default(0) })
    .optional(),
  /** Pose por membro (na ordem de `members`); sobrepõe `pose`. */
  poses: z.array(z.string()).optional(),
  /** Deslocamento do grupo [dx, dz] em metros durante o beat. Acumula entre beats. */
  move: z.tuple([z.number(), z.number()]).optional(),
  /** Para onde olham (graus; 0 = +z, 90 = +x). Sem isso: direção do movimento, ou a anterior. */
  face: z.number().optional(),
  faces: z.array(z.number()).optional(),
  ...CombatFields,
});

export const CircleAction = z.object({
  /** Brilho 0..1 (0 = apagado). */
  glow: Range.default(0),
  /** Coluna de luz subindo do círculo, 0..1. */
  pillar: Range.default(0),
});

export const CrowdAction = z.object({
  /** Fogem deste ponto [x, z]. */
  flee: z.tuple([z.number(), z.number()]).optional(),
  /** Pessoas puxadas para `to` por segundo. */
  abduct: z.object({ to: z.tuple([z.number(), z.number(), z.number()]), rate: z.number().default(6), max: z.number().int().default(1e9) }).optional(),
});
export type SquadAction = z.infer<typeof SquadAction>;

export const VehicleAction = z.object({
  headlights: z.boolean().default(false),
  /** Metralhadora/canhão do veículo atirando. */
  firing: z.boolean().default(false),
  target: Target.optional(),
  /** Metros atrás da posição final (chegando): [30, 0] = entra em cena andando 30 m. */
  offset: Range.default(0),
});

export const PortalAction = z.object({
  /** 0 = fechado, 1 = aberto. */
  open: Range.default(1),
  /** Instabilidade: tremula e pisca (0..1). */
  unstable: Range.default(0),
});

export const ImpactsAction = z.object({
  target: Target,
  /** Explosões por segundo. */
  rate: z.number().default(1),
  spread: z.number().default(10),
});

export const TacticsAction = z.object({
  /** Nomes dos desenhos visíveis neste beat. */
  show: z.array(z.string()).default([]),
});

export function parseAction<S extends z.ZodTypeAny>(schema: S, tl: Timeline, id: string, beatIndex: number): z.infer<S> {
  return schema.parse(tl.beats[beatIndex].actions[id] ?? {});
}

// ---------- agendas ----------

export interface Event {
  t: number;
  /** Semente estável do evento (posição, variação...). */
  seed: number;
  beat: number;
}

/** Momentos das explosões de uma entidade `impacts`. */
export function impactTimes(tl: Timeline, id: string): Event[] {
  const out: Event[] = [];
  for (const b of tl.beats) {
    if (!b.actions[id]) continue;
    const a = ImpactsAction.parse(b.actions[id]);
    const n = Math.floor(b.duration * a.rate);
    for (let i = 0; i < n; i++) {
      const seed = b.index * 1000 + i;
      out.push({ t: b.start + (i + 0.2 + hash1(seed) * 0.6) / a.rate, seed, beat: b.index });
    }
  }
  return out;
}

/** Momentos de disparo das ondas de flechas de um exército. */
export function volleyTimes(tl: Timeline, id: string): Event[] {
  const out: Event[] = [];
  for (const b of tl.beats) {
    if (!b.actions[id]) continue;
    const a = ArmyAction.parse(b.actions[id]);
    if (!a.volley) continue;
    for (let t = b.start + 0.3, i = 0; t < b.end; t += a.volley.period, i++) out.push({ t, seed: b.index * 1000 + i, beat: b.index });
  }
  return out;
}

/** Disparos individuais (para o áudio) de um esquadrão ou veículo. */
export function shotTimes(tl: Timeline, id: string, schema: typeof SquadAction | typeof VehicleAction = SquadAction): Event[] {
  const out: Event[] = [];
  for (const b of tl.beats) {
    if (!b.actions[id]) continue;
    const a = schema.parse(b.actions[id]) as { firing: boolean; rate?: number; engage?: string; shots?: number; target?: unknown };
    if (!a.firing) continue;
    // Tiro mirado: os disparos saem da agenda de combate (engine/combat.ts), não daqui.
    if (isCombatOrder(a)) continue;
    const rate = a.rate ?? 3;
    let t = b.start + 0.05;
    let i = 0;
    while (t < b.end) {
      const seed = b.index * 10000 + i++;
      out.push({ t, seed, beat: b.index });
      t += (0.4 + hash1(seed) * 1.2) / rate; // rajadas irregulares
    }
  }
  return out;
}

export const FLIGHT = 1.7;

export const ShipAction = z.object({
  /** Metros atrás da posição final, ao longo da proa: [60, 0] = chegando; [0, -60] = indo embora. */
  offset: Range.default(0),
});

export const PalisadeAction = z.object({
  /** Quanto da paliçada está de pé, 0..1. */
  built: Range.default(0),
});

export const FaunaAction = z.object({
  /** Espécies visíveis neste beat. Padrão: todas, e a onça só à noite. */
  show: z.array(z.string()).optional(),
});

// ---------- agendas puras para o áudio (foley) ----------

export interface SquadBeatPlan {
  beat: number;
  /** Deslocamento [dx, dz] do grupo neste beat. */
  move: [number, number];
  /** Pose de cada membro neste beat (mesma regra do `Squad`: herda, `poses` > `pose` > mira se atirando). */
  poses: string[];
  /** O grupo está se deslocando (move ou advance variável). */
  moving: boolean;
  hidden: boolean;
}

/** Plano beat a beat de um esquadrão (poses e movimento), igual ao que o `Squad` monta para o vídeo. */
export function squadPlan(tl: Timeline, id: string, members: number, defaultHidden = false): SquadBeatPlan[] {
  let poses: string[] = new Array(members).fill('idle');
  const aimFrom = (p: string) => (/prone|crawl/i.test(p) ? 'proneAim' : /crouch|binoculars|dig|sit/i.test(p) ? 'crouchAim' : 'aim');
  const out: SquadBeatPlan[] = [];
  for (const b of tl.beats) {
    const a = SquadAction.parse(b.actions[id] ?? {});
    poses = poses.map((p, i) => a.poses?.[i] ?? a.pose ?? (a.firing || a.engage ? aimFrom(p) : p));
    const move: [number, number] = [a.move?.[0] ?? 0, a.move?.[1] ?? 0];
    const moving = move[0] * move[0] + move[1] * move[1] > 0.01 || typeof a.advance !== 'number';
    out.push({ beat: b.index, move, poses, moving, hidden: a.hidden ?? defaultHidden });
  }
  return out;
}

/** Passo de simulação das mortes do `Army` (1/60 s). */
export const ARMY_STEP = 1 / 60;

/**
 * Momentos (precisão de ±1/120 s) em que soldados de um exército caem: taxa contínua (`killsPerSec`)
 * + quantidades exatas (`kill: N`), limitado a `capacity` soldados. Mesma regra do `Army`.
 */
export function deathTimes(tl: Timeline, id: string, capacity: number): number[] {
  const deaths: number[] = [];
  const steps = Math.ceil(tl.duration / ARMY_STEP) + 2;
  let acc = 0;
  let cached = -1;
  let rate = 0;
  for (let i = 0; i < steps; i++) {
    const { beat } = tl.at(i * ARMY_STEP);
    if (beat.index !== cached) {
      cached = beat.index;
      rate = ArmyAction.parse(beat.actions[id] ?? {}).killsPerSec;
    }
    acc += rate * ARMY_STEP;
    while (acc >= 1) {
      deaths.push(i * ARMY_STEP + ARMY_STEP / 2);
      acc -= 1;
    }
  }
  for (const b of tl.beats) {
    const n = ArmyAction.parse(b.actions[id] ?? {}).kill ?? 0;
    for (let j = 0; j < n; j++) deaths.push(b.start + b.duration * (0.45 + (0.4 * (j + 0.5)) / n));
  }
  return deaths.sort((a, b) => a - b).slice(0, capacity);
}

/**
 * Deslocamento acumulado (em z) de um exército, a cada `ARMY_STEP` s: integra as velocidades do roteiro.
 * Mesma conta que o `Army` usa para posicionar a formação.
 */
export function armyOffsets(tl: Timeline, id: string): Float32Array {
  const steps = Math.ceil(tl.duration / ARMY_STEP) + 2;
  const out = new Float32Array(steps);
  let z = 0;
  let cached = -1;
  let speed = 0;
  for (let i = 0; i < steps; i++) {
    out[i] = z;
    const { beat } = tl.at(i * ARMY_STEP);
    if (beat.index !== cached) {
      cached = beat.index;
      speed = ArmyAction.parse(beat.actions[id] ?? {}).speed;
    }
    z += speed * ARMY_STEP;
  }
  return out;
}

/** Interpola a tabela de `armyOffsets` no instante t. */
export function offsetAt(table: Float32Array, t: number): number {
  const f = Math.max(0, t / ARMY_STEP);
  const i = Math.min(table.length - 2, Math.floor(f));
  return table[i] + (table[i + 1] - table[i]) * (f - i);
}
