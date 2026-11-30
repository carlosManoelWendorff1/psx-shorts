import { closeup, crane, detail, follow, group, pov, wide } from '../../src/engine/camera/macros';
import { defineEpisode, type Vec3 } from '../../src/episodes/schema';

/**
 * ARQUIVO #002 — 6 operadores do Bope vs 120 piratas do Caribe. 7 dias numa ilha.
 * Roteiro aprovado: docs/arquivos/002-bope-vs-piratas.md
 * Visual genérico de operações especiais (farda preta, colete, capacete): SEM insígnias oficiais.
 *
 * Mapa (x, z) — ilha centrada em (0, 0), enseada ao norte (+z):
 *   forte no platô (0, 12), y ≈ 8; portão em (0, 22.2), voltado para a enseada; torre em (-8.4, 3.6), topo y ≈ 19.4
 *   praia da enseada: linha d'água em z ≈ 44 no centro, areia dos lados (x = ±15..40, z = 45..58)
 *   galeão ancorado em (0, 76), comprido em x (popa em -x); costado voltado para a ilha em z ≈ 71
 *   bote preto chega pela praia oeste (-22, 52); desembarque pirata no centro da enseada (0, 45)
 */

const LOOK_PIR = { head: 1.5, height: [0.92, 1.08] as [number, number], build: [0.95, 1.25] as [number, number], skin: ['#e3b68c', '#c9915f', '#a06a42', '#74482a', '#f0c9a4'], beard: 0.55, mustache: 0.6, helmet: 0.5, patch: 0.3, earring: 0.5 };
const LOOK_OP = { head: 1.45, beard: 0.15, mustache: 0.3 };
const PIR = { kind: 'army', unit: 'pirate', cols: 1, rows: 1, front: [0, 0, 0] as Vec3, yaw: 0, tabard: '#5b2a1a', trim: '#a3241f', torchEvery: 99, look: LOOK_PIR } as const;
/** Convés principal: tábuas em y 5.3 no modelo, que fica 2.2 m afundado (calado). */
const DECK = 3.1;

const ARMIES = ['capitao', 'vigias', 'sentinelas', 'dormindo', 'remadores1', 'remadores2', 'desembarque', 'rendidos'];
const SQUADS = ['abordagem', 'plantador', 'fuga', 'opBote', 'opPraia', 'opForte', 'opMuro', 'sniper', 'flancoA', 'flancoB', 'nadadores', 'escaladores', 'opFinal'];

/** Cada beat diz só quem aparece; o resto fica escondido. */
type Act = Record<string, unknown>;
function cast(show: Record<string, Act>): Record<string, Act> {
  const out: Record<string, Act> = {};
  for (const id of ARMIES) out[id] = show[id] ?? { hidden: true };
  for (const id of SQUADS) out[id] = show[id] ? { hidden: false, ...show[id] } : { hidden: true };
  for (const [k, v] of Object.entries(show)) if (!(k in out)) out[k] = v;
  return out;
}

const MAP = { pos: [0, 118, 30] as Vec3, look: [0, 0, 40] as Vec3, fov: 55 };
/** Os seis em fila (pilha) atrás do portão. */
const FILE: Vec3[] = [0, 1, 2, 3, 4, 5].map((i) => [0, 0, i * 0.95]);
const SIX_LINE: Vec3[] = [-3.75, -2.25, -0.75, 0.75, 2.25, 3.75].map((x) => [x, 0, 0]);

