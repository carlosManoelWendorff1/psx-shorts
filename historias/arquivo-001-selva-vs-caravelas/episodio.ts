import { closeup, crane, detail, follow, full, group, medium, overShoulder, pov, wide } from '../../src/engine/camera/macros';
import { defineEpisode, type Vec3 } from '../../src/episodes/schema';

/**
 * PILOTO — 5 guerreiros de selva vs. 200 colonizadores portugueses. 30 dias na Amazônia.
 * Direção: mostrar cada tática ACONTECENDO; câmera de perto no que a narração cita; POVs (binóculo, mira, guarda).
 *
 * Mapa (x, z):
 *   rio ao norte (z = 45) · acampamento português: barracas dentro da paliçada (centro 0,20) · portão ao sul
 *   trilha da patrulha saindo para o sul (x ≈ 0) · armadilhas em (0,-10), (0.6,-14), (-0.5,-18)
 *   posto de observação (-20,-4) · emboscada (-9,-12) · fogueira escondida (-36,-40) · margem do rio (-36, 33)
 *
 * Esquadrão (move acumula): (-20,-4) → trilha (-3,-12) → emboscada (-9,-12) → borda do acampamento (-8,-1)
 *   → lado leste (8,0) → fogueira (-36,-40) → margem (-36,30) → (-36,33)
 * Guardas: caem na ordem da lista (u0 = leste do portão, u1 = oeste do portão, ...).
 *
 * Câmeras com as macros de `engine/camera` (closeup, pov, group, crane...): enquadram pela altura do
 * personagem, desviam de árvores/modelos e acertam a exposição — este episódio é o banco de testes delas.
 */

const MAP = { pos: [0, 64, -4] as Vec3, look: [0, 0, 2] as Vec3, fov: 55 };
const RING_FACES = [90, 180, 270, 36, 324]; // todos olhando para o centro do anel (fogueira)
const TENTS: [number, number, number][] = [];
for (const z of [14, 20, 26]) for (const x of [-9, -4.5, 4.5, 9]) TENTS.push([x, z, x < 0 ? 90 : -90]);
const LOOK_PT = { head: 1.5, height: [0.92, 1.06] as [number, number], build: [1, 1.2] as [number, number], skin: ['#f0c9a4', '#e3b68c', '#d9a57a'], mustache: 0.8, beard: 0.4, helmet: 1 };

