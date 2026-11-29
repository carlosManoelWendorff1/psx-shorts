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

## Terreno: buracos e interação com o ambiente

- **Buracos de verdade** (`src/engine/env/terrain.ts`): covas de armadilha, buraco da fogueira dakota e crateras usam o mesmo sistema.
  Numa entidade: `ctx.terrain.addHole({ x, z, radius, depth, kind: 'pit' | 'crater', progress: (t) => 0..1, mound, capped })`.
  O chão é recortado na boca (shader), a cova tem paredes e fundo escuro, borda de terra solta e monte ao lado; enquanto `progress` sobe, voam torrões.
  `ctx.heightAt(x, z)` já desce dentro dos buracos (quem passa numa cratera afunda nela).
- Ordens: armadilhas `dug` / `covered` / `sprung` (âncora `traps.0.pit` = fundo da cova); fogueira `lit` e `dug` (opcional; sem `dug` o buraco já está pronto; âncora `fogo.pit`).
- **Ambiente** (`src/engine/env/Env.ts`): mato e samambaias dobram quando alguém passa, poeira nos passos (mais forte em chão de terra/areia), ondas e respingos na água.
  Esquadrões e exércitos pequenos (até 16) entram sozinhos. Outras entidades podem chamar, no `update`: `ctx.env.actor(id, x, z, vx, vz)`, `ctx.env.disturb(x, z, força, raio)`, `ctx.env.splash(x, z, t0, tamanho)`.
- Teste visual: `npm run render -- teste-terreno`.

## Novo tipo de entidade

1. Schema em `src/episodes/schema.ts` (adicione ao `EntityDef`) e as ordens em `src/engine/actions.ts`.
2. Classe que implementa `Entity` em `src/engine/entities/`. O `update(f)` deve depender **só de `f.t`**.
3. Registre em `src/engine/entities/index.ts`. Se ela faz barulho, adicione as cues em `src/audio/cues.ts`.
