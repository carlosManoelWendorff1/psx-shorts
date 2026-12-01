import { z } from 'zod';

/**
 * Formato de um episódio (roteiro). Tudo que muda de um vídeo para outro mora aqui:
 * mundo, entidades, HUD, áudio e a sequência de "beats" (cenas). O motor só lê esses dados.
 */

/** Tratamento da voz depois do TTS (ver `audio.fx`). */
export const VoiceFx = z.object({ pitch: z.number().default(0), warmth: z.number().default(0), tempo: z.number().default(1) });

export const Vec3 = z.tuple([z.number(), z.number(), z.number()]);
export type Vec3 = z.infer<typeof Vec3>;
export const Vec2 = z.tuple([z.number(), z.number()]);
export type Vec2 = z.infer<typeof Vec2>;

/** Um número fixo, ou [início, fim] interpolado ao longo do beat. */
export const Range = z.union([z.number(), z.tuple([z.number(), z.number()])]);
export type Range = z.infer<typeof Range>;

/** Posição fixa [x,y,z] ou âncora de entidade: "army.front", "squad", "jeep". */
export const Target = z.union([Vec3, z.string()]);
export type Target = z.infer<typeof Target>;

export const Ease = z.enum(['linear', 'in', 'out', 'inOut']);
export type Ease = z.infer<typeof Ease>;

export const CamKey = z
  .object({
    /**
     * Posição da câmera: fixa [x,y,z], ou uma âncora (POV: "selva.m0.eyes" = olhos do soldado).
     * Ou use `orbit` para ficar em volta do alvo (bom para close-ups).
     */
    pos: Target.optional(),
    look: Target,
    /** Câmera a `dist` metros do alvo, no ângulo `yaw` (graus; 0 = do lado +z) e `height` acima. */
    orbit: z.object({ dist: z.number(), yaw: z.number().default(0), height: z.number().default(0.3) }).optional(),
    fov: z.number().default(50),
    /**
     * Enquadramento automático de um personagem (use as macros de `engine/camera`): a distância sai
     * da altura do personagem e do fov, para nunca cortar a cabeça. `side` = graus a partir da frente
     * do rosto (0 = de frente, 90 = perfil); `yaw` fixa o ângulo no mundo; `tilt` = graus acima do olhar.
     */
    frame: z
      .object({
        shot: z.enum(['face', 'head', 'bust', 'waist', 'full', 'group', 'object']).default('bust'),
        side: z.number().default(25),
        yaw: z.number().optional(),
        tilt: z.number().default(6),
        /** Força a distância (m). */
        dist: z.number().optional(),
        /** Tamanho do assunto (m) para `object`/`group` (altura que deve caber no quadro). */
        size: z.number().optional(),
      })
      .optional(),
    /**
     * Primeira pessoa (com `pos` = "<dono>.eyes"): ignora o corpo do dono, enxerga além do mato da frente
     * e, com `fit`, ajusta o fov para o alvo ocupar `fit` metros na altura do quadro.
     */
    pov: z
      .object({
        fit: z.number().optional(),
        /** Sobe o olho (m) — deitado no chão, o mato tapa tudo. */
        lift: z.number().default(0.15),
        /** Nada a menos de `clear` metros do olho é desenhado (cabeça, binóculo e arma do dono). */
        clear: z.number().default(1.2),
      })
      .optional(),
    /** Por cima do ombro: câmera atrás de `from`, olhando para `look`. */
    over: z
      .object({ from: Target, dist: z.number().default(1.6), side: z.number().default(0.6), height: z.number().default(0.35) })
      .optional(),
    /** Plano de corte próximo (m). */
    near: z.number().optional(),
    /** Exposição deste plano (1 = normal; 1.6 = mais claro). Multiplica a do ambiente. */
    exposure: z.number().optional(),
  })
  .refine((k) => k.pos || k.orbit || k.frame || k.over, { message: 'câmera precisa de `pos`, `orbit`, `frame` ou `over`' });
export type CamKey = z.infer<typeof CamKey>;

export const SoundName = z.enum(['portal', 'explosion', 'horn', 'whoosh', 'impact', 'radio', 'riser', 'boom', 'cannonBoom', 'bigExplosion', 'roar', 'punch', 'bell']);
export type SoundName = z.infer<typeof SoundName>;

export const Mood = z.enum(['calm', 'tense', 'urgent', 'whisper', 'epic']);
export type Mood = z.infer<typeof Mood>;