export default defineEpisode({
  id: 'arquivo-001-selva-vs-caravelas',
  title: 'Guerreiros de selva vs. caravelas portuguesas — 30 dias',
  world: {
    ground: 'grass',
    skyDay: '#7d8f7c',
    skyNight: '#020604',
    fogNear: 10,
    fogFar: 90,
    light: 0.75,
    river: { z: 45, width: 26, color: '#4d4a2a' },
    trees: {
      count: 900,
      area: [-150, 150, -150, 95],
      style: 'jungle',
      clear: [
        [-24, 24, 4, 34], // acampamento
        [-3, 3, -24, 4], // trilha
        [-25, -15, -9, 1], // posto de observação
        [-13, -5, -16, 2], // emboscada e rota até o acampamento
        [5, 12, -4, 4], // posição do lado leste
        [-42, -30, -46, -34], // fogueira escondida
      ],
    },
    seed: 11,
  },
  entities: [
    { id: 'nau1', kind: 'ship', pos: [-30, 0, 46], rotY: Math.PI / 2 },
    { id: 'nau2', kind: 'ship', pos: [0, 0, 44], rotY: Math.PI / 2 },
    { id: 'nau3', kind: 'ship', pos: [28, 0, 47], rotY: Math.PI / 2 },
    { id: 'fort', kind: 'palisade', center: [0, 20], radius: 15, gate: 30, gateAt: 180 },
    {
      id: 'acampamento',
      kind: 'camp',
      tents: TENTS,
      fires: [[0, 17], [0, 24]],
      crates: [[-12, 30], [-11, 31.5], [12, 9.5], [11, 11], [-3, 31], [3, 31]],
    },
    // 200 em formação: só no desembarque.
    {
      id: 'pt', kind: 'army', unit: 'conquistador', cols: 20, rows: 10, spacing: 1.2, front: [0, 0, 30], yaw: Math.PI,
      tabard: '#7a1a1a', trim: '#d4b04a', torchEvery: 6,
      look: { ...LOOK_PT, build: [0.95, 1.25], mustache: 0.7, beard: 0.35, helmet: 0.75 },
    },
    // Sentinela do portão: o "rosto" dos portugueses (close-ups e POV noturno). Nunca morre.
    {
      id: 'sentinela', kind: 'army', unit: 'conquistador', cols: 1, rows: 1, front: [3, 0, 9], yaw: Math.PI,
      tabard: '#7a1a1a', trim: '#d4b04a', torchEvery: 1, gore: false,
      look: { head: 1.5, height: [1.02, 1.02], build: [1.18, 1.18], skin: ['#e3b68c'], mustache: 1, beard: 0, helmet: 1 },
    },
    // Guardas espalhados pelo acampamento, olhando para fora. Caem na ordem da lista.
    {
      id: 'guardas', kind: 'army', unit: 'conquistador', cols: 1, rows: 1, yaw: Math.PI, front: [0, 0, 0],
      tabard: '#7a1a1a', trim: '#d4b04a', torchEvery: 1,
      look: LOOK_PT,
      spots: [[7, 7, 180], [-7, 7, 180], [-12.5, 14, 250], [12.5, 14, 110], [-12.5, 26, 290], [12.5, 26, 70], [-5, 33, 0], [5, 33, 0]],
    },
    // Patrulha que sai pela trilha e cai na emboscada.
    {
      id: 'patrulha', kind: 'army', unit: 'conquistador', cols: 2, rows: 4, spacing: 1.3, front: [0, 0, 3], yaw: Math.PI,
      tabard: '#7a1a1a', trim: '#d4b04a', torchEvery: 99, look: LOOK_PT,
    },
    {
      id: 'selva',
      kind: 'squad',
      pos: [-20, 0, -4],
      facing: (40 * Math.PI) / 180,
      camo: '#3f5a2a',
      members: [[-1.6, 0, 0], [0, 0, 1.6], [1.6, 0, 0], [-1.1, 0, -1.5], [1.1, 0, -1.5]],
      look: { head: 1.4 },
      people: [
        { name: 'Cabo Iauaretê', height: 1.06, skin: '#8a5a36', helmet: false, facePaint: true },
        { name: 'Sd. Moraes', height: 0.94, skin: '#5e3a22', helmet: false, facePaint: true, mustache: true },
        { name: 'Sd. Kauã', height: 1.0, skin: '#c9915f', helmet: false, facePaint: true },
        { name: 'Sgt. Bento', height: 1.12, build: 1.18, skin: '#74482a', helmet: false, facePaint: true, beard: true },
        { name: 'Ten. Arara', height: 0.98, skin: '#a06a42', helmet: true, facePaint: true },
      ],
    },
    { id: 'armadilhas', kind: 'traps', spots: [[0, -10], [0.6, -14], [-0.5, -18]] },
    { id: 'fogo', kind: 'campfire', pos: [-36, 0, -40] },
    {
      id: 'fauna',
      kind: 'fauna',
      species: [
        { type: 'arara', count: 12, area: [-40, 40, -30, 30] },
        { type: 'macaco', count: 10, area: [-45, 45, -45, -4] },
        { type: 'jacare', count: 6, area: [-60, 60, 40, 51] },
        { type: 'capivara', count: 5, area: [-50, -40, 32, 35] },
        { type: 'onca', count: 1, area: [40, 40, -20, -20] },
      ],
    },
    { id: 'bombarda', kind: 'impacts', pool: 6 },
    {
      id: 'map',
      kind: 'tactics',
      shapes: {
        camp: { type: 'circle', center: [0, 20], radius: 16, color: 'enemy' },
        trail: { type: 'line', points: [[0, 4], [0, -22]], color: 'enemy' },
        ambush: { type: 'arrow', from: [-12, -13], to: [-2, -12] },
        night: { type: 'arrow', from: [-9, -10], to: [-8, 1], bend: 3 },
        night2: { type: 'arrow', from: [-6, -2], to: [8, 0], bend: -3 },
        fade: { type: 'arrow', from: [8, 0], to: [-30, -34], bend: 8, color: 'neutral' },
        hide: { type: 'circle', center: [-36, -40], radius: 4, color: 'neutral' },
      },
    },
  ],
  hud: {
    bars: [
      { stat: 'food', label: 'MANTIMENTOS (PT)', color: '#d4b04a' },
      { stat: 'health', label: 'SAÚDE (PT)', color: '#c9605a' },
    ],
    counters: ['PORTUGUESES {ptn}', 'SELVA {selva.count}'],
  },
  // Gancho: os dois primeiros segundos já mostram o confronto, como na capa.
  hook: { title: '5 vs 200', subtitle: 'GUERREIROS DE SELVA × PORTUGUESES', tagline: '30 DIAS NA AMAZÔNIA', duration: 3.4 },
  // Marca do canal: vinheta na abertura e cartão final por cima dos últimos segundos.
  brand: { archive: 1, intro: true, endCard: { duration: 3.5 } },
  audio: {
    provider: 'local',
    voice: 'narrador',
    ref: 'vozes-sinteticas/narrador-B-william.wav',
    exaggeration: 0.4,
    rate: '+0%',
    pitch: '+0Hz',
    pad: 0.35,
  },
  beats: [
    // ── GANCHO ───────────────────────────────────────────────
    {
      duration: 4,
      caption: 'Cinco guerreiros de selva contra duzentos portugueses. Trinta dias na Amazônia.',
      mood: 'epic',
      env: { night: 0.1, fog: 0.2, music: 0.45 },
      stats: { food: 100, health: 100, ptn: 200 },
      sfx: [{ sound: 'boom', at: 0.1 }],
      actions: { pt: { hidden: true }, sentinela: { hidden: true }, guardas: { hidden: true }, patrulha: { hidden: true }, selva: { pose: 'prone' }, nau1: { offset: [60, 0] }, nau2: { offset: [70, 0] }, nau3: { offset: [80, 0] } },
      camera: { from: { look: 'nau2.sail', orbit: { dist: 9, yaw: 80, height: -1 }, fov: 40 }, to: { look: 'nau2', orbit: { dist: 34, yaw: 70, height: 3 }, fov: 50 } },
    },
    // ── DESEMBARQUE ──────────────────────────────────────────
    {
      duration: 4,
      label: 'DIA 1',
      caption: 'As caravelas chegam com arcabuzes, armaduras e canhões.',
      mood: 'tense',
      env: { fog: -0.3, music: 0.5 },
      sfx: [{ sound: 'horn', at: 0.4, gain: 0.6 }],
      actions: { patrulha: { hidden: true }, guardas: { hidden: true } },
      camera: { from: { pos: [-26, 16, 58], look: [0, 0, 24] }, to: { pos: [-18, 11, 50], look: [0, 0, 22] }, shake: 0.03 },
    },
    // ── LADO PORTUGUÊS: arcabuz e armadura (já com o acampamento montado ao fundo) ──
    {
      duration: 4.5,
      card: { title: 'Lado português · Armas', text: 'Arcabuz lento, armadura pesada' },
      caption: 'Eles montam acampamento. O arcabuz dá um tiro por minuto, e a armadura de aço vira um forno na selva.',
      mood: 'calm',
      env: { fog: 0, music: 0.4 },
      actions: { pt: { hidden: true }, patrulha: { hidden: true }, acampamento: { built: 1 } },
      camera: {
        from: detail('sentinela.hero.weapon', 1.1, { yaw: 215 }),
        to: closeup('sentinela.hero', { shot: 'bust', side: 15 }),
        shake: 0.03,
      },
    },
    // ── RECONHECIMENTO (de fora) ─────────────────────────────
    {
      duration: 4.5,
      label: 'DIA 2',
      card: { title: 'Técnica de selva · Reconhecimento', text: 'Observar antes de atacar' },
      caption: 'Primeiro, observar. Dois dias deitados na mata.',
      mood: 'whisper',
      env: { fog: 0.15, music: 0.3 },
      actions: { pt: { hidden: true }, patrulha: { hidden: true }, selva: { poses: ['proneBinoculars', 'prone', 'prone', 'prone', 'prone'] } },
      camera: {
        // Os cinco deitados na mata e, por cima do ombro do observador, o acampamento lá longe.
        from: group('selva', { yaw: 220, tilt: 35 }),
        to: overShoulder('selva.m0', 'acampamento', { dist: 1.4, height: 0.45, fov: 34 }),
      },
    },
    // ── POV DO BINÓCULO ──────────────────────────────────────
    {
      duration: 5,
      overlay: 'binoculars',
      caption: 'Pelo binóculo: doze barracas, oito guardas, e a troca de guarda sempre à meia-noite.',
      mood: 'whisper',
      env: { fog: -0.4, music: 0.3 },
      actions: { pt: { hidden: true }, patrulha: { hidden: true } },
      camera: {
        from: pov('selva.m0', 'acampamento', { kind: 'binoculars', fit: 12 }),
        to: pov('selva.m0', 'guardas.u1.head', { kind: 'binoculars', fit: 3.5 }),
        shake: 0.04,
      },
    },
    // ── CAMUFLAGEM ───────────────────────────────────────────
    {
      duration: 4.5,
      card: { title: 'Técnica de selva · Camuflagem', text: 'Invisível a 5 metros' },
      caption: 'Lama, folhas e pintura no rosto. A cinco metros, ninguém vê o esquadrão.',
      mood: 'whisper',
      env: { fog: 0.25, music: 0.3 },
      actions: { pt: { hidden: true }, patrulha: { hidden: true }, selva: { pose: 'crouch' } },
      camera: {
        from: closeup('selva.m1', { shot: 'face', side: 20 }),
        to: group('selva', { yaw: 75, tilt: 12 }),
      },
    },
    // ── ATÉ A TRILHA ─────────────────────────────────────────
    {
      duration: 4,
      label: 'DIA 3',
      caption: 'No terceiro dia, eles vão até a trilha que as patrulhas usam para sair do acampamento.',
      mood: 'tense',
      env: { fog: 0.2, music: 0.4 },
      actions: { pt: { hidden: true }, patrulha: { hidden: true }, selva: { pose: 'walk', move: [17, -8] }, map: { show: ['trail'] } },
      camera: { from: { look: 'selva', orbit: { dist: 10, yaw: 300, height: 4 }, fov: 45 }, to: { look: 'selva', orbit: { dist: 9, yaw: 330, height: 3.5 }, fov: 45 } },
    },
    // ── ARMADILHAS ───────────────────────────────────────────
    {
      duration: 5.5,
      card: { title: 'Técnica de selva · Armadilhas', text: 'Estacas no fundo, galhos por cima' },
      caption: 'E cavam armadilhas: buracos com estacas no fundo, cobertos com galhos e folhas.',
      mood: 'calm',
      env: { fog: 0.2, music: 0.4 },
      actions: {
        pt: { hidden: true },
        patrulha: { hidden: true },
        selva: { poses: ['crouchAim', 'dig', 'crouch', 'dig', 'crouchAim'], faces: [0, 90, 180, 90, 270] },
        armadilhas: { dug: [0, 1], covered: [0, 1] },
      },
      camera: {
        from: group('selva', { yaw: 210, tilt: 35 }),
        to: detail('armadilhas', 3.5, { yaw: 130, tilt: 40 }),
      },
    },
    // ── A PATRULHA SAI ───────────────────────────────────────
    {
      duration: 5,
      label: 'DIA 6',
      caption: 'Uma patrulha portuguesa sai pela trilha para caçar o esquadrão.',
      mood: 'tense',
      env: { fog: 0.2, music: 0.6 },
      actions: { pt: { hidden: true }, patrulha: { speed: -2 }, selva: { pose: 'walk', move: [-6, 0] } },
      camera: { from: { look: 'patrulha.front', orbit: { dist: 9, yaw: 200, height: 2 }, fov: 42 }, to: { look: 'patrulha.front', orbit: { dist: 7, yaw: 220, height: 1.6 }, fov: 40 } },
    },
    // ── EMBOSCADA ────────────────────────────────────────────
    {
      duration: 5.5,
      caption: 'O primeiro cai na armadilha. E o esquadrão, deitado na mata, termina o serviço em silêncio.',
      mood: 'tense',
      env: { fog: 0.15, music: 0.85 },
      stats: { ptn: [200, 192] },
      sfx: [{ sound: 'impact', at: 0.4 }],
      actions: {
        pt: { hidden: true },
        patrulha: { speed: -0.6 },
        armadilhas: { sprung: [0, 1] },
        // Tiro mirado: cada disparo tem alvo; 1 tiro → 1 queda (às vezes 2–3). Mortes saem da agenda de combate.
        selva: { pose: 'proneAim', face: 90, firing: true, silent: true, engage: 'patrulha', kills: 8, cadence: 1.6, delay: 0.9 },
      },
      camera: {
        from: detail('armadilhas', 7, { yaw: 100, tilt: 35 }),
        to: group('selva', { yaw: 80, tilt: 25 }),
      },
    },
    // ── ESTRATÉGIA ───────────────────────────────────────────
    {
      duration: 4.5,
      card: { title: 'Estratégia', text: 'Bater e sumir' },
      caption: 'A regra é bater e sumir. Nunca atacar duas vezes do mesmo lugar.',
      mood: 'tense',
      env: { night: 0.3, fog: -1.2, music: 0.6 },
      sfx: [{ sound: 'radio', at: 0 }],
      actions: { pt: { hidden: true }, patrulha: { hidden: true }, map: { show: ['camp', 'trail', 'ambush', 'night', 'night2', 'fade', 'hide'] }, fauna: { show: [] }, selva: { pose: 'crouch' } },
      camera: { from: MAP, to: { ...MAP, pos: [0, 56, 0] }, shake: 0.02 },
    },
    // ── NOITE 9: RASTEJANDO ──────────────────────────────────
    {
      duration: 5,
      label: 'NOITE 9',
      caption: 'À noite, eles rastejam até a borda do acampamento.',
      mood: 'whisper',
      env: { night: 1, nv: 1, fog: 0.1, music: 0.7 },
      actions: { pt: { hidden: true }, patrulha: { hidden: true }, selva: { pose: 'crawl', move: [1, 11] } },
      camera: { from: { look: 'selva.m1', orbit: { dist: 5, yaw: 200, height: 2 }, fov: 42 }, to: { look: 'selva.m1', orbit: { dist: 5.5, yaw: 170, height: 2.3 }, fov: 42 } },
    },
    // ── POV DA MIRA ──────────────────────────────────────────
    {
      duration: 5,
      overlay: 'scope',
      caption: 'Na mira, o guarda que acabou de assumir o turno.',
      mood: 'whisper',
      env: { night: 1, nv: 1, music: 0.8 },
      stats: { ptn: 191 },
      actions: { pt: { hidden: true }, patrulha: { hidden: true }, selva: { pose: 'proneAim', face: 45, firing: true, silent: true, target: 'guardas.u0.head', shooters: [2], delay: 2.2 } },
      camera: { from: pov('selva.m2', 'guardas.u0.head', { kind: 'scope' }), to: pov('selva.m2', 'guardas.u0', { kind: 'scope' }), shake: 0.02 },
    },
    // ── POV DE UM PORTUGUÊS ──────────────────────────────────
    {
      duration: 5.5,
      caption: 'Do lado português: só um estalo no escuro... e o companheiro do lado cai.',
      mood: 'whisper',
      env: { night: 1, nv: 0, music: 0.5 },
      stats: { ptn: 190 },
      sfx: [{ sound: 'riser', at: 3.5, gain: 0.6 }],
      actions: {
        pt: { hidden: true }, patrulha: { hidden: true }, guardas: { torches: true },
        selva: { pose: 'proneAim', face: 10, firing: true, silent: true, target: 'guardas.u1.head', shooters: [2], delay: 2.4 },
      },
      camera: { from: pov('sentinela.hero', 'guardas.u1', { fit: 6 }), to: pov('sentinela.hero', 'guardas.u1', { fit: 3.2 }), shake: 0.12 },
    },
    // ── TODA NOITE ───────────────────────────────────────────
    {
      duration: 4,
      label: 'NOITE 12',
      caption: 'E eles fazem isso toda noite. Cada vez de um lado diferente.',
      mood: 'tense',
      env: { night: 1, nv: 1, music: 0.7 },
      stats: { ptn: 188 },
      actions: { pt: { hidden: true }, patrulha: { hidden: true }, guardas: { torches: true }, selva: { pose: 'proneAim', face: 345, firing: true, silent: true, target: 'guardas.u2', shooters: [1], delay: 1.4 } },
      // De dentro do acampamento: o guarda vigiando a mata escura (o perigo vem de lá).
      camera: { from: medium('guardas.u2', { side: 150, tilt: 10 }), to: full('guardas.u2', { side: 120, tilt: 15 }) },
    },
    {
      duration: 4,
      label: 'NOITE 15',
      caption: 'O acampamento passa a noite acordado. E mesmo assim, de manhã, falta mais um.',
      mood: 'tense',
      env: { night: 1, nv: 1, music: 0.75 },
      stats: { ptn: 186 },
      actions: { pt: { hidden: true }, patrulha: { hidden: true }, guardas: { torches: true }, selva: { pose: 'proneAim', face: 340, move: [16, 1], firing: true, silent: true, target: 'guardas.u3', shooters: [2], delay: 3 } },
      camera: { from: full('guardas.u3', { side: -150, tilt: 12 }), to: wide('acampamento', { dist: 16, yaw: 160, height: 6, fov: 45 }) },
    },
    // ── REAÇÃO PORTUGUESA ────────────────────────────────────
    {
      duration: 5,
      label: 'DIA 16',
      card: { title: 'Lado português · Reação', text: 'Paliçada e bombardeio na mata' },
      caption: 'Os portugueses erguem uma paliçada e bombardeiam a mata. Mas o esquadrão já está longe dali.',
      mood: 'urgent',
      env: { night: 0, nv: 0, fog: 0.1, music: 0.85 },
      stats: { food: [100, 70], health: [96, 85] },
      actions: { pt: { hidden: true }, patrulha: { hidden: true }, fort: { built: [0, 1] }, bombarda: { target: [-10, 0, -4], rate: 1.1, spread: 14 }, selva: { pose: 'run', move: [-44, -40] } },
      camera: { from: wide([0, 2, 6], { dist: 14, yaw: 150, height: 5, fov: 45 }), to: wide([-10, 1, -4], { dist: 16, yaw: 60, height: 8, fov: 48 }) },
    },
    // ── SOBREVIVÊNCIA ────────────────────────────────────────
    {
      duration: 5.5,
      label: 'DIA 18',
      card: { title: 'Técnica de selva · Sobrevivência', text: 'Fogo sem fumaça, comida da mata' },
      caption: 'Fogueira sem fumaça, num buraco no chão. Água fervida, peixe e mandioca. Eles vivem da floresta.',
      mood: 'calm',
      env: { night: 0.55, fog: 0.3, music: 0.35 },
      actions: { pt: { hidden: true }, patrulha: { hidden: true }, fort: { built: 1 }, fogo: { lit: 1 }, selva: { pose: 'sit', faces: RING_FACES } },
      camera: {
        from: { look: 'fogo', orbit: { dist: 3.6, yaw: 160, height: 1.3 }, fov: 36 },
        to: { look: 'fogo', orbit: { dist: 7, yaw: 200, height: 3 }, fov: 42 },
      },
    },
    // ── PERIGOS DA SELVA ─────────────────────────────────────
    {
      duration: 5,
      card: { title: 'Perigos da selva', text: 'Jacaré, onça e cobra' },
      caption: 'Para quem não conhece a floresta, ela mata: jacarés no rio, onças à noite, cobras no chão.',
      mood: 'tense',
      env: { night: 0, fog: 0.1, music: 0.5 },
      actions: { pt: { hidden: true }, patrulha: { hidden: true }, fort: { built: 1 }, fogo: { lit: 0 }, selva: { pose: 'walk', move: [0, 30] } },
      camera: { from: { look: 'fauna.jacare', orbit: { dist: 11, yaw: 190, height: 4 }, fov: 36 }, to: { look: 'fauna.jacare', orbit: { dist: 8.5, yaw: 175, height: 3 }, fov: 34 } },
    },
    // ── DOENÇA NO ACAMPAMENTO ────────────────────────────────
    {
      duration: 5,
      label: 'DIA 20',
      checkpoint: true,
      caption: 'No acampamento, a comida apodrece. Febre e malária derrubam mais homens que as balas.',
      mood: 'calm',
      score: 'sad',
      env: { fog: 0.35, music: 0.45 },
      stats: { food: [70, 15], health: [85, 35], ptn: [186, 150] },
      actions: { pt: { hidden: true }, patrulha: { hidden: true }, fort: { built: 1 }, selva: { pose: 'walk', move: [0, 40] } },
      camera: {
        from: closeup('sentinela.hero', { side: 10 }),
        to: wide('acampamento', { dist: 18, yaw: 200, height: 9, fov: 45 }),
      },
    },
    // ── RETIRADA ─────────────────────────────────────────────
    {
      duration: 4.5,
      label: 'DIA 27',
      caption: 'Doentes e cercados, os portugueses desmontam tudo e voltam para as caravelas.',
      mood: 'tense',
      env: { fog: 0.25, music: 0.6 },
      stats: { health: [35, 20] },
      actions: { pt: { hidden: true }, patrulha: { hidden: true }, guardas: { hidden: true }, fort: { built: 1 }, acampamento: { built: 0 }, sentinela: { speed: 3 }, selva: { pose: 'idle', face: 0 } },
      camera: { from: follow('sentinela.hero', { dist: 9, yaw: 230, height: 3 }), to: wide('nau2', { dist: 30, yaw: 200, height: 6 }) },
    },
    // ── FINAL ────────────────────────────────────────────────
    {
      duration: 5,
      label: 'DIA 30',
      caption: 'Trinta dias. Cinco guerreiros. Nenhuma baixa.',
      mood: 'epic',
      env: { fog: 0.2, music: 0.7 },
      actions: {
        fort: { built: 1 },
        pt: { hidden: true }, sentinela: { hidden: true }, patrulha: { hidden: true }, guardas: { hidden: true },
        selva: { pose: 'idle', face: 20, move: [0, 3] },
        nau1: { offset: [0, -60] }, nau2: { offset: [0, -70] }, nau3: { offset: [0, -80] },
      },
      // Os cinco de frente, de costas para o rio por onde as caravelas foram embora.
      camera: { from: group('selva', { yaw: 20, tilt: 10 }), to: group('selva', { yaw: 50, tilt: 6, fov: 36 }) },
    },
    // ── POR QUE VENCERAM ─────────────────────────────────────
    {
      duration: 6,
      card: { title: 'Por que venceram', text: 'Terreno, silêncio e floresta' },
      caption: 'Eles venceram porque conheciam o terreno, se moviam sem ser vistos e viviam da floresta. E aí, quem vence de verdade? Comenta.',
      mood: 'epic',
      env: { fog: -0.4, music: [0.7, 0.2] },
      sfx: [{ sound: 'boom', at: 5.4 }],
      actions: {
        fort: { built: 1 },
        pt: { hidden: true }, sentinela: { hidden: true }, patrulha: { hidden: true }, guardas: { hidden: true },
        selva: { pose: 'signal', face: 20 },
        nau1: { offset: [-60, -100] }, nau2: { offset: [-70, -110] }, nau3: { offset: [-80, -120] },
      },
      // Grua final: sobe por cima do rio, sempre olhando os cinco (nada de terminar em quadro vazio).
      camera: crane('selva', { yaw: 20, startDist: 7, endDist: 16, endHeight: 13 }),
    },
  ],
});