export default defineEpisode({
  id: 'arquivo-002-bope-vs-piratas',
  title: '6 operadores do Bope vs 120 piratas do Caribe — 7 dias',
  world: {
    ground: 'sand',
    size: 340,
    skyDay: '#9cc3d6',
    skyNight: '#050912',
    fogNear: 110,
    fogFar: 460,
    seed: 7,
    island: {
      center: [0, 0],
      radius: 75,
      height: 16,
      beach: 14,
      cove: { angle: 0, width: 80, depth: 30 },
      plateaus: [{ x: 0, z: 12, radius: 14 }],
      palms: 240,
      rocks: 46,
    },
    trees: { count: 50, area: [-80, 80, -80, 40], style: 'jungle', clear: [[-16, 16, -4, 34]] },
  },
  entities: [
    { id: 'forte', kind: 'fort', pos: [0, 0, 12], rotY: 0, size: 22 },
    { id: 'galeao', kind: 'ship', model: 'galleon', pos: [0, 0, 76], rotY: Math.PI / 2 },
    // Botes antes dos piratas embarcados (eles leem os assentos no mesmo quadro).
    { id: 'bote1', kind: 'boat', model: 'rowboat', pos: [-8, 0, 68], rotY: Math.PI, seats: 10 },
    { id: 'bote2', kind: 'boat', model: 'rowboat', pos: [8, 0, 68], rotY: Math.PI, seats: 10, color: '#5a3d22' },
    { id: 'preto', kind: 'boat', model: 'inflatable', pos: [-62, 0, 104], rotY: 2.4, seats: 6 },

    // ── Piratas ──
    { ...PIR, id: 'capitao', spots: [[9, 50, 200]], look: { ...LOOK_PIR, helmet: 1, beard: 1, patch: 1, earring: 1 } },
    { ...PIR, id: 'sentinelas', elevation: DECK, torchEvery: 1, spots: [[-6, 74, 180], [-2.5, 73.8, 180], [3, 74, 180], [7, 74, 170], [-4.5, 77.5, 190], [5.5, 77.5, 180]] },
    // Vigias no convés (noite 5): partem para cima dos operadores de sabre.
    { ...PIR, id: 'vigias', elevation: DECK, look: { ...LOOK_PIR, helmet: 0.3 }, spots: [[0.2, 76.6, 180], [3.4, 77.2, 195], [-2.6, 77.8, 165]] },
    { ...PIR, id: 'dormindo', spots: [[-3, 10, 90], [2.5, 8.5, 200], [4, 14, 250], [-2, 15.5, 30]] },
    { ...PIR, id: 'remadores1', spots: Array.from({ length: 10 }, (_, i) => [-8 + (i % 2), 68 + i]) },
    { ...PIR, id: 'remadores2', spots: Array.from({ length: 10 }, (_, i) => [8 + (i % 2), 68 + i]) },
    {
      ...PIR, id: 'desembarque',
      spots: [
        [-5, 44.5, 180], [-3.5, 45.5, 170], [-2, 44, 190], [-0.5, 45.2, 180], [1, 44.2, 175], [2.5, 45.6, 185], [4, 44.6, 180], [5.5, 45.4, 170],
        [-4.2, 47, 180], [-1.5, 46.8, 185], [1.8, 47.2, 175], [4.6, 47, 180], [-6.4, 46, 190], [6.8, 46.2, 170],
      ],
    },
    { ...PIR, id: 'rendidos', kind: 'army', spots: undefined, cols: 6, rows: 3, spacing: 1.6, front: [0, 0, 40], yaw: Math.PI },

    // ── Operadores (kit tático: farda preta, capacete com visão noturna, supressor) ──
    { id: 'opBote', kind: 'squad', kit: 'tatico', patch: 'BOPE', pos: [-62, 0, 104], facing: 0, defaultHidden: true, look: LOOK_OP, members: SIX_LINE },
    { id: 'opPraia', kind: 'squad', kit: 'tatico', patch: 'BOPE', pos: [-22, 0, 51], facing: 2.46, defaultHidden: true, look: LOOK_OP, members: [[0, 0, 0], [1.4, 0, 0.6], [-1.3, 0, 0.9], [0.6, 0, 1.9], [2.2, 0, 1.6], [-0.7, 0, 2.6]] },
    { id: 'opForte', kind: 'squad', kit: 'tatico', patch: 'BOPE', pos: [0, 0, 24.6], facing: Math.PI, defaultHidden: true, look: LOOK_OP, members: FILE },
    { id: 'opMuro', kind: 'squad', kit: 'tatico', patch: 'BOPE', pos: [-4, 0, 19.2], facing: Math.PI, defaultHidden: true, look: LOOK_OP, members: SIX_LINE },
    { id: 'sniper', kind: 'squad', kit: 'tatico', patch: 'BOPE', pos: [-8.4, 19.4, 4.4], absolute: true, facing: 0.11, defaultHidden: true, look: LOOK_OP, members: [[0, 0, 0]] },
    { id: 'flancoA', kind: 'squad', kit: 'tatico', patch: 'BOPE', pos: [-16, 0, 49], facing: 1.75, defaultHidden: true, look: LOOK_OP, members: [[0, 0, 0], [-0.8, 0, 1.6], [0.6, 0, -1.6]] },
    { id: 'flancoB', kind: 'squad', kit: 'tatico', patch: 'BOPE', pos: [16, 0, 49], facing: -1.75, defaultHidden: true, look: LOOK_OP, members: [[0, 0, 0], [0.8, 0, 1.6], [-0.6, 0, -1.6]] },
    { id: 'nadadores', kind: 'squad', kit: 'tatico', patch: 'BOPE', pos: [-7, -0.45, 62], absolute: true, facing: 0.6, defaultHidden: true, look: LOOK_OP, members: [[0, 0, 0], [-1.2, 0, -1.4]] },
    { id: 'escaladores', kind: 'squad', kit: 'tatico', patch: 'BOPE', pos: [1.5, 1.2, 70.6], absolute: true, facing: 0, defaultHidden: true, look: LOOK_OP, members: [[0, 0, 0], [1.3, 1.1, 0]] },
    // Abordagem: os dois no convés, de pistola; o que planta a carga, pendurado no costado; a fuga a nado.
    { id: 'abordagem', kind: 'squad', kit: 'tatico', patch: 'BOPE', pos: [1, DECK, 72.6], absolute: true, facing: 0, defaultHidden: true, look: LOOK_OP, members: [[0, 0, 0], [1.6, 0, -0.2]] },
    { id: 'plantador', kind: 'squad', kit: 'tatico', patch: 'BOPE', pos: [2.45, 0.95, 70.75], absolute: true, facing: 0, defaultHidden: true, look: LOOK_OP, members: [[0, 0, 0]] },
    { id: 'fuga', kind: 'squad', kit: 'tatico', patch: 'BOPE', pos: [1.5, -0.45, 68.5], absolute: true, facing: Math.PI + 0.4, defaultHidden: true, look: LOOK_OP, members: [[0, 0, 0], [1.4, 0, 0.8]] },
    { id: 'opFinal', kind: 'squad', kit: 'tatico', patch: 'BOPE', pos: [22, 0, 50], facing: -0.7, defaultHidden: true, look: LOOK_OP, members: SIX_LINE },

    {
      id: 'map',
      kind: 'tactics',
      shapes: {
        galleon: { type: 'circle', center: [0, 76], radius: 16, color: 'enemy' },
        fort: { type: 'circle', center: [0, 12], radius: 12 },
        take: { type: 'arrow', from: [-22, 50], to: [0, 25], bend: 4 },
        guns: { type: 'arrow', from: [0, 66], to: [0, 30], color: 'enemy' },
        boats: { type: 'arrow', from: [0, 66], to: [0, 47], color: 'enemy' },
        crossA: { type: 'arrow', from: [-16, 49], to: [-3, 45.5] },
        crossB: { type: 'arrow', from: [16, 49], to: [3, 45.5] },
        swim: { type: 'arrow', from: [-12, 56], to: [0, 71], bend: -4 },
      },
    },
  ],
  hud: {
    bars: [{ stat: 'ammo', label: 'MUNIÇÃO (BOPE)', color: '#d4b04a' }],
    counters: ['PIRATAS {pn}', 'BOPE 6'],
  },
  hook: { title: '6 vs 120', subtitle: 'BOPE × PIRATAS DO CARIBE', tagline: '7 DIAS NUMA ILHA', duration: 3.4 },
  brand: { archive: 2, intro: true, endCard: { duration: 3.5 } },
  audio: {
    provider: 'local',
    voice: 'narrador',
    ref: 'vozes-sinteticas/narrador-B-william.wav',
    exaggeration: 0.4,
    rate: '+0%',
    pitch: '+0Hz',
    pad: 0.35,
    loudness: { truePeak: -1.5 },
  },
  beats: [
    // ── 0 · GANCHO ───────────────────────────────────────────
    {
      duration: 4,
      caption: 'Seis operadores do Bope contra cento e vinte piratas. Sete dias numa ilha do Caribe.',
      mood: 'epic',
      env: { fog: 0, nv: 0, night: 0, music: 0.45 },
      stats: { ammo: 100, pn: 120 },
      sfx: [{ sound: 'boom', at: 0.1 }],
      actions: cast({ sentinelas: { pose: 'lookAround' } }),
      camera: { from: detail('galeao.flag', 5, { yaw: 30, tilt: 4 }), to: wide('galeao', { dist: 58, yaw: 25, height: 16, fov: 46 }), shake: 0.03 },
    },
    // ── 1 · DIA 1: CHEGADA ───────────────────────────────────
    {
      duration: 4.5,
      label: 'DIA 1',
      caption: 'Eles chegam pela praia, de madrugada.',
      mood: 'whisper',
      env: { fog: 0, nv: 0, night: 1, music: 0.4 },
      actions: cast({ preto: { to: [-23, 54] }, opBote: { ride: 'preto', pose: 'sit' }, sentinelas: { pose: 'lookAround' } }),
      camera: { from: follow('preto', { dist: 13, yaw: 330, height: 3.5, fov: 42 }), to: follow('preto', { dist: 10, yaw: 290, height: 2.5, fov: 40 }), shake: 0.03 },
    },
    {
      duration: 3.5,
      caption: 'Saem da água agachados e somem na areia.',
      mood: 'whisper',
      env: { fog: 0, night: 1, nv: 0, music: 0.4 },
      actions: cast({ preto: { to: [-23.5, 54.5] }, opPraia: { pose: 'crouch', move: [3, -3] } }),
      camera: { from: group('opPraia', { yaw: 300, tilt: 18 }), to: group('opPraia', { yaw: 330, tilt: 12, fov: 36 }) },
    },
    // ── 2 · LADO PIRATA ──────────────────────────────────────
    {
      duration: 5,
      card: { title: 'Lado pirata · Armas', text: 'Canhões, mosquetes e sabres' },
      caption: 'Do outro lado: canhões, mosquetes e gente acostumada a matar.',
      mood: 'tense',
      env: { fog: 0, nv: 0, night: 0, music: 0.45 },
      actions: cast({ capitao: { pose: 'cheer' }, bote1: { to: [-3, 45.6] }, bote2: { to: [3.5, 45.8] } }),
      camera: { from: closeup('capitao.u0', { shot: 'bust', side: 15 }), to: detail('capitao.u0.weapon', 1.8, { yaw: 200 }), shake: 0.03 },
    },
    {
      duration: 3,
      caption: 'Vinte canhões só de um lado do casco.',
      mood: 'tense',
      env: { fog: 0, nv: 0, night: 0, music: 0.45 },
      actions: cast({ bote1: { to: [-3, 45.6] }, bote2: { to: [3.5, 45.8] } }),
      camera: { from: wide('galeao.cannons', { dist: 14, yaw: 200, height: 1.5, fov: 40 }), to: wide('galeao.cannons', { dist: 20, yaw: 215, height: 3, fov: 42 }) },
    },
    // ── 3 · RECONHECIMENTO (POV binóculo noturno) ───────────
    {
      duration: 3,
      overlay: 'binoculars',
      caption: 'Primeiro, mapear.',
      mood: 'whisper',
      env: { fog: 0, night: 1, nv: 1, music: 0.35 },
      actions: cast({ opPraia: { poses: ['proneBinoculars', 'prone', 'prone', 'prone', 'prone', 'prone'] }, sentinelas: { pose: 'lookAround' }, galeao: { lanterns: true } }),
      camera: { from: pov('opPraia.m0', 'galeao', { kind: 'binoculars', fit: 34 }), to: pov('opPraia.m0', 'galeao', { kind: 'binoculars', fit: 26 }) },
    },
    {
      duration: 6,
      overlay: 'binoculars',
      caption: 'Onde ficam as sentinelas... onde fica o paiol de pólvora... e onde eles dormem.',
      mood: 'whisper',
      env: { fog: 0, night: 1, nv: 1, music: 0.35 },
      actions: cast({ opPraia: { poses: ['proneBinoculars', 'prone', 'prone', 'prone', 'prone', 'prone'] }, sentinelas: { pose: 'lookAround' }, galeao: { lanterns: true } }),
      camera: { from: pov('opPraia.m0', 'sentinelas.u2', { kind: 'binoculars', fit: 5 }), to: pov('opPraia.m0', 'galeao.deck', { kind: 'binoculars', fit: 16 }) },
    },
    // ── 4 · ESTRATÉGIA 1 ─────────────────────────────────────
    {
      duration: 5,
      checkpoint: true,
      card: { title: 'Estratégia 1', text: 'O forte como base' },
      caption: 'Estratégia um: tomar o forte em ruínas como base. Uma entrada só, e visão da enseada inteira.',
      mood: 'tense',
      env: { nv: 0, night: 0.3, fog: -1.2, music: 0.5 },
      sfx: [{ sound: 'radio', at: 0 }],
      actions: cast({ map: { show: ['galleon', 'fort', 'take'] } }),
      camera: { from: MAP, to: { ...MAP, pos: [0, 104, 26] }, shake: 0.02 },
    },
    // ── 5 · DIA 2: ENTRADA TÁTICA ────────────────────────────
    {
      duration: 4,
      label: 'DIA 2',
      card: { title: 'Técnica · Entrada tática', text: 'Pilha na porta, sinal, entra' },
      caption: 'Antes do amanhecer, a equipe empilha na porta do forte.',
      mood: 'whisper',
      env: { fog: 0, night: 0.75, nv: 1, music: 0.5 },
      actions: cast({ opForte: { poses: ['signalAdvance', 'stack', 'stack', 'stack', 'stack', 'stack'] }, dormindo: { pose: 'sit' } }),
      camera: { from: wide('opForte.m2', { dist: 6, yaw: 60, height: 1.6, fov: 40 }), to: closeup('opForte.m0', { shot: 'bust', side: 30 }) },
    },
    {
      duration: 5,
      caption: 'Quatro piratas dormindo lá dentro. Nenhum tiro de volta.',
      mood: 'whisper',
      env: { fog: 0, night: 0.75, nv: 1, music: 0.6 },
      stats: { pn: [120, 116], ammo: [100, 97] },
      actions: cast({ opForte: { pose: 'aim', move: [0, -6.5], firing: true, silent: true, engage: 'dormindo', kills: 4, cadence: 0.9, delay: 1.6, shooters: [0, 1] }, dormindo: { pose: 'sit' } }),
      camera: { from: wide('opForte.m0', { dist: 5, yaw: 150, height: 1.8, fov: 44 }), to: wide('dormindo.u0', { dist: 7, yaw: 20, height: 3, fov: 44 }) },
    },
    // ── 6 · LADO PIRATA: CANHÃO ─────────────────────────────
    {
      duration: 5,
      label: 'DIA 3',
      card: { title: 'Lado pirata · Reação', text: 'Bombordada contra o forte' },
      caption: 'De manhã, os piratas respondem com o que sabem: canhão.',
      mood: 'tense',
      env: { fog: 0, nv: 0, night: 0, music: 0.6 },
      actions: cast({ galeao: { broadside: { target: 'forte.gate', at: 1.2, interval: 0.22, spread: 9 } }, sentinelas: { pose: 'cheer' } }),
      camera: { from: wide('galeao.cannons', { dist: 26, yaw: 235, height: 5, fov: 46 }), to: wide('galeao.cannons', { dist: 30, yaw: 222, height: 7, fov: 46 }), shake: 0.04 },
    },
    {
      duration: 4,
      caption: 'As balas abrem crateras na encosta.',
      mood: 'tense',
      env: { fog: 0, nv: 0, night: 0, music: 0.6 },
      actions: cast({ galeao: { broadside: { target: 'forte.gate', at: 0.2, interval: 0.2, spread: 10 } }, opMuro: { pose: 'crouch' } }),
      camera: { from: wide('forte.gate', { dist: 38, yaw: 40, height: 10, fov: 44 }), to: wide('forte.gate', { dist: 34, yaw: 30, height: 9, fov: 44 }), shake: 0.05 },
    },
    // ── 7 · TÉCNICA: ÂNGULO MORTO ───────────────────────────
    {
      duration: 5.5,
      card: { title: 'Técnica · Ângulo morto', text: 'Canhão de navio não mira para cima' },
      caption: 'Só que canhão de navio não mira para cima. Atrás da muralha, ninguém é atingido.',
      mood: 'calm',
      env: { fog: 0, nv: 0, night: 0, music: 0.45 },
      actions: cast({ galeao: { broadside: { target: [0, 0, 32], at: 1.5, interval: 0.3, spread: 6 } }, opMuro: { poses: ['crouch', 'crouch', 'signalStop', 'crouch', 'crouch', 'crouch'] } }),
      camera: { from: group('opMuro', { yaw: 200, tilt: 25 }), to: wide('opMuro', { dist: 12, yaw: 150, height: 6, fov: 44 }), shake: 0.04 },
    },
    // ── 8 · NOITE 3: ATIRADOR ───────────────────────────────
    {
      duration: 4.5,
      label: 'NOITE 3',
      caption: 'À noite, o atirador da equipe sobe na torre.',
      mood: 'whisper',
      env: { fog: 0, night: 1, nv: 0, music: 0.6 },
      actions: cast({ sniper: { pose: 'crouchAim' }, sentinelas: { pose: 'lookAround' }, galeao: { lanterns: true } }),
      camera: { from: detail('sniper.m0.weapon', 2.6, { yaw: 215, tilt: 8 }), to: closeup('sniper.m0', { shot: 'bust', side: -20 }) },
    },
    {
      duration: 5,
      overlay: 'scope',
      caption: 'Os piratas não enxergam um palmo. Uma sentinela por noite.',
      mood: 'whisper',
      env: { fog: 0, night: 1, nv: 1, music: 0.7 },
      stats: { pn: 115 },
      actions: cast({ sniper: { pose: 'crouchAim', firing: true, silent: true, target: 'sentinelas.u0.head', shooters: [0], delay: 2.4 }, sentinelas: { pose: 'lookAround' }, galeao: { lanterns: true } }),
      camera: { from: pov('sniper.m0', 'sentinelas.u0.head', { kind: 'scope' }), to: pov('sniper.m0', 'sentinelas.u0', { kind: 'scope' }), shake: 0.02 },
    },
    // ── 9 · POV PIRATA ──────────────────────────────────────
    {
      duration: 5.5,
      caption: 'Para eles: um estalo no escuro... e menos um.',
      mood: 'whisper',
      env: { fog: 0, night: 1, nv: 0, music: 0.5 },
      stats: { pn: 114 },
      sfx: [{ sound: 'riser', at: 3.2, gain: 0.6 }],
      actions: cast({ sniper: { pose: 'crouchAim', firing: true, silent: true, target: 'sentinelas.u1.head', shooters: [0], delay: 2.6 }, sentinelas: { pose: 'idle' }, galeao: { lanterns: true } }),
      camera: { from: pov('sentinelas.u2', 'sentinelas.u1', { fit: 5 }), to: pov('sentinelas.u2', 'sentinelas.u1', { fit: 3 }), shake: 0.1 },
    },
    // ── 10 · DIA 4: DESEMBARQUE ─────────────────────────────
    {
      duration: 5,
      label: 'DIA 4',
      caption: 'Eles tentam o desembarque. Quarenta homens em botes...',
      mood: 'tense',
      env: { fog: 0, nv: 0, night: 0, music: 0.65 },
      actions: cast({ remadores1: { ride: 'bote1' }, remadores2: { ride: 'bote2' }, bote1: { to: [-3, 50] }, bote2: { to: [3.5, 50] } }),
      camera: { from: follow('bote1', { dist: 11, yaw: 205, height: 3.5, fov: 42 }), to: follow('bote1', { dist: 9, yaw: 185, height: 2.8, fov: 42 }), shake: 0.04 },
    },
    {
      duration: 5.5,
      caption: '...direto para uma emboscada.',
      mood: 'epic',
      env: { fog: 0, nv: 0, night: 0, music: 0.85 },
      stats: { pn: [114, 100], ammo: [97, 60] },
      actions: cast({
        bote1: { to: [-3, 45.6] }, bote2: { to: [3.5, 45.8] },
        desembarque: { pose: 'aim' },
        flancoA: { pose: 'proneAim', firing: true, silent: true, engage: 'desembarque', kills: 7, cadence: 0.55, delay: 0.6 },
        flancoB: { pose: 'proneAim', firing: true, silent: true, engage: 'desembarque', kills: 7, cadence: 0.55, delay: 0.9 },
      }),
      camera: { from: wide([0, 0.5, 45.5], { dist: 18, yaw: 165, height: 5, fov: 46 }), to: wide([0, 0.5, 45.5], { dist: 15, yaw: 190, height: 4, fov: 46 }), shake: 0.04 },
    },
    // ── 11 · ESTRATÉGIA 2: FOGO CRUZADO ─────────────────────
    {
      duration: 4.5,
      card: { title: 'Estratégia 2', text: 'Fogo cruzado na areia' },
      caption: 'Fogo cruzado. Na areia ninguém tem onde se esconder.',
      mood: 'tense',
      env: { nv: 0, night: 0, fog: -1.2, music: 0.5 },
      actions: cast({ map: { show: ['galleon', 'fort', 'boats', 'crossA', 'crossB'] } }),
      camera: { from: { ...MAP, pos: [0, 70, 30], look: [0, 0, 48] }, to: { ...MAP, pos: [0, 62, 34], look: [0, 0, 48] }, shake: 0.02 },
    },
    // ── 12 · DIA 5: MUNIÇÃO ─────────────────────────────────
    {
      duration: 5,
      label: 'DIA 5',
      checkpoint: true,
      caption: 'Mas munição acaba. Sobram trinta por cento.',
      mood: 'calm',
      score: 'sad',
      env: { fog: 0, nv: 0, night: 0, music: 0.45 },
      stats: { ammo: [60, 30] },
      actions: cast({ opMuro: { poses: ['reload', 'sit', 'reload', 'crouch', 'sit', 'reload'] } }),
      camera: { from: closeup('opMuro.m0', { shot: 'bust', side: 25 }), to: group('opMuro', { yaw: 200, tilt: 20 }) },
    },
    // ── 13 · ESTRATÉGIA 3: O PAIOL ──────────────────────────
    {
      duration: 5,
      card: { title: 'Estratégia final', text: 'O paiol de pólvora' },
      caption: 'Estratégia final: o paiol de pólvora do galeão.',
      mood: 'tense',
      env: { nv: 0, night: 0, fog: -1.2, music: 0.6 },
      actions: cast({ map: { show: ['galleon', 'fort', 'swim'] } }),
      camera: { from: MAP, to: { ...MAP, pos: [0, 70, 56], look: [0, 0, 70] } },
    },
    // ── 14 · NOITE 5: INFILTRAÇÃO ───────────────────────────
    {
      duration: 4.5,
      label: 'NOITE 5',
      caption: 'Dois deles nadam no escuro até o navio...',
      mood: 'whisper',
      env: { fog: 0, night: 1, nv: 0, music: 0.6 },
      actions: cast({ nadadores: { pose: 'swim', move: [4, 5] }, galeao: { lanterns: true } }),
      camera: { from: follow('nadadores.m0', { dist: 6, yaw: 220, height: 1.6, fov: 42 }), to: follow('nadadores.m0', { dist: 5, yaw: 250, height: 1.2, fov: 40 }) },
    },
    {
      duration: 4,
      caption: '...e sobem pelo casco, com o fuzil nas costas.',
      mood: 'whisper',
      env: { fog: 0, night: 1, nv: 0, music: 0.7 },
      actions: cast({ escaladores: { pose: 'climb' }, galeao: { lanterns: true } }),
      camera: { from: wide('escaladores', { dist: 7, yaw: 200, height: 0.5, fov: 42 }), to: wide('escaladores', { dist: 5.5, yaw: 160, height: 1.8, fov: 40 }) },
    },
    // ── 14b · LUTA NO CONVÉS ────────────────────────────────
    {
      duration: 5.5,
      card: { title: 'Técnica · Abordagem', text: 'Pistola com supressor no convés' },
      caption: 'No convés, três vigias. Sabre contra pistola com silenciador.',
      mood: 'tense',
      env: { fog: 0, night: 1, nv: 0, music: 0.8 },
      stats: { pn: [100, 97] },
      actions: cast({
        galeao: { lanterns: true },
        vigias: { pose: 'sabre', torches: false },
        abordagem: { pose: 'pistolAim', firing: true, silent: true, engage: 'vigias', kills: 3, cadence: 0.9, delay: 1.4 },
      }),
      camera: { from: wide('abordagem.m0', { dist: 4.2, yaw: 200, height: 1.2, fov: 46 }), to: wide('vigias.u0', { dist: 6, yaw: 150, height: 1.8, fov: 46 }), shake: 0.03 },
    },
    {
      duration: 4,
      caption: 'Não deu tempo nem de gritar.',
      mood: 'whisper',
      env: { fog: 0, night: 1, nv: 0, music: 0.6 },
      actions: cast({ galeao: { lanterns: true }, vigias: { pose: 'sabre', torches: false }, abordagem: { pose: 'pistolAim', face: 300 } }),
      camera: { from: closeup('abordagem.m0', { shot: 'bust', side: 25 }), to: wide('abordagem', { dist: 7, yaw: 230, height: 2.6, fov: 44 }) },
    },
    // ── 14c · A CARGA (zoom) ────────────────────────────────
    {
      duration: 5,
      caption: 'A carga vai no costado, bem na altura do paiol de pólvora.',
      mood: 'whisper',
      env: { fog: 0, night: 1, nv: 0, music: 0.7 },
      actions: cast({ galeao: { lanterns: true, charge: 1.8 }, plantador: { pose: 'plant' } }),
      camera: { from: wide('plantador.m0', { dist: 3.6, yaw: 235, height: 0.6, fov: 42 }), to: { look: 'galeao.charge', orbit: { dist: 1.5, yaw: 245, height: 0.25 }, fov: 34 }, avoid: false },
    },
    // ── 14d · FUGA ──────────────────────────────────────────
    {
      duration: 5,
      caption: 'Luz vermelha piscando. E todo mundo nadando para longe.',
      mood: 'tense',
      env: { fog: 0, night: 1, nv: 0, music: 0.85 },
      sfx: [{ sound: 'riser', at: 2, gain: 0.6 }],
      actions: cast({ galeao: { lanterns: true }, fuga: { pose: 'swim', move: [-5, -9] } }),
      camera: { from: { look: 'galeao.charge', orbit: { dist: 1.7, yaw: 235, height: 0.3 }, fov: 32 }, to: follow('fuga.m0', { dist: 7, yaw: 20, height: 2.2, fov: 46 }), avoid: false },
    },
    // ── 15 · EXPLOSÃO ───────────────────────────────────────
    {
      duration: 6,
      narration: '',
      stats: { pn: [100, 34] },
      env: { fog: 0, nv: 0, night: 1, music: 0.2 },
      actions: cast({ galeao: { explode: 1.2, lanterns: true } }),
      camera: { from: { pos: [-72, 7, 100], look: [0, 14, 76], fov: 52 }, to: { pos: [-76, 8, 102], look: [0, 18, 76], fov: 54 }, shake: 0.04 },
    },
    {
      duration: 4,
      narration: '',
      env: { fog: 0, nv: 0, night: 1, music: 0.5 },
      actions: cast({ galeao: { fire: [0.6, 1] } }),
      camera: { from: wide('galeao.deck', { dist: 80, yaw: 330, height: 12, fov: 46 }), to: wide('galeao.deck', { dist: 72, yaw: 340, height: 9, fov: 46 }), shake: 0.03, avoid: false },
    },
    // ── 16 · DIA 6: RENDIÇÃO ────────────────────────────────
    {
      duration: 5,
      label: 'DIA 6',
      caption: 'Sem navio, sem pólvora, sem saída. Os que sobraram se rendem na praia.',
      mood: 'calm',
      env: { fog: 0, nv: 0, night: 0, music: 0.5 },
      actions: cast({ galeao: { fire: 0.4, sink: [0.2, 0.6] }, rendidos: { pose: 'surrender' } }),
      camera: { from: wide('rendidos', { dist: 9, yaw: 20, height: 2.6, fov: 44 }), to: wide('rendidos', { dist: 13, yaw: 0, height: 4, fov: 46 }) },
    },
    // ── 17 · DIA 7 ──────────────────────────────────────────
    {
      duration: 5,
      label: 'DIA 7',
      caption: 'Sete dias. Seis operadores. Nenhuma baixa.',
      mood: 'epic',
      env: { fog: 0, nv: 0, night: 0, music: 0.7 },
      actions: cast({ galeao: { fire: 0.15, sink: [0.6, 1] }, opFinal: { pose: 'idle' } }),
      camera: { from: wide('opFinal', { dist: 9, yaw: 320, height: 2.4, fov: 46 }), to: wide('opFinal', { dist: 10, yaw: 300, height: 3, fov: 46 }) },
    },
    // ── 18 · POR QUE VENCERAM ───────────────────────────────
    {
      duration: 6,
      card: { title: 'Por que venceram', text: 'Noite, precisão e a pólvora' },
      caption: 'Venceram com noite, precisão e um alvo certo: a pólvora. E aí, quem vence de verdade? Comenta.',
      mood: 'epic',
      env: { fog: 0, nv: 0, night: 0, music: [0.7, 0.2] },
      sfx: [{ sound: 'boom', at: 5.4 }],
      actions: cast({ galeao: { fire: 0.1, sink: 1 }, opFinal: { pose: 'signal' } }),
      camera: crane('opFinal', { yaw: 0, startDist: 8, endDist: 18, endHeight: 12 }),
    },
  ],
});