/** Ambiente sonoro (camada contínua): selva, cidade à noite, campo aberto com vento, mar (praia/ilha), ou nada. */
export const AmbienceBed = z.enum(['jungle', 'town', 'field', 'sea', 'none']);
export type AmbienceBed = z.infer<typeof AmbienceBed>;

/** Seção da trilha: calma, tensão, ação, épica, triste, ou silêncio. */
export const ScoreSection = z.enum(['calm', 'tension', 'action', 'epic', 'sad', 'none']);
export type ScoreSection = z.infer<typeof ScoreSection>;

/** Uma voz: serviço + id da voz + ajustes. */
export const VoiceSpec = z.object({
  provider: z.enum(['edge', 'elevenlabs', 'local']).optional(),
  /** Edge: nome da voz. ElevenLabs: voice id. Local: um nome livre (a voz vem de `ref`). */
  voice: z.string(),
  /** Local (Chatterbox): áudio de referência (~10 s, .wav) que a voz imita. Caminho relativo ao projeto. */
  ref: z.string().optional(),
  /** Local: quanta emoção (0.25 = contida, 0.5 = normal, 1 = exagerada). Se ausente, vem do `mood`. */
  exaggeration: z.number().optional(),
  /** Pós-processamento da voz: `pitch` em semitons (-2 = mais grave), `warmth` = reforço de graves em dB, `tempo` = velocidade (1.15 = 15% mais rápida, sem mudar o tom). Com fx, o silêncio nas pontas de cada fala é cortado. */
  fx: VoiceFx.optional(),
  rate: z.string().optional(),
  pitch: z.string().optional(),
});
export type VoiceSpec = z.infer<typeof VoiceSpec>;

export const Beat = z.object({
  /** Duração em segundos (mínima: se a narração for mais longa, o beat estica sozinho). */
  duration: z.number().positive(),
  /** Título grande do beat (ex.: "DIA 1"). */
  label: z.string().optional(),
  /** Legenda na tela. */
  caption: z.string().default(''),
  /** Texto falado pela narração. Se ausente, usa a legenda. "" = sem narração neste beat. */
  narration: z.string().optional(),
  /** Faixa fixa "OBJETIVO: ..." no topo. Herda do beat anterior; "" esconde. */
  objective: z.string().optional(),
  /**
   * Card de estratégia: um RÓTULO curto, não a frase da narração (a legenda continua falando).
   * `title` = categoria ("Técnica de selva · Armadilhas"); `text` = no máximo ~6 palavras ("Estacas no fundo, galhos por cima").
   * Com card, o painel de status some e o título grande sai mais cedo (no máximo 2 camadas de texto).
   */
  card: z.object({ title: z.string(), text: z.string() }).optional(),
  /** Máscara de visão em primeira pessoa: binóculo, luneta/mira ou nenhuma. */
  overlay: z.enum(['binoculars', 'scope']).optional(),
  /** Mostra o painel de status (munição, inimigos...). Padrão: só em beats com `label`. */
  checkpoint: z.boolean().optional(),
  camera: z.object({
    from: CamKey,
    to: CamKey.optional(),
    ease: Ease.default('inOut'),
    /** Tremor de câmera na mão. 0 = parada. */
    shake: z.number().default(0.08),
    /** Desvia de árvores, mato e modelos entre a câmera e o alvo (aproxima, contorna ou sobe). */
    avoid: z.boolean().default(true),
  }),
  /** Ambiente. Valores ausentes herdam do beat anterior. */
  env: z
    .object({
      night: Range.optional(),
      fog: Range.optional(),
      /** Intensidade da trilha 0..1. */
      music: Range.optional(),
      /** Cinza caindo do céu, 0..1. */
      ash: Range.optional(),
      /** Dessaturação da imagem, 0..1 (1 = preto e branco). */
      desat: Range.optional(),
      /** Visão noturna verde, 0..1. */
      nv: Range.optional(),
      /** Exposição da cena (1 = normal). A noite já ganha compensação automática; isto ajusta por cima. */
      exposure: Range.optional(),
      /** "Noite de cinema": luar azulado mínimo para a noite ficar legível, 0..1 (padrão 1). */
      moon: Range.optional(),
    })
    .default({}),
  /** Números livres do roteiro (munição, combustível...). Herdam do beat anterior. */
  stats: z.record(z.string(), Range).default({}),
  /** Ordens para cada entidade, por id. Cada tipo de entidade valida as suas. */
  actions: z.record(z.string(), z.record(z.string(), z.unknown())).default({}),
  /** Sons pontuais: { at: segundos dentro do beat, sound }. */
  sfx: z.array(z.object({ at: z.number().default(0), sound: SoundName, gain: z.number().default(1) })).default([]),
  /** Voz diferente neste beat (ex.: fala de um personagem). */
  voice: z.object({ name: z.string().optional(), rate: z.string().optional(), pitch: z.string().optional() }).optional(),
  /** Quem fala neste beat: uma chave de `audio.cast` (ex.: "baiano"). Sem isso, fala o narrador. */
  speaker: z.string().optional(),
  /** Clima da fala: muda velocidade, tom e volume. Também escolhe a seção da trilha (se `score` faltar). */
  mood: Mood.optional(),
  /** Seção da trilha neste beat. Sem isso: vem do `mood` e de `env.music`. */
  score: ScoreSection.optional(),
  /**
   * Ajustes do ambiente sonoro neste beat (valores ausentes herdam do beat anterior):
   * `bed` troca o bioma, `rain` = chuva fina 0..1, `river` = rio perto 0..1 só neste beat (sem isso, estimado pela câmera),
   * `level` = volume do ambiente (1 = normal, 0 = mudo).
   */
  ambience: z
    .object({ bed: AmbienceBed.optional(), rain: Range.optional(), river: Range.optional(), level: Range.optional() })
    .optional(),
  /** Preenchido pelo gerador de voz: duração da fala deste beat. */
  voiceDuration: z.number().optional(),
});
export type Beat = z.infer<typeof Beat>;

