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

Todos os efeitos, o ambiente e a trilha são **sintetizados em código** (sem samples, sem licença):

- **Efeitos** (`synth.ts`): tiros, canhão, explosões, flechas, trompa, portal, rádio, riser, boom, tropel.
- **Foley automático** (`foley.ts` + `cues.ts`): passos (andar/correr, bota de conquistador), rastejar, mato roçando,
  pá cavando (no ritmo da pose `dig`), galhos cobrindo a armadilha, armadilha cedendo + queda, corpo caindo
  (+ armadura), tiro com supressor ("pft" + ferrolho), fogueira acesa (`lit`). Tudo sai das ações do roteiro,
  usando as **mesmas agendas** do vídeo (`src/engine/actions.ts`), então cai sincronizado com a imagem.
- **Ambiente** (`ambience.ts`): `audio.ambience: 'jungle' | 'town' | 'field' | 'none'` (padrão: selva se as árvores
  forem `jungle`, cidade se houver `town`, senão campo). Selva = cigarras, pássaros, araras, bugios; à noite grilos e
  sapos. Chuva fina (`audio.rain` ou `beat.ambience.rain`) e rio (automático pela distância da câmera ao `world.river`,
  ou `beat.ambience.river`). `beat.ambience.level` abaixa/zera o ambiente num beat.
- **Trilha** (`music.ts`): seções `calm | tension | action | epic | sad` escolhidas pelo `mood` + `env.music`
  (ou fixas com `beat.score`), com transições (swell antes de subir, pancada no corte, cauda ao descer), motivo
  variado por frase e padrões de percussão por compasso.
- **Mix** (`scripts/audio.ts`): a voz é a referência; efeitos, ambiente e música ficam a distâncias fixas abaixo dela
  e baixam durante a fala (ducking). Saída estéreo normalizada para **−14 LUFS** (EBU R128, `loudness.ts`) com
  limitador de pico verdadeiro (−1 dBTP, com folga para o AAC). O comando imprime a margem voz × camadas por beat.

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
  audio/                   synth.ts (sons), foley.ts, ambience.ts, music.ts, loudness.ts (R128), cues.ts (o que toca e quando)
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

## Novo tipo de entidade

1. Schema em `src/episodes/schema.ts` (adicione ao `EntityDef`) e as ordens em `src/engine/actions.ts`.
2. Classe que implementa `Entity` em `src/engine/entities/`. O `update(f)` deve depender **só de `f.t`**.
3. Registre em `src/engine/entities/index.ts`. Se ela faz barulho, adicione as cues em `src/audio/cues.ts`.
