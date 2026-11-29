import { describe, expect, it } from 'vitest';
import { Beat, EntityDef } from '../episodes/schema';
import { isCombatOrder, shotTimes } from './actions';
import { aimAt, ARQ_MIN_GAP, buildCombat, chooseDeath, shotsToKill } from './combat';
import { Timeline } from './timeline';

const cam = { from: { pos: [0, 0, 0], look: [0, 0, -1] } };
const squad = EntityDef.parse({ id: 'sq', kind: 'squad', pos: [0, 0, 0], facing: 0, members: [[-1, 0, 0], [1, 0, 0]], look: {} });
const army = EntityDef.parse({ id: 'pt', kind: 'army', unit: 'conquistador', cols: 1, rows: 1, front: [0, 0, 0], yaw: Math.PI, look: {}, spots: [[-3, 20, 180], [0, 22, 180], [3, 20, 180], [6, 24, 180], [-6, 24, 180], [9, 26, 180]] });
const ents = [squad, army];

function tl(beats: object[]): Timeline {
  return new Timeline(beats.map((b) => Beat.parse({ camera: cam, ...b })));
}

describe('agenda de combate', () => {
  const t1 = tl([
    { duration: 2 },
    { duration: 8, actions: { sq: { engage: 'pt', kills: 4 } } },
    { duration: 3, actions: { sq: { firing: true, target: 'pt.u5.head' } } },
  ]);

  it('é determinística', () => {
    const a = buildCombat(ents, t1), b = buildCombat(ents, t1);
    expect(a.shots.map((s) => [s.t, s.victim, s.hit, s.kill])).toEqual(b.shots.map((s) => [s.t, s.victim, s.hit, s.kill]));
    expect(a.shots.length).toBeGreaterThan(0);
  });

  it('cada morte vem de um tiro fatal, e o soldado cai quando a bala chega', () => {
    const ag = buildCombat(ents, t1);
    const deaths = ag.deaths.get('pt')!;
    const kills = ag.shots.filter((s) => s.kill);
    expect(deaths.length).toBe(kills.length);
    for (const d of deaths) {
      const k = kills.find((s) => s.victim === d.victim)!;
      expect(d.t).toBe(k.hitAt);
      expect(k.hitAt).toBeGreaterThan(k.t);
      expect(k.hitAt - k.t).toBeLessThan(0.5);
    }
    // Ninguém morre duas vezes; ninguém leva tiro depois de morto.
    expect(new Set(deaths.map((d) => d.victim)).size).toBe(deaths.length);
    for (const s of ag.shots) {
      const k = kills.find((x) => x.victim === s.victim);
      if (k && s.army) expect(s.t).toBeLessThanOrEqual(k.t);
    }
  });

  it('engage respeita kills; alvo fixo morre e o tiro para', () => {
    const ag = buildCombat(ents, t1);
    const b1 = ag.shots.filter((s) => s.beat === 1);
    expect(b1.filter((s) => s.kill).length).toBe(4);
    const b2 = ag.shots.filter((s) => s.beat === 2);
    expect(b2.every((s) => s.victim === 5)).toBe(true);
    expect(b2.filter((s) => s.kill).length).toBe(1);
    expect(b2[b2.length - 1].kill).toBe(true);
  });

  it('1 tiro por morte quase sempre; às vezes 2 ou 3', () => {
    const n = Array.from({ length: 400 }, (_, i) => shotsToKill('pt', i));
    expect(n.every((v) => v >= 1 && v <= 3)).toBe(true);
    const ones = n.filter((v) => v === 1).length / n.length;
    expect(ones).toBeGreaterThan(0.6);
    expect(n.some((v) => v === 2)).toBe(true);
    expect(n.some((v) => v === 3)).toBe(true);
    // E a agenda usa exatamente esse número de tiros por vítima.
    const ag = buildCombat(ents, t1);
    for (const d of ag.deaths.get('pt')!) expect(ag.shots.filter((s) => s.victim === d.victim).length).toBe(shotsToKill('pt', d.victim));
  });

  it('arcabuz: nunca atira de novo antes de recarregar', () => {
    const t2 = tl([
      { duration: 5, actions: { pt: { firing: true, target: 'sq.m0', shooters: [1], cadence: 1 } } },
      { duration: 6, actions: { pt: { firing: true, target: 'sq.m0', shooters: [1], cadence: 1 } } },
      { duration: 9, actions: { pt: { firing: true, target: 'sq.m0', shooters: [1], cadence: 1 } } },
    ]);
    const shots = buildCombat(ents, t2).shots.filter((s) => s.shooter === 'pt');
    expect(shots.length).toBeGreaterThanOrEqual(2);
    expect(shots.every((s) => s.weapon === 'arquebus' && !s.hit)).toBe(true);
    for (let i = 1; i < shots.length; i++) expect(shots[i].t - shots[i - 1].t).toBeGreaterThanOrEqual(ARQ_MIN_GAP - 1e-9);
  });

  it('ordens antigas continuam como rajada (sem agenda)', () => {
    const t3 = tl([{ duration: 3, actions: { sq: { firing: true, target: 'pt.front', rate: 4 } } }]);
    expect(isCombatOrder({ firing: true, target: 'pt.front' })).toBe(false);
    expect(buildCombat(ents, t3).shots.length).toBe(0);
    expect(shotTimes(t3, 'sq').length).toBeGreaterThan(0);
    // E o tiro mirado não gera rajada antiga (sem som duplicado).
    expect(shotTimes(t1Clone(), 'sq').length).toBe(0);
  });

  it('a mira troca de alvo depois que a bala chega, antes do próximo disparo', () => {
    const evs = buildCombat(ents, t1).shots.filter((s) => s.beat === 1 && s.member === 0);
    const i = evs.findIndex((e, j) => j > 0 && e.aim !== evs[j - 1].aim);
    if (i > 0) {
      expect(aimAt(evs, evs[i - 1].hitAt + 0.01)!.k).toBe(0);
      expect(aimAt(evs, evs[i].t - 0.05)!.k).toBe(1);
    }
    expect(aimAt(evs, 0)!.a).toBe(evs[0]);
  });

  it('a queda vai para longe do atirador', () => {
    // Vítima olhando para −z, tiro vindo de −z (de frente): cai de costas (ou de joelhos).
    const front = chooseDeath([0, 1, 0], [0, 1, 20], Math.PI, 1);
    expect(['deathBack', 'deathKnees']).toContain(front.death);
    // Tiro vindo pelas costas: cai para a frente (de joelhos).
    expect(chooseDeath([0, 1, 40], [0, 1, 20], Math.PI, 1).death).toBe('deathKnees');
    // Tiro de lado: cai de lado, para o lado oposto ao atirador.
    const a = chooseDeath([-20, 1, 20], [0, 1, 20], Math.PI, 3);
    const b = chooseDeath([20, 1, 20], [0, 1, 20], Math.PI, 3);
    if (a.death === 'deathSide' && b.death === 'deathSide') expect(a.side).toBe(-b.side);
  });
});

function t1Clone(): Timeline {
  return tl([{ duration: 4, actions: { sq: { engage: 'pt', firing: true } } }]);
}