export const Psx = z
  .object({
    /** Resolução vertical interna (o PS1 rodava em 240–480). */
    height: z.number().int().default(560),
    /** Força do "tremor" dos vértices: 1 = encaixa em cada pixel; menor = mais tremido. */
    jitter: z.number().default(0.85),
    /** Bits por canal de cor (PS1 = 5). */
    colorBits: z.number().int().min(2).max(8).default(6),
    dither: z.number().default(0.6),
    grain: z.number().default(0.03),
    chroma: z.number().default(0.3),
    vignette: z.number().default(0.4),
  })
  .default({});

export const World = z
  .object({
    ground: z.enum(['grass', 'dirt', 'snow', 'sand', 'ash']).default('grass'),
    size: z.number().default(320),
    skyDay: z.string().default('#8ea3ad'),
    skyNight: z.string().default('#04060b'),
    fogNear: z.number().default(20),
    fogFar: z.number().default(130),
    hills: z.array(z.object({ pos: Vec3, radius: z.number(), height: z.number() })).default([]),
    trees: z
      .object({
        count: z.number().int(),
        /** [xMin, xMax, zMin, zMax] */
        area: z.tuple([z.number(), z.number(), z.number(), z.number()]),
        /** pine = pinheiros; jungle = selva (copas largas, palmeiras e mato baixo). */
        style: z.enum(['pine', 'jungle']).default('pine'),
        /** Retângulos [xMin, xMax, zMin, zMax] sem árvores (clareiras). */
        clear: z.array(z.tuple([z.number(), z.number(), z.number(), z.number()])).default([]),
      })
      .optional(),
    /** Rio ao longo do eixo x, centrado em z. */
    river: z.object({ z: z.number(), width: z.number(), color: z.string().default('#4a4a2c') }).optional(),
    /** Pedras / ruínas espalhadas. */
    rocks: z
      .object({ count: z.number().int(), area: z.tuple([z.number(), z.number(), z.number(), z.number()]) })
      .optional(),
    /**
     * Ilha cercada de mar (ver env/islandShape.ts): praia de areia, faixa molhada, espuma na beira,
     * água rasa mais clara, enseada, palmeiras e pedras. O terreno sobe para o interior.
     */
    island: z
      .object({
        /** Centro da ilha [x, z]. */
        center: Vec2.default([0, 0]),
        /** Raio médio da linha da praia (m). */
        radius: z.number().default(70),
        /** Altura máxima do interior (m). */
        height: z.number().default(14),
        /** Largura da faixa de areia (m). */
        beach: z.number().default(14),
        /** Enseada: direção (graus, 0 = +z, como `orbit.yaw`), abertura (graus) e quanto entra na ilha (m). */
        cove: z.object({ angle: z.number().default(0), width: z.number().default(80), depth: z.number().default(28) }).optional(),
        /** Platôs planos (ex.: onde fica o forte): centro, raio e altura (padrão: a do terreno no centro). */
        plateaus: z.array(z.object({ x: z.number(), z: z.number(), radius: z.number(), height: z.number().optional() })).default([]),
        /** Profundidade máxima do mar (m). */
        seaDepth: z.number().default(8),
        palms: z.number().int().default(110),
        rocks: z.number().int().default(40),
        /** Cores do mar fundo e da água rasa perto da praia. */
        sea: z.string().default('#1d4f6e'),
        shallow: z.string().default('#3fa3a0'),
      })
      .optional(),
    seed: z.number().int().default(1),
    /** Multiplicador da luz do sol/céu (ex.: 0.6 embaixo da copa da selva). */
    light: z.number().default(1),
  })
  .default({});

