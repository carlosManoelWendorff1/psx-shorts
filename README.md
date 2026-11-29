# PSX Shorts

Motor de vídeos curtos (9:16) em 3D com visual de PlayStation 1 / terror lo-fi.
Cada vídeo é um **episódio**: um arquivo TypeScript com dados (mundo, entidades, cenas, áudio). O motor não muda entre vídeos.

## Comandos

```powershell
npm install
npm run dev                          # player em http://localhost:5173 (com áudio, se gerado)
npm run make -- portal-brasil        # tudo: narração → áudio → MP4 em out/
```

Passo a passo, se preferir:

```powershell
npm run voice -- portal-brasil       # narração com voz de IA (cache: só refaz falas alteradas)
npm run audio -- portal-brasil       # efeitos + trilha + voz → public/generated/<id>/mix.wav
npm run render -- portal-brasil      # MP4 quadro a quadro (+ --from/--to/--out/--crf)
npm run typecheck
npm test
```

## Voz

- Padrão: **Edge TTS** (grátis, sem chave), voz `pt-BR-AntonioNeural`. Outras: `pt-BR-FranciscaNeural`, `pt-BR-ThalitaMultilingualNeural`.
- **ElevenLabs**: no episódio, `audio: { provider: 'elevenlabs', voice: '<voice id>' }`, e copie `.env.example` para `.env` com sua chave.
- Cada beat **estica sozinho** para caber a fala. A legenda aparece no ritmo da voz e some quando ela termina.
- **Elenco:** `audio.cast: { baiano: { voice: '...' } }` e no beat `speaker: 'baiano'`. Pode misturar Edge e ElevenLabs (`provider`).
- **Clima:** `mood: 'calm' | 'tense' | 'urgent' | 'whisper' | 'epic'` varia velocidade, tom e volume da fala.
- **Testar vozes:** `npm run voices` gera a mesma fala em várias vozes grátis em `out/vozes/`.
- Legenda `"NOME: fala"` mostra o nome do personagem em destaque.

## Áudio sem arquivos

Todos os efeitos e a trilha são **sintetizados em código** (`src/audio/synth.ts`): tiros, canhão, explosões, chuva de flechas, trompa de guerra, portal, rádio, riser, boom, tropel de cavalos, vento e trilha sombria com tambores que sobem com `env.music`.
Tiros, flechas e explosões saem automaticamente das ações do roteiro, usando as **mesmas agendas** do vídeo (`src/engine/actions.ts`). Por isso caem sincronizados com a imagem.

## Estrutura

```
src/
  episodes/
    schema.ts              formato de um episódio (zod) — a "documentação viva"
    portal-brasil.ts       Portal, Parte 1 (tropas brasileiras x mundo medieval)
    medieval-vs-modern.ts  primeiro teste
  engine/
    Engine.ts              monta a cena e desenha qualquer instante t
    actions.ts             ordens por tipo de entidade + agendas de eventos (puro, sem 3D)
    timeline.ts            beats, interpolação, herança de valores
    World.ts  Hud.ts  models.ts
    entities/              Army (infantaria/cavalaria/arqueiros), Squad, Vehicle (jipe/blindado),
                           Portal, Impacts (morteiro), Tactics (mapa tático no chão), Tracers
    psx/                   vértices tremendo, textura afim, cor 15 bits, dithering, texturas procedurais
  audio/                   synth.ts (sons), cues.ts (o que toca e quando)
  ui/player.ts             player de desenvolvimento
scripts/                   voice.ts, audio.ts, render.ts, make.ts
```

## Escrevendo um episódio

Copie `src/episodes/portal-brasil.ts`, troque o `id` e edite os `beats`. Cada beat pode ter:

| campo | o que faz |
|---|---|
| `duration` | duração mínima (estica para caber a narração) |
| `label` | título grande ("DIA 1") |
| `caption` / `narration` | legenda / texto falado (se `narration` faltar, fala a legenda) |
| `objective` | faixa "OBJETIVO: ..." (herda; `''` esconde) |
| `card` | card de estratégia `{ title, text }` (substitui a legenda) |
| `camera` | `from` → `to`, com `pos`, `look` (ponto ou âncora como `"cav.front"`), `fov`, `shake` |
| `env` | `night`, `fog` (negativo abre a névoa em tomadas aéreas), `music` (0..1) |
| `stats` | números livres para as barras do HUD (`ammo`, `portal`...) |
| `actions` | ordens por entidade (veja `src/engine/actions.ts`) |
| `sfx` | sons pontuais: `portal`, `explosion`, `horn`, `whoosh`, `impact`, `radio`, `riser`, `boom` |

Exemplos de ações:

```ts
actions: {
  cav:    { speed: 5, killsPerSec: 70 },                       // avança e cai sob fogo
  arc:    { volley: { target: 'squad', spread: 9 } },           // chuva de flechas
  squad:  { firing: true, target: 'cav.front', rate: 6 },
  apc:    { firing: true, target: 'inf.front', headlights: true },
  mortar: { target: 'arc.center', rate: 1.5, spread: 14 },
  portal: { open: [1, 0.5], unstable: 0.8 },
  map:    { show: ['perimeter', 'fireL', 'killzone'] },         // desenhos táticos
}
```

## Câmera (macros)

Em vez de números à mão, use as macros de `src/engine/camera/macros.ts`:

```ts
import { closeup, crane, detail, full, group, overShoulder, pov, wide } from '../engine/camera/macros';

camera: { from: closeup('selva.m3', { side: 40 }), to: group('selva') }          // enquadra pela altura do personagem
camera: { from: pov('selva.m0', 'guardas.u1', { kind: 'binoculars' }), to: ... }  // POV: binoculars | scope | eyes
camera: { from: detail('sentinela.hero.weapon', 1.1), to: full('sentinela.hero') }
camera: crane('selva', { yaw: 20 })                                                // grua final sempre olhando o assunto
```

- **Desvio de obstáculos:** a câmera não atravessa árvores, mato, paliçada nem personagens (aproxima, contorna ou sobe). Desligue num beat com `camera.avoid: false`.
- **POV:** ignora o corpo do dono e o mato logo à frente; `fit` ajusta o zoom para o alvo caber no quadro.
- **Exposição:** `camera.from/to.exposure` (por plano) e `env.exposure` (por cena). A noite sem visão noturna ganha "luar de cinema" automático (`env.moon`, 0..1, padrão 1).
- Depuração: `window.__studio.camera(t)` mostra posição, direção, fov e obstáculos no eixo da lente.

## Novo tipo de entidade

1. Schema em `src/episodes/schema.ts` (adicione ao `EntityDef`) e as ordens em `src/engine/actions.ts`.
2. Classe que implementa `Entity` em `src/engine/entities/`. O `update(f)` deve depender **só de `f.t`**.
3. Registre em `src/engine/entities/index.ts`. Se ela faz barulho, adicione as cues em `src/audio/cues.ts`.
