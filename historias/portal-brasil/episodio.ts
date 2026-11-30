import { defineEpisode, type Vec3 } from '../../src/episodes/schema';

/**
 * PORTAL — Parte 1
 * Um pelotão do Exército Brasileiro atravessa um portal e vai parar num mundo medieval de fantasia.
 * Cada fase mostra a ameaça → a estratégia (card + marcações no chão) → o resultado.
 *
 * Mapa (visto de cima): inimigos vêm de -z; acampamento brasileiro no morro (z≈22); portal atrás (z=36).
 * Âncoras: "cav.front", "arc.center", "inf.front", "squad", "apc", "portal".
 */

/** Soldados em semicírculo na frente do blindado. */
function perimeter(n: number, radius: number): Vec3[] {
  return Array.from({ length: n }, (_, i) => {
    const a = ((-70 + (140 * i) / (n - 1)) * Math.PI) / 180;
    return [Math.sin(a) * radius, 0, -Math.cos(a) * radius + 2] as Vec3;
  });
}

const TOP = { pos: [0, 58, 10] as Vec3, look: [0, 0, -6] as Vec3, fov: 58 };

export default defineEpisode({
  id: 'portal-brasil',
  title: 'Portal — Parte 1: Tropas brasileiras num mundo medieval',
  world: {
    ground: 'grass',
    skyDay: '#8b8a9e',
    skyNight: '#05040c',
    fogNear: 30,
    fogFar: 170,
    hills: [{ pos: [0, 0, 24], radius: 26, height: 2.6 }],
    trees: { count: 120, area: [-130, 130, -160, -118] },
    rocks: { count: 26, area: [-28, 28, 40, 58] },
    seed: 4,
  },
  entities: [
    { id: 'portal', kind: 'portal', pos: [0, 0, 36], radius: 4.5 },
    { id: 'apc', kind: 'vehicle', model: 'apc', pos: [0, 0, 25], rotY: Math.PI, color: '#4f5a32', flagBR: true },
    { id: 'squad', kind: 'squad', pos: [0, 0, 22], camo: '#4f5a32', members: [...perimeter(11, 8), [0.9, 2.35, 4.6]] },
    { id: 'cav', kind: 'army', unit: 'cavalry', cols: 30, rows: 8, front: [0, 0, -40], tabard: '#3b1d4a', trim: '#b9b9c9', bannerEvery: 37 },
    { id: 'arc', kind: 'army', unit: 'archers', cols: 40, rows: 6, front: [0, 0, -60], tabard: '#2f3d1f', trim: '#8a7a3a' },
    { id: 'inf', kind: 'army', cols: 50, rows: 18, front: [0, 0, -82], tabard: '#3b1d4a', trim: '#b9b9c9', bannerEvery: 41 },
    { id: 'mortar', kind: 'impacts' },
    {
      id: 'map',
      kind: 'tactics',
      shapes: {
        perimeter: { type: 'arc', center: [0, 24], radius: 10, from: -80, to: 80 },
        fireL: { type: 'arrow', from: [-7, 15], to: [12, -24] },
        fireR: { type: 'arrow', from: [7, 15], to: [-12, -24] },
        killzone: { type: 'circle', center: [0, -14], radius: 11, color: 'enemy' },
        charge: { type: 'arrow', from: [0, -45], to: [0, -6], color: 'enemy' },
        mortarArc: { type: 'arrow', from: [0, 18], to: [0, -52], bend: 8, color: 'neutral' },
        archers: { type: 'circle', center: [0, -63], radius: 14, color: 'enemy' },
        lights: { type: 'line', points: [[-1, 20], [-14, -30]], color: 'neutral' },
        lights2: { type: 'line', points: [[1, 20], [14, -30]], color: 'neutral' },
        retreat: { type: 'arrow', from: [0, 14], to: [0, 31] },
        rearguard: { type: 'arc', center: [0, 26], radius: 6, from: -100, to: 100, color: 'neutral' },
      },
    },
  ],
  hud: {
    bars: [
      { stat: 'ammo', label: 'MUNIÇÃO', color: '#e8c25a' },
      { stat: 'portal', label: 'PORTAL', color: '#b48cff' },
    ],
    counters: ['INIMIGOS {cav.alive+arc.alive+inf.alive}', 'BRASIL {squad.count}'],
  },
  audio: { voice: 'pt-BR-AntonioNeural', rate: '+12%', pitch: '-6Hz', pad: 0.4 },
  beats: [
    // ── GANCHO ─────────────────────────────────────────────
    {
      duration: 3.5,
      caption: 'Um pelotão brasileiro atravessou um portal.',
      env: { night: 0.25, fog: 0.3, music: 0.3 },
      stats: { ammo: 100, portal: 100 },
      sfx: [{ sound: 'portal', at: 0 }, { sound: 'boom', at: 0.15 }],
      actions: { portal: { open: [0, 1], unstable: [0.6, 0.1] } },
      camera: { from: { pos: [3, 4.5, 31], look: 'portal', fov: 55 }, to: { pos: [-1, 7, 27.5], look: 'portal', fov: 50 } },
    },
    {
      duration: 3.5,
      caption: 'Do outro lado, um mundo medieval. Sem reforços.',
      env: { music: 0.35, fog: -0.3 },
      sfx: [{ sound: 'radio', at: 1.2 }],
      camera: { from: { pos: [-34, 22, 52], look: [0, 0, 8] }, to: { pos: [-24, 15, 46], look: [0, 1, 14] }, shake: 0.04 },
    },
    // ── DIA 1: CAVALARIA ───────────────────────────────────
    {
      duration: 4,
      label: 'DIA 1',
      objective: 'Sobreviver e proteger o portal',
      caption: 'Primeiro ataque: cavalaria.',
      env: { night: 0.1, fog: 0.15, music: [0.5, 0.8] },
      sfx: [{ sound: 'horn', at: 0.2 }, { sound: 'riser', at: 2.2, gain: 0.7 }],
      actions: { cav: { speed: 5 } },
      camera: { from: { pos: [7, 2.2, -10], look: 'cav.front', fov: 45 }, to: { pos: [4, 2.6, -2], look: 'cav.front', fov: 55 } },
    },
    {
      duration: 4.5,
      card: { title: 'Estratégia 1', text: 'Perímetro em semicírculo, blindado no centro e fogo cruzado na zona de morte.' },
      caption: 'Estratégia um: semicírculo, blindado no centro, fogo cruzado.',
      env: { music: 0.55, fog: -1.5 },
      sfx: [{ sound: 'radio', at: 0 }],
      actions: { cav: { speed: 1.5 }, map: { show: ['perimeter', 'fireL', 'fireR', 'killzone', 'charge'] } },
      camera: { from: TOP, to: { ...TOP, pos: [0, 62, 12] }, shake: 0.02 },
    },
    {
      duration: 4,
      caption: 'Fogo! Ninguém chega a dez metros.',
      env: { music: 0.95, fog: 0.1 },
      stats: { ammo: [100, 74] },
      actions: {
        cav: { speed: 5, killsPerSec: 75 },
        squad: { firing: true, target: 'cav.front', spread: 14 },
        apc: { firing: true, target: 'cav.front' },
      },
      camera: { from: { pos: [-15, 6, 21], look: 'cav.front' }, to: { pos: [-13, 4.5, 13], look: 'cav.front' } },
    },
    // ── DIA 2: ARQUEIROS ───────────────────────────────────
    {
      duration: 4,
      label: 'DIA 2',
      caption: 'Eles aprendem. Agora, arqueiros.',
      env: { music: 0.7 },
      actions: { arc: { volley: { target: 'squad', spread: 9 } } },
      camera: { from: { pos: [-3, 2.8, 14], look: [0, 16, -14], fov: 62 }, to: { pos: [-5, 3.4, 12], look: 'squad', fov: 55 } },
    },
    {
      duration: 4.5,
      card: { title: 'Estratégia 2', text: 'Abrigo atrás do blindado. Morteiro de 81 mm direto na linha dos arqueiros.' },
      caption: 'Estratégia dois: abrigo no blindado e morteiro na linha deles.',
      env: { music: 0.85, fog: -0.8 },
      stats: { ammo: [74, 60] },
      actions: {
        arc: { volley: { target: 'squad', spread: 9, period: 3 }, killsPerSec: 30 },
        mortar: { target: 'arc.center', rate: 1.6, spread: 15 },
        map: { show: ['mortarArc', 'archers'] },
      },
      camera: { from: { pos: [16, 28, -18], look: 'arc.center' }, to: { pos: [10, 20, -32], look: 'arc.center' }, shake: 0.05 },
    },
    // ── DIA 4: ATAQUE NOTURNO ──────────────────────────────
    {
      duration: 4,
      label: 'DIA 4',
      caption: 'À noite, milhares de tochas.',
      env: { night: [0.3, 1], fog: 0.25, music: 0.6 },
      sfx: [{ sound: 'horn', at: 0.5, gain: 0.8 }],
      actions: { inf: { speed: 3, torches: true }, apc: { headlights: true } },
      camera: { from: { pos: [24, 11, -22], look: 'inf.front' }, to: { pos: [14, 6, -34], look: 'inf.front' } },
    },
    {
      duration: 4.5,
      card: { title: 'Estratégia 3', text: 'Faróis do blindado cegam a linha de frente. Rajadas curtas para poupar munição.' },
      caption: 'Estratégia três: faróis cegam a frente, rajadas curtas poupam munição.',
      env: { music: 1, fog: 0 },
      stats: { ammo: [60, 26] },
      actions: {
        inf: { speed: 2, killsPerSec: 35, torches: true },
        squad: { firing: true, target: 'inf.front', spread: 24, rate: 6 },
        apc: { headlights: true, firing: true, target: 'inf.front' },
        mortar: { target: 'inf.center', rate: 0.8, spread: 18 },
        map: { show: ['lights', 'lights2'] },
      },
      camera: { from: { pos: [6, 9, 34], look: 'inf.front' }, to: { pos: [-6, 8, 32], look: 'inf.front' } },
    },
    // ── DIA 5: O PORTAL FECHANDO ───────────────────────────
    {
      duration: 4,
      label: 'DIA 5',
      objective: 'Voltar pelo portal',
      caption: 'Munição acabando. E o portal... está fechando.',
      env: { night: [1, 0.45], music: 0.85 },
      stats: { ammo: [26, 20], portal: [100, 55] },
      sfx: [{ sound: 'portal', at: 0.4, gain: 0.7 }, { sound: 'riser', at: 2 }],
      actions: { portal: { open: [1, 0.6], unstable: [0.2, 0.8] }, inf: { speed: 1, torches: true }, apc: { headlights: true } },
      camera: { from: { pos: [5, 4.5, 28], look: 'portal', fov: 45 }, to: { pos: [1.5, 4, 31], look: 'portal', fov: 55 } },
    },
    {
      duration: 4.5,
      card: { title: 'Estratégia final', text: 'Retirada em escalões: metade atira, metade recua. O blindado fecha a retaguarda.' },
      caption: 'Estratégia final: retirada em escalões. O blindado fecha a retaguarda.',
      env: { music: 1, fog: -1.5 },
      stats: { ammo: [20, 6], portal: [55, 35] },
      actions: {
        portal: { open: [0.6, 0.45], unstable: 0.8 },
        inf: { speed: 2.5, killsPerSec: 15, torches: true },
        squad: { firing: true, target: 'inf.front', spread: 20, rate: 5 },
        apc: { headlights: true },
        map: { show: ['retreat', 'rearguard', 'perimeter'] },
      },
      camera: { from: { ...TOP, pos: [0, 50, 34], look: [0, 0, 4] }, to: { ...TOP, pos: [0, 44, 38], look: [0, 0, 10] }, shake: 0.03 },
    },
    {
      duration: 4,
      objective: '',
      caption: 'Eles conseguem voltar? Parte dois amanhã.',
      env: { music: [1, 0.2], fog: 0.1 },
      stats: { portal: [35, 20] },
      sfx: [{ sound: 'boom', at: 3.6 }],
      actions: { portal: { open: [0.45, 0.3], unstable: 1 }, inf: { speed: 2, torches: true }, apc: { headlights: true } },
      camera: { from: { pos: [0, 3.5, 21], look: 'portal', fov: 40 }, to: { pos: [0, 6, 12], look: 'portal', fov: 58 } },
    },
  ],
});