/**
 * Aparência dos personagens (caricata). Cada soldado sorteia seus traços dentro destas faixas,
 * de forma determinística (o mesmo episódio sempre gera as mesmas pessoas).
 */
export const Look = z
  .object({
    /** Faixa de altura (1 = normal). */
    height: z.tuple([z.number(), z.number()]).default([0.94, 1.08]),
    /** Faixa de porte/largura (1 = normal). */
    build: z.tuple([z.number(), z.number()]).default([0.92, 1.12]),
    /** Tamanho da cabeça (caricatura): 1 = realista, 1.4 = cabeçudo. */
    head: z.number().default(1.35),
    skin: z.array(z.string()).default(['#e3b68c', '#c9915f', '#a06a42', '#74482a', '#f0c9a4']),
    hair: z.array(z.string()).default(['#1c140d', '#3b2616', '#5a3a1e', '#141414', '#7a5a34']),
    /** Chances (0..1) de cada traço. */
    beard: z.number().default(0),
    mustache: z.number().default(0),
    facePaint: z.number().default(0),
    helmet: z.number().default(1),
    /** Tapa-olho e brinco (piratas). */
    patch: z.number().default(0),
    earring: z.number().default(0),
  })
  .default({});
export type Look = z.infer<typeof Look>;

/** Traços fixos de uma pessoa específica (o que faltar é sorteado pelo `look`). */
export const Person = z.object({
  name: z.string().optional(),
  height: z.number().optional(),
  build: z.number().optional(),
  skin: z.string().optional(),
  hair: z.string().optional(),
  beard: z.boolean().optional(),
  mustache: z.boolean().optional(),
  facePaint: z.boolean().optional(),
  helmet: z.boolean().optional(),
  patch: z.boolean().optional(),
  earring: z.boolean().optional(),
});
export type Person = z.infer<typeof Person>;

export const ArmyDef = z.object({
  id: z.string(),
  kind: z.literal('army'),
  /**
   * Tipo de soldado: infantaria/cavalaria/arqueiros medievais (rígidos), conquistador português e pirata (articulados),
   * e `civil`: homem comum desarmado (camiseta colorida, jeans, tênis, boné às vezes), articulado.
   */
  unit: z.enum(['infantry', 'cavalry', 'archers', 'conquistador', 'pirate', 'civil']).default('infantry'),
  /** Colunas da formação (ignorado com `spots`). */
  cols: z.number().int().positive(),
  /** Fileiras da formação (ignorado com `spots`). */
  rows: z.number().int().positive(),
  /** Espaço entre soldados. Padrão: 1.4 (infantaria) / 2.4 (cavalaria). */
  spacing: z.number().optional(),
  /** Centro da primeira fileira. O exército olha para +z. */
  front: Vec3,
  /** Cor principal da roupa (gibão, colete do pirata, estandarte). */
  tabard: z.string().default('#6e1212'),
  /** Cor de detalhe (faixa, acabamento). */
  trim: z.string().default('#b8932a'),
  /** Um estandarte a cada N soldados (0 = nenhum). */
  bannerEvery: z.number().int().default(0),
  /** Uma tocha a cada N soldados (acesa à noite). */
  torchEvery: z.number().int().default(7),
  /** Para onde os soldados olham (radianos, 0 = +z). Só visual: a marcha continua em z. */
  yaw: z.number().default(0),
  look: Look,
  /** Soldados soltos em posições fixas [x, z] ou [x, z, olhandoPara°] em vez da formação (ex.: guardas). Caem na ordem da lista. */
  spots: z.array(z.array(z.number()).min(2).max(3)).optional(),
  /** Altura absoluta dos pés (ex.: convés de um navio) em vez do chão. */
  elevation: z.number().optional(),
  /** Soldados só aparecem quando passam deste z (saindo de um portal). */
  emergeAt: z.number().optional(),
  /** Poça de sangue sob quem cai. */
  gore: z.boolean().default(true),
});
export type ArmyDef = z.infer<typeof ArmyDef>;

export const SquadDef = z.object({
  id: z.string(),
  kind: z.literal('squad'),
  /** Origem do grupo. Os membros ficam no chão (y do membro = altura acima do terreno). */
  pos: Vec3,
  /** Posições relativas a `pos` (y = altura acima do chão). */
  members: z.array(Vec3).min(1),
  /** Rotação em Y (radianos). 0 = olha para +z; π = olha para -z. */
  facing: z.number().default(Math.PI),
  camo: z.string().default('#4b5320'),
  /**
   * Equipamento: `selva` (camuflado, chapéu/capacete, mochila), `tatico` (farda preta, colete, capacete com visão noturna,
   * fuzil com supressor e luneta), e lutadores desarmados (comédia): `civil` (camiseta da cor `camo`), `pelado` (cueca e
   * tarja de censura pixelada) e `boxe` (calção da cor `camo`, luvas). Lutadores usam as poses guard, jab, brawl, grapple, flex.
   */
  kit: z.enum(['selva', 'tatico', 'civil', 'pelado', 'boxe']).default('selva'),
  /** Texto de identificação na farda (kit tático): faixa nas costas e tarja no peito. Só texto, nunca brasões oficiais. */
  patch: z.string().optional(),
  /** Começa escondido; aparece em beats com `hidden: false`. */
  defaultHidden: z.boolean().default(false),
  /** y absoluto (pos.y + membro.y) em vez de "acima do chão": nadando (y ≈ -0.4), no alto de torre, no casco de um navio. */
  absolute: z.boolean().default(false),
  look: Look,
  /** Traços fixos por membro, na mesma ordem de `members` ("esse soldado sempre é assim"). */
  people: z.array(Person).default([]),
});
export type SquadDef = z.infer<typeof SquadDef>;

export const VehicleDef = z.object({
  id: z.string(),
  kind: z.literal('vehicle'),
  model: z.enum(['jeep', 'apc']),
  pos: Vec3,
  rotY: z.number().default(0),
  color: z.string().default('#4b5320'),
  /** Bandeira do Brasil na lateral. */
  flagBR: z.boolean().default(false),
});
export type VehicleDef = z.infer<typeof VehicleDef>;

export const PortalDef = z.object({
  id: z.string(),
  kind: z.literal('portal'),
  pos: Vec3,
  radius: z.number().default(4.5),
  rotY: z.number().default(0),
  color: z.string().default('#9b5cff'),
  /** Moldura de pedra (anel + monólitos). Sem ela, o portal é só luz. */
  frame: z.boolean().default(true),
});
export type PortalDef = z.infer<typeof PortalDef>;

export const ImpactsDef = z.object({
  id: z.string(),
  kind: z.literal('impacts'),
  /** Explosões simultâneas no máximo. */
  pool: z.number().int().default(8),
});
export type ImpactsDef = z.infer<typeof ImpactsDef>;

const ShapeColor = z.enum(['ally', 'enemy', 'neutral']).default('ally');
export const Shape = z.discriminatedUnion('type', [
  z.object({ type: z.literal('arrow'), from: Vec2, to: Vec2, bend: z.number().default(0), color: ShapeColor }),
  z.object({ type: z.literal('arc'), center: Vec2, radius: z.number(), from: z.number(), to: z.number(), color: ShapeColor }),
  z.object({ type: z.literal('circle'), center: Vec2, radius: z.number(), color: ShapeColor }),
  z.object({ type: z.literal('line'), points: z.array(Vec2).min(2), color: ShapeColor }),
]);
export type Shape = z.infer<typeof Shape>;

export const TacticsDef = z.object({
  id: z.string(),
  kind: z.literal('tactics'),
  /** Desenhos táticos no chão, por nome. Ângulos em graus (0 = -z, sentido horário visto de cima). */
  shapes: z.record(z.string(), Shape),
});
export type TacticsDef = z.infer<typeof TacticsDef>;

export const TownDef = z.object({
  id: z.string(),
  kind: z.literal('town'),
  /** Centro da praça [x, z]. */
  center: Vec2.default([0, 0]),
  /** Tamanho da praça [largura em x, profundidade em z]. A igreja fica no lado -z. */
  square: Vec2.default([36, 60]),
  lamps: z.number().int().default(6),
  seed: z.number().int().default(1),
});
export type TownDef = z.infer<typeof TownDef>;

export const CircleDef = z.object({
  id: z.string(),
  kind: z.literal('circle'),
  pos: Vec3,
  radius: z.number().default(6),
  color: z.string().default('#b48cff'),
});
export type CircleDef = z.infer<typeof CircleDef>;

export const CrowdDef = z.object({
  id: z.string(),
  kind: z.literal('crowd'),
  count: z.number().int().default(80),
  /** [xMin, xMax, zMin, zMax] */
  area: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  seed: z.number().int().default(1),
});
export type CrowdDef = z.infer<typeof CrowdDef>;

export const ShipDef = z.object({
  id: z.string(),
  kind: z.literal('ship'),
  pos: Vec3,
  /** 0 = proa para +z. */
  rotY: z.number().default(0),
  /**
   * caravel = caravela portuguesa; galleon = galeão pirata (2 conveses, 20 canhões, castelo de popa com lanternas,
   * 3 mastros e Jolly Roger). O galeão aceita `broadside`, `fire`, `sink` e `explode` (ver engine/navalActions.ts).
   */
  model: z.enum(['caravel', 'galleon']).default('caravel'),
  /** Galeão: bandeira pirata (caveira e ossos) no mastro grande. */
  flag: z.boolean().default(true),
});
export type ShipDef = z.infer<typeof ShipDef>;

export const PalisadeDef = z.object({
  id: z.string(),
  kind: z.literal('palisade'),
  center: Vec2,
  radius: z.number().default(16),
  /** Abertura (portão) em graus, centrada no ângulo `gateAt` (0 = +z). */
  gate: z.number().default(30),
  gateAt: z.number().default(0),
});
export type PalisadeDef = z.infer<typeof PalisadeDef>;

export const FaunaDef = z.object({
  id: z.string(),
  kind: z.literal('fauna'),
  species: z.array(
    z.object({
      type: z.enum(['arara', 'macaco', 'jacare', 'capivara', 'onca']),
      count: z.number().int().default(6),
      /** [xMin, xMax, zMin, zMax] */
      area: z.tuple([z.number(), z.number(), z.number(), z.number()]),
      /** Ajuste de altura (ex.: macacos mais alto na copa). */
      y: z.number().optional(),
    }),
  ),
});
export type FaunaDef = z.infer<typeof FaunaDef>;

export const TrapsDef = z.object({
  id: z.string(),
  kind: z.literal('traps'),
  /** Posições [x, z] das armadilhas de estacas. */
  spots: z.array(Vec2).min(1),
});
export type TrapsDef = z.infer<typeof TrapsDef>;

export const CampfireDef = z.object({
  id: z.string(),
  kind: z.literal('campfire'),
  pos: Vec3,
});
export type CampfireDef = z.infer<typeof CampfireDef>;

export const CampDef = z.object({
  id: z.string(),
  kind: z.literal('camp'),
  /** Barracas: [x, z, rotação em graus]. */
  tents: z.array(z.tuple([z.number(), z.number(), z.number()])).default([]),
  /** Fogueiras [x, z] (acendem sozinhas à noite). */
  fires: z.array(Vec2).default([]),
  /** Caixotes e barris [x, z]. */
  crates: z.array(Vec2).default([]),
});
export type CampDef = z.infer<typeof CampDef>;

/** Ruínas de forte espanhol: muralhas com ameias e brechas, portão, guaritas, torre de vigia com escada e entulho. */
export const FortDef = z.object({
  id: z.string(),
  kind: z.literal('fort'),
  /** Centro do pátio (y = acima do chão). O portão fica no lado +z local. */
  pos: Vec3,
  rotY: z.number().default(0),
  /** Lado do quadrado das muralhas (m). */
  size: z.number().default(24),
  /** Altura das muralhas (m, sem as ameias). */
  height: z.number().default(4.2),
  seed: z.number().int().default(3),
});
export type FortDef = z.infer<typeof FortDef>;

/** Bote: a remo (piratas, até 10 lugares) ou inflável preto tático com motor de popa. */
export const BoatDef = z.object({
  id: z.string(),
  kind: z.literal('boat'),
  model: z.enum(['rowboat', 'inflatable']).default('rowboat'),
  /** Posição inicial (y ignorado: flutua na água ou fica na areia). */
  pos: Vec3,
  /** Proa inicial (0 = +z). Andando, o bote aponta para onde vai. */
  rotY: z.number().default(0),
  /** Lugares (bote a remo: remadores, 2 por banco). */
  seats: z.number().int().min(1).max(10).default(10),
  color: z.string().optional(),
});
export type BoatDef = z.infer<typeof BoatDef>;

/** Fera quadrúpede caricata (ver engine/entities/Bear.ts): urso ou lobo, com as mesmas poses. */
export const BearDef = z.object({
  id: z.string(),
  kind: z.literal('bear'),
  /** urso (pardo, padrão) ou lobo (cinza, magro, focinho comprido, orelhas pontudas). Use `color`/`muzzle` para trocar o pelo. */
  species: z.enum(['urso', 'lobo']).default('urso'),
  pos: Vec3,
  /** Para onde olha no começo (graus; 0 = +z, 90 = +x). */
  facing: z.number().default(0),
  /** Tamanho (1 = urso-pardo adulto, ~1 m no ombro). */
  scale: z.number().default(1),
  /** Cor do pelo (pardo; '#1c1a18' = urso-negro; '#e8e2d2' = polar). */
  color: z.string().default('#5b3b23'),
  /** Cor do focinho e da barriga. */
  muzzle: z.string().default('#a07850'),
});
export type BearDef = z.infer<typeof BearDef>;

/** Lugar fechado para duelos (ver engine/entities/Arena.ts): coliseu de terra com muro e plateia, ou ringue de boxe. */
export const ArenaDef = z.object({
  id: z.string(),
  kind: z.literal('arena'),
  pos: Vec3,
  style: z.enum(['coliseu', 'ringue']).default('coliseu'),
  /** Coliseu: raio do piso. Ringue: meia largura da lona (3 = ringue de 6 m). */
  size: z.number().default(9),
  /** Pessoas na plateia. */
  crowd: z.number().int().default(160),
});
export type ArenaDef = z.infer<typeof ArenaDef>;

/** Bicho de duas pernas caricato (ver engine/entities/Critter.ts): ganso ou canguru. */
export const CritterDef = z.object({
  id: z.string(),
  kind: z.literal('critter'),
  species: z.enum(['ganso', 'canguru']),
  pos: Vec3,
  /** Para onde olha no começo (graus; 0 = +z, 90 = +x). */
  facing: z.number().default(0),
  scale: z.number().default(1),
  /** Cor do corpo (padrão da espécie). */
  color: z.string().optional(),
  /** Canguru: luvas de boxe vermelhas. */
  gloves: z.boolean().default(false),
});
export type CritterDef = z.infer<typeof CritterDef>;

/** Bando de bichos instanciado (ver engine/entities/Flock.ts): hoje, gansos. Cercam, voam longe (tapa) e soterram. */
export const FlockDef = z.object({
  id: z.string(),
  kind: z.literal('flock'),
  species: z.enum(['ganso']).default('ganso'),
  count: z.number().int().default(100),
  /** [xMin, xMax, zMin, zMax] onde começam. */
  area: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  scale: z.number().default(1),
  seed: z.number().int().default(1),
});
export type FlockDef = z.infer<typeof FlockDef>;

export const EntityDef = z.discriminatedUnion('kind', [FlockDef, CritterDef, ArenaDef, BearDef, ArmyDef, SquadDef, VehicleDef, PortalDef, ImpactsDef, TacticsDef, TownDef, CircleDef, CrowdDef, ShipDef, PalisadeDef, FaunaDef, TrapsDef, CampfireDef, CampDef, FortDef, BoatDef]);
export type EntityDef = z.infer<typeof EntityDef>;

export const Hud = z
  .object({
    /** Modelo do título. Variáveis: {label}, {stat}, {entidade.var}; soma: {a.alive+b.alive}. */
    title: z.string().default('{label}'),
    bars: z
      .array(z.object({ stat: z.string(), label: z.string(), color: z.string().default('#e8e2d0') }))
      .default([]),
    counters: z.array(z.string()).default([]),
    /** Sobreposição de fita VHS (PLAY ▶ + contador). */
    vhs: z.boolean().default(true),
  })
  .default({});

/**
 * Gancho de abertura: título grande estilo capa ("5 vs 200") nos primeiros segundos do vídeo.
 * Fica no topo, fora da área central da ação; a legenda do primeiro beat continua embaixo.
 */
export const Hook = z.object({
  title: z.string(),
  /** Linha amarela embaixo do título (ex.: "GUERREIROS DE SELVA × PORTUGUESES"). */
  subtitle: z.string().optional(),
  /** Terceira linha, menor (ex.: "30 DIAS NA AMAZÔNIA"). */
  tagline: z.string().optional(),
  /** Quanto tempo o gancho fica na tela (s, a partir do início do vídeo). */
  duration: z.number().positive().default(3.2),
});
export type Hook = z.infer<typeof Hook>;

/** Marca do canal no vídeo: vinheta curta na abertura e cartão final com chamada. */
export const Brand = z.object({
  channel: z.string().default('CENÁRIO IMPOSSÍVEL'),
  /** Número do arquivo (episódio): 1 → "ARQUIVO #001". */
  archive: z.number().int().nonnegative().optional(),
  /** Vinheta "CENÁRIO IMPOSSÍVEL · ARQUIVO #00X" com glitch de fita no começo. */
  intro: z.boolean().default(false),
  introDuration: z.number().positive().default(1.4),
  /** Cartão final, por cima dos últimos `duration` segundos (não muda a duração nem o áudio). */
  endCard: z
    .object({
      duration: z.number().positive().default(3.5),
      cta: z.string().default('INSCREVA-SE'),
      prompt: z.string().default('QUAL O PRÓXIMO CONFRONTO?'),
      /** Linha menor embaixo da pergunta. */
      hint: z.string().default('COMENTA AQUI EMBAIXO'),
    })
    .optional(),
});
export type Brand = z.infer<typeof Brand>;

export const Audio = z
  .object({
    /** 'edge' = grátis (Microsoft Edge TTS). 'elevenlabs' = precisa de ELEVENLABS_API_KEY no .env. */
    provider: z.enum(['edge', 'elevenlabs', 'local']).default('edge'),
    /** Local: áudio de referência do narrador. */
    ref: z.string().optional(),
    /** Pós-processamento da voz do narrador (ver VoiceSpec.fx). */
    fx: VoiceFx.optional(),
    /** Local: emoção fixa do narrador (senão vem do mood). */
    exaggeration: z.number().optional(),
    /** Edge: ex. pt-BR-AntonioNeural, pt-BR-FranciscaNeural. ElevenLabs: voice id. */
    voice: z.string().default('pt-BR-AntonioNeural'),
    /** Velocidade da fala no Edge, ex. "+10%". */
    rate: z.string().default('+8%'),
    pitch: z.string().default('-6Hz'),
    /** Folga depois da fala antes do próximo beat (s). */
    pad: z.number().default(0.5),
    /** Elenco: voz de cada personagem, por nome (usado com `beat.speaker`). Pode misturar Edge e ElevenLabs. */
    cast: z.record(z.string(), VoiceSpec).default({}),
    music: z.boolean().default(true),
    /** Volumes relativos à voz (padrões = equilíbrio de referência; 2× ≈ +6 dB). */
    volume: z
      .object({ voice: z.number().default(1), sfx: z.number().default(0.4), music: z.number().default(0.35), ambience: z.number().default(0.35) })
      .default({}),
    /** Bioma do ambiente sonoro. Sem isso: mar se houver `world.island`, selva se `world.trees.style` = jungle, cidade se houver `town`, senão campo. */
    ambience: AmbienceBed.optional(),
    /** Chuva fina de fundo no episódio todo, 0..1 (cada beat pode mudar com `ambience.rain`). */
    rain: z.number().default(0),
    /** Alvo de loudness do mix final (padrão das plataformas: −14 LUFS, pico verdadeiro −1 dBTP). */
    loudness: z.object({ target: z.number().default(-14), truePeak: z.number().default(-1) }).default({}),
  })
  .default({});

export const Episode = z.object({
  id: z.string(),
  title: z.string(),
  fps: z.number().int().default(30),
  width: z.number().int().default(1080),
  height: z.number().int().default(1920),
  psx: Psx,
  world: World,
  entities: z.array(EntityDef),
  hud: Hud,
  /** Gancho de abertura (opcional). */
  hook: Hook.optional(),
  /** Vinheta e cartão final do canal (opcional). */
  brand: Brand.optional(),
  audio: Audio,
  beats: z.array(Beat).min(1),
});
export type Episode = z.infer<typeof Episode>;
export type EpisodeInput = z.input<typeof Episode>;

/** Ajuda de tipagem para escrever episódios com autocompletar. */
export const defineEpisode = (e: EpisodeInput): EpisodeInput => e;

/** Manifesto gerado por `npm run voice`. */
export interface VoiceManifest {
  voice: string;
  beats: { index: number; file: string; duration: number }[];
}

/** Estica cada beat para caber a narração e anota a duração da fala. */
export function applyVoice(ep: Episode, manifest: VoiceManifest | null): Episode {
  if (!manifest) return ep;
  const byIndex = new Map(manifest.beats.map((b) => [b.index, b]));
  return {
    ...ep,
    beats: ep.beats.map((b, i) => {
      const v = byIndex.get(i);
      if (!v) return b;
      return { ...b, voiceDuration: v.duration, duration: Math.max(b.duration, VOICE_DELAY + v.duration + ep.audio.pad) };
    }),
  };
}

/** A fala começa um pouquinho depois do corte de cena. */
export const VOICE_DELAY = 0.25;

export function narrationText(b: Beat): string {
  return (b.narration ?? b.caption).trim();
}
